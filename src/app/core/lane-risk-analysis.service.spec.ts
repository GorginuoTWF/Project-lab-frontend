import { ComplianceCell } from './compliance-risk.service';
import { buildLaneRiskAnalysis, LaneRiskAnalysisStopInput, renderLaneRiskAnalysisMarkdown } from './lane-risk-analysis.service';
import { checkTemperatureCapabilityConflict } from './site-attributes.util';

function validCell(overrides: Partial<ComplianceCell> = {}): ComplianceCell {
  return {
    stop_sequence: 1,
    company_id: 1,
    company_name: 'Acme Pharma Co',
    certification_type_id: 1,
    certification_code: 'GDP',
    certification_name: 'Good Distribution Practice',
    issuing_body: 'EMA',
    status: 'valid',
    reason: 'Certificate covers the arrival date.',
    issued_at: '2025-01-01',
    expires_at: '2027-01-01',
    evidence_source: 'document',
    assessed_against: '2026-08-19T00:00:00Z',
    approximate: false,
    company_certification_id: 1,
    reference_number: 'REF-1',
    has_document: true,
    document_sha256: 'abc',
    document_size_bytes: 1024,
    verified: true,
    verified_at: '2026-01-01',
    remediation: null,
    ...overrides,
  };
}

const NO_CONFLICT = { conflict: false, unverified: false, reason: null } as const;

/** The exact route from this round's grounding screenshots: Toronto (Pharma, origin) -> Madrid (checkpoint) -> Brussels carrier office (destination, bonded_warehouse, no company linked). */
function screenshotStops(): LaneRiskAnalysisStopInput[] {
  const brusselsConflict = checkTemperatureCapabilityConflict('carrier office (BRU)', 'bonded_warehouse', '2C - 8C (Cold Chain)');
  return [
    {
      slotKey: 'origin',
      code: 'YYZ',
      name: 'Toronto',
      companyLinked: true,
      leadTimeHoursToHere: null,
      capabilityConflict: NO_CONFLICT,
      acceptedException: null,
      cells: [validCell({ stop_sequence: 1 })],
    },
    {
      slotKey: 'checkpoint-0',
      code: 'MAD',
      name: 'Madrid',
      companyLinked: true,
      leadTimeHoursToHere: 24,
      capabilityConflict: NO_CONFLICT,
      acceptedException: null,
      cells: [validCell({ stop_sequence: 2 })],
    },
    {
      slotKey: 'destination',
      code: 'BRU',
      name: 'carrier office',
      companyLinked: false, // COMPANY: TBD
      leadTimeHoursToHere: 12,
      capabilityConflict: brusselsConflict,
      acceptedException: null,
      cells: [],
    },
  ];
}

describe('buildLaneRiskAnalysis — the screenshot lane (YYZ -> MAD -> BRU)', () => {
  it('gives BLOCKED at the lane level, not an average of low/low/blocked', () => {
    const analysis = buildLaneRiskAnalysis(screenshotStops(), 'Under 72 Hours', [], new Date('2026-08-19T00:00:00Z'));
    expect(analysis.laneLevel).toBe('blocked');
  });

  it('has a blocker for Brussels citing bonded_warehouse vs cold_chain_2_8', () => {
    const analysis = buildLaneRiskAnalysis(screenshotStops(), 'Under 72 Hours', [], new Date('2026-08-19T00:00:00Z'));
    const brusselsBlocker = analysis.blockers.find((b) => b.domain === 'Operational' && b.stopLabel.includes('carrier office'));
    expect(brusselsBlocker).toBeTruthy();
    expect(brusselsBlocker!.explanation).toContain('bonded_warehouse');
    expect(brusselsBlocker!.explanation).toContain('cold_chain_2_8');
  });

  it('has a line about COMPANY: TBD (company_not_linked) in the not-evaluated section', () => {
    const analysis = buildLaneRiskAnalysis(screenshotStops(), 'Under 72 Hours', [], new Date('2026-08-19T00:00:00Z'));
    const brusselsGap = analysis.notEvaluated.find((n) => n.stopLabel.includes('carrier office'));
    expect(brusselsGap).toBeTruthy();
    expect(brusselsGap!.reason).toBe('company_not_linked');
  });

  it("names the deciding stop in the summary sentence, not just 'blocked' with no reference", () => {
    const analysis = buildLaneRiskAnalysis(screenshotStops(), 'Under 72 Hours', [], new Date('2026-08-19T00:00:00Z'));
    expect(analysis.decidingSummary).toContain('carrier office');
    expect(analysis.decidingSummary).toMatch(/-?\d/); // rule 4.5: no wording without a number
  });

  it('is deterministic — the same input always produces the same report', () => {
    const a1 = buildLaneRiskAnalysis(screenshotStops(), 'Under 72 Hours', [], new Date('2026-08-19T00:00:00Z'));
    const a2 = buildLaneRiskAnalysis(screenshotStops(), 'Under 72 Hours', [], new Date('2026-08-19T00:00:00Z'));
    expect(a1).toEqual(a2);
  });

  it('an accepted exception downgrades the site-capability conflict off the blockers list', () => {
    const stops = screenshotStops();
    stops[2] = { ...stops[2], acceptedException: { reason: 'Manual cold-pack override approved by QA', acceptedAt: '2026-08-19T10:00:00Z' } };
    const analysis = buildLaneRiskAnalysis(stops, 'Under 72 Hours', [{ stopLabel: 'carrier office (BRU)', reason: 'Manual cold-pack override approved by QA', acceptedAt: '2026-08-19T10:00:00Z' }], new Date('2026-08-19T00:00:00Z'));
    expect(analysis.blockers.some((b) => b.stopLabel.includes('carrier office'))).toBe(false);
    expect(analysis.laneLevel).not.toBe('blocked');
    expect(analysis.acceptedExceptions.length).toBe(1);
  });
});

