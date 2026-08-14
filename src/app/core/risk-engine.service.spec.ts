import { TestBed } from '@angular/core/testing';
import { RiskEngineService } from './risk-engine.service';
import { LaneStop, LaneVariant } from './models';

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

  it('derives leg risk score/reliability consistently with a stop\'s risk tone', () => {
    expect(service.deriveLegRiskScore(null)).toBe(2);
    expect(service.deriveLegRiskScore(makeStop({ riskTone: 'negative', alertNote: 'delay' }))).toBe(8);
    // No manual reliability override exists anymore (feature/carrier-
    // compliance, Stage 1) — reliability is always inferred from risk tone.
    expect(service.deriveLegReliability(makeStop({ riskTone: 'negative' }))).toBe('71%');
    expect(service.deriveLegReliability(makeStop({ riskTone: 'warning' }))).toBe('84%');
  });
});
