import { ComplianceCell, ComplianceStatus } from './compliance-risk.service';
import { LaneStop } from './models';
import {
  buildLaneComplianceVerdict,
  buildStopComplianceVerdict,
  buildStopOperationalVerdict,
  StopComplianceInput,
} from './risk-explanation.service';
import { storageTypeForSite } from './site-attributes.util';

function makeStop(overrides: Partial<LaneStop> = {}): LaneStop {
  return {
    id: 1, code: 'AAA', name: 'Stop', location: 'Somewhere', type: 'Air Hub', temperature: '2C - 8C (Cold Chain)',
    complianceStatus: 'GDP Certified', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '10 Hours',
    laneLabel: 'Stop', facility: 'Carrier', summary: 'Summary', planItems: [], ...overrides,
  };
}

function makeCell(status: ComplianceStatus, overrides: Partial<ComplianceCell> = {}): ComplianceCell {
  return {
    stop_sequence: 1, company_id: 1, company_name: 'Acme Pharma', certification_type_id: 1,
    certification_code: 'GDP', certification_name: 'Good Distribution Practice', issuing_body: 'EU',
    status, reason: `status is ${status}`, issued_at: null, expires_at: null, evidence_source: 'demo',
    assessed_against: '2026-01-01', approximate: false, company_certification_id: 1, reference_number: null,
    has_document: false, document_sha256: null, document_size_bytes: null, verified: false, verified_at: null, remediation: null,
    ...overrides,
  };
}

function evaluated(cells: ComplianceCell[]): StopComplianceInput {
  return { laneEvaluated: true, loading: false, error: null, companyLinked: true, cells };
}

// A stop id GUARANTEED to produce a non-cold_chain_2_8 storage type from
// site-attributes.util.ts's deterministic hash, paired with a
// cold-chain-requiring temperature — reproduces the exact "ambient vs
// required 2-8C" capability conflict without depending on which id happens
// to hash where (found by scanning ids 1..50 for one whose storage type
// isn't cold_chain_2_8).
function findNonColdChainStopId(): number {
  for (let id = 1; id < 200; id++) {
    if (storageTypeForSite(id) !== 'cold_chain_2_8') return id;
  }
  throw new Error('no non-cold-chain id found in range');
}

describe('buildStopOperationalVerdict', () => {
  it('flags a cold-chain capability conflict as a blocker and forces level = blocked', () => {
    const stop = makeStop({ id: findNonColdChainStopId(), temperature: '2C - 8C (Cold Chain)' });
    const verdict = buildStopOperationalVerdict(stop, false);
    expect(verdict.level).toBe('blocked');
    expect(verdict.factors.some((f) => f.severity === 'blocker' && f.id.startsWith('site-capability:'))).toBe(true);
  });

  it('produces no blocker when the stop does not require cold-chain handling', () => {
    const stop = makeStop({ id: 1, temperature: '15C - 25C (Ambient)' });
    const verdict = buildStopOperationalVerdict(stop, false);
    expect(verdict.factors.some((f) => f.id.startsWith('site-capability:'))).toBe(false);
    expect(verdict.level).not.toBe('blocked');
  });
});

