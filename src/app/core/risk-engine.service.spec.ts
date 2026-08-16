import { TestBed } from '@angular/core/testing';
import { RiskEngineService } from './risk-engine.service';
import { LaneStop, LaneVariant } from './models';
import { storageTypeForSite } from './site-attributes.util';

function makeStop(overrides: Partial<LaneStop> = {}): LaneStop {
  return {
    id: 1, code: 'AAA', name: 'Stop', location: 'Somewhere', type: 'Air Hub', temperature: 'Cold Room',
    complianceStatus: 'GDP Certified', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '10 Hours',
    laneLabel: 'Stop', facility: 'Carrier', summary: 'Summary', planItems: [], ...overrides,
  };
}

function makeLane(stops: LaneStop[]): LaneVariant {
  return { id: 'test-lane', label: 'Test Lane', title: 'A → B', score: '90%', duration: '10 Hours', tone: 'positive', summary: 'Test', stops };
}

describe('RiskEngineService', () => {
  let service: RiskEngineService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(RiskEngineService);
  });

  it('returns a low, capped-safe profile for a lane with no stops', () => {
    const profile = service.computeRiskProfile(makeLane([]), 0);
    expect(profile.riskScore).toBe(1);
    expect(profile.healthScore).toBeLessThanOrEqual(96);
    expect(profile.riskClass).toBe('Low Risk');
  });

  it('keeps riskScore within 1-10 and healthScore within 0-96 regardless of input', () => {
    const riskyStops = Array.from({ length: 6 }, (_, i) =>
      makeStop({ id: i + 1, type: 'Sea Freight', riskTone: 'negative', complianceStatus: 'Expired' }),
    );
    const profile = service.computeRiskProfile(makeLane(riskyStops), 0);
    expect(profile.riskScore).toBeGreaterThanOrEqual(1);
    expect(profile.riskScore).toBeLessThanOrEqual(10);
    expect(profile.healthScore).toBeGreaterThanOrEqual(0);
    expect(profile.healthScore).toBeLessThanOrEqual(96);
    // Elevated (High or Critical), not a specific tier — the exact cutoff is an
    // implementation detail of the scoring weights, not something to pin here.
    expect(profile.riskScore).toBeGreaterThan(6);
    expect(profile.tone).toBe('negative');
  });

  it('rewards backup route availability with a lower composite risk score', () => {
    const stops = [makeStop({ id: 1 }), makeStop({ id: 2 }), makeStop({ id: 3 })];
    const withoutBackup = service.computeRiskProfile(makeLane(stops), 0);
    const withBackups = service.computeRiskProfile(makeLane(stops), 2);
    expect(withBackups.riskScore).toBeLessThan(withoutBackup.riskScore);
  });

  // Task 6 (feature/ui-fixes-and-route-estimate): storage type/transport-
  // mode attributes must actually influence risk, not just be displayed.
  // These prove the two required linkages have a REAL, measurable effect
  // on the composite score/health — not just that the flag-deriving
  // function returns something in isolation (already covered in
  // site-attributes.util.spec.ts).
  describe('site capability risk (Task 6)', () => {
    it('scores a cold-chain stop at a non-cold_chain_2_8 site worse than an identical stop with no cold-chain requirement', () => {
      let mismatchId = 1;
      while (storageTypeForSite(mismatchId) === 'cold_chain_2_8') mismatchId++;

      const coldChainStop = makeStop({ id: mismatchId, temperature: '2C - 8C (Cold Chain)' });
      const ambientStop = makeStop({ id: mismatchId, temperature: '15C - 25C (Ambient)' });

      const coldChainProfile = service.computeRiskProfile(makeLane([coldChainStop]), 0);
      const ambientProfile = service.computeRiskProfile(makeLane([ambientStop]), 0);

      expect(coldChainProfile.siteCapabilityFlags.length).toBeGreaterThan(0);
      expect(ambientProfile.siteCapabilityFlags.length).toBe(0);
      expect(coldChainProfile.riskScore).toBeGreaterThan(ambientProfile.riskScore);
      expect(coldChainProfile.healthScore).toBeLessThan(ambientProfile.healthScore);
    });

    it('scores a controlled-substance lane at a non-vault site worse than the identical lane without that product', () => {
      let mismatchId = 1;
      while (storageTypeForSite(mismatchId) === 'controlled_substance_vault') mismatchId++;

      const stop = makeStop({ id: mismatchId, temperature: 'Ambient' });
      const controlledLane: LaneVariant = { ...makeLane([stop]), title: 'Controlled Substance (Opioid Analgesic) Run' };
      const plainLane: LaneVariant = { ...makeLane([stop]), title: 'Ordinary Shipment' };

      const controlledProfile = service.computeRiskProfile(controlledLane, 0);
      const plainProfile = service.computeRiskProfile(plainLane, 0);

      expect(controlledProfile.siteCapabilityFlags.some((f) => f.kind === 'controlled_substance')).toBe(true);
      expect(plainProfile.siteCapabilityFlags.length).toBe(0);
      expect(controlledProfile.riskScore).toBeGreaterThan(plainProfile.riskScore);
      expect(controlledProfile.healthScore).toBeLessThan(plainProfile.healthScore);
    });

    it('never flags anything, and never touches the score, for a lane with no cold-chain or controlled-substance signal at all', () => {
      const stop = makeStop({ id: 5, temperature: '15C - 25C (Ambient)' });
      const profile = service.computeRiskProfile(makeLane([stop]), 0);
      expect(profile.siteCapabilityFlags).toEqual([]);
      expect(profile.siteCapabilityRisk).toBe(0);
    });
  });

  it('derives leg risk score/reliability consistently with a stop\'s risk tone', () => {
    expect(service.deriveLegRiskScore(null)).toBe(2);
    expect(service.deriveLegRiskScore(makeStop({ riskTone: 'negative', alertNote: 'delay' }))).toBe(8);
    // No manual reliability override exists anymore (feature/carrier-
    // compliance, Stage 1) — reliability is always inferred from risk tone.
    expect(service.deriveLegReliability(makeStop({ riskTone: 'negative' }))).toBe('71%');
    expect(service.deriveLegReliability(makeStop({ riskTone: 'warning' }))).toBe('84%');
  });
});