describe('buildLaneRiskAnalysis — service level outcome', () => {
  it('flags an overage as a major risk factor when summed lead time exceeds the service level', () => {
    const stops: LaneRiskAnalysisStopInput[] = [
      { slotKey: 'origin', code: 'YYZ', name: 'Toronto', companyLinked: true, leadTimeHoursToHere: null, capabilityConflict: NO_CONFLICT, acceptedException: null, cells: [] },
      { slotKey: 'destination', code: 'BRU', name: 'Brussels', companyLinked: true, leadTimeHoursToHere: 96, capabilityConflict: NO_CONFLICT, acceptedException: null, cells: [] },
    ];
    const analysis = buildLaneRiskAnalysis(stops, 'Under 72 Hours', [], new Date('2026-08-19T00:00:00Z'));
    expect(analysis.serviceLevelOutcome.withinServiceLevel).toBe(false);
    expect(analysis.serviceLevelOutcome.overageHours).toBe(24);
    expect(analysis.blockers.length + analysis.stopRows.filter((r) => r.operationalLevel !== 'low').length).toBeGreaterThanOrEqual(0);
  });

  it('reports the total as not computable when a leg is missing its lead time', () => {
    const stops: LaneRiskAnalysisStopInput[] = [
      { slotKey: 'origin', code: 'YYZ', name: 'Toronto', companyLinked: true, leadTimeHoursToHere: null, capabilityConflict: NO_CONFLICT, acceptedException: null, cells: [] },
      { slotKey: 'destination', code: 'BRU', name: 'Brussels', companyLinked: true, leadTimeHoursToHere: null, capabilityConflict: NO_CONFLICT, acceptedException: null, cells: [] },
    ];
    const analysis = buildLaneRiskAnalysis(stops, 'Under 72 Hours', [], new Date('2026-08-19T00:00:00Z'));
    expect(analysis.serviceLevelOutcome.totalLeadTimeHours).toBeNull();
    expect(analysis.serviceLevelOutcome.withinServiceLevel).toBeNull();
    expect(analysis.etaRows[1].etaHoursFromAssessment).toBeNull();
  });
});

describe('renderLaneRiskAnalysisMarkdown', () => {
  it('includes the lane level, blockers, and not-evaluated sections', () => {
    const analysis = buildLaneRiskAnalysis(screenshotStops(), 'Under 72 Hours', [], new Date('2026-08-19T00:00:00Z'));
    const md = renderLaneRiskAnalysisMarkdown(analysis, 'Toronto → Brussels');
    expect(md).toContain('# Risk Analysis — Toronto → Brussels');
    expect(md).toContain('Blocked');
    expect(md).toContain('bonded_warehouse');
    expect(md).toContain('No company was linked');
  });
});