describe('buildStopComplianceVerdict', () => {
  it('an unknown-status cert is never "ok" — always a factor, always raises the level, visually distinguishable from not_held', () => {
    const unknownVerdict = buildStopComplianceVerdict(makeStop(), evaluated([makeCell('unknown')]));
    const notHeldVerdict = buildStopComplianceVerdict(makeStop(), evaluated([makeCell('not_held')]));

    expect(unknownVerdict.factors[0].severity).toBe('unknown');
    expect(notHeldVerdict.factors[0].severity).toBe('blocker');
    expect(unknownVerdict.level).not.toBe('low');
    // unknown and not_held must not collapse to the same severity/level pair.
    expect(unknownVerdict.level).not.toBe(notHeldVerdict.level);
  });

  it('reproduces the reported card: ambient storage + BLOOD_HANDLING unknown + GDP valid — compliance verdict is not low and carries an unknown factor', () => {
    const stop = makeStop({ id: findNonColdChainStopId(), temperature: '2C - 8C (Cold Chain)' });
    const operationalVerdict = buildStopOperationalVerdict(stop, false);
    const complianceVerdict = buildStopComplianceVerdict(
      stop,
      evaluated([
        makeCell('unknown', { certification_code: 'BLOOD_HANDLING', certification_name: 'Blood Handling', has_document: false }),
        makeCell('valid', { certification_code: 'GDP', certification_name: 'Good Distribution Practice', expires_at: '2027-06-01' }),
      ]),
    );

    // Operational: the site-capability conflict alone is a blocker.
    expect(operationalVerdict.level).toBe('blocked');
    expect(operationalVerdict.factors.some((f) => f.severity === 'blocker')).toBe(true);
    // Compliance: an unknown cert keeps this off 'low' even with a valid GDP cert present.
    expect(complianceVerdict.level).not.toBe('low');
    expect(complianceVerdict.factors.some((f) => f.severity === 'unknown')).toBe(true);
  });

  it('a company not linked when last evaluated yields insufficient_data with 0 coverage, not a silent "low"', () => {
    const verdict = buildStopComplianceVerdict(makeStop(), {
      laneEvaluated: true, loading: false, error: null, companyLinked: false, cells: [],
    });
    expect(verdict.level).toBe('insufficient_data');
    expect(verdict.coverage).toBe(0);
    expect(verdict.notEvaluated).toEqual([{ scope: 'stop', refId: '1', reason: 'company_not_linked' }]);
  });

  it('a fully valid, fully covered stop yields low with a positive-severity factor', () => {
    const verdict = buildStopComplianceVerdict(makeStop(), evaluated([makeCell('valid')]));
    expect(verdict.level).toBe('low');
    expect(verdict.coverage).toBe(1);
    expect(verdict.factors.some((f) => f.severity === 'positive')).toBe(true);
  });
});

describe('buildLaneComplianceVerdict', () => {
  it('a lane where every stop has no company linked yields insufficient_data with coverage 0', () => {
    const stops = [makeStop({ id: 1 }), makeStop({ id: 2 }), makeStop({ id: 3 })];
    const byStop = new Map<number, StopComplianceInput>(
      stops.map((s) => [s.id, { laneEvaluated: true, loading: false, error: null, companyLinked: false, cells: [] }]),
    );
    const verdict = buildLaneComplianceVerdict(stops, byStop);
    expect(verdict.level).toBe('insufficient_data');
    expect(verdict.coverage).toBe(0);
    expect(verdict.notEvaluated.length).toBe(3);
  });

  it('a lane where everything is valid with full coverage yields low and includes positives in the explanation', () => {
    const stops = [makeStop({ id: 1 }), makeStop({ id: 2 })];
    const byStop = new Map<number, StopComplianceInput>(stops.map((s) => [s.id, evaluated([makeCell('valid')])]));
    const verdict = buildLaneComplianceVerdict(stops, byStop);
    expect(verdict.level).toBe('low');
    expect(verdict.coverage).toBe(1);
    expect(verdict.factors.every((f) => f.severity === 'positive')).toBe(true);
  });

  it('adding one blocker (an expired cert) to an otherwise all-valid, high-scoring lane raises the level regardless of the point sum', () => {
    const stops = Array.from({ length: 6 }, (_, i) => makeStop({ id: i + 1 }));
    const byStop = new Map<number, StopComplianceInput>(
      stops.map((s, i) => [s.id, evaluated(i === 0 ? [makeCell('expired')] : [makeCell('valid')])]),
    );
    const verdict = buildLaneComplianceVerdict(stops, byStop);
    // 5 valid stops (+5 points each) heavily outweigh 1 expired stop
    // (-30 points) by raw sum, yet the level must still reflect the blocker.
    expect(verdict.score).toBeGreaterThan(50);
    expect(verdict.level).not.toBe('low');
    expect(['high', 'blocked']).toContain(verdict.level);
  });
});
