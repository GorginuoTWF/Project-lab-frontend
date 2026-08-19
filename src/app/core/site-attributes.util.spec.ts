import { LaneStop } from './models';
import {
  STORAGE_TYPES,
  TRANSPORT_MODE_VOCABULARY,
  availableTransportModesForSegment,
  deriveCertificationRequirement,
  deriveSiteCapabilityRiskFlags,
  isControlledSubstanceText,
  requiresColdChainHandling,
  storageTypeForSite,
  supportedTransportModesForSite,
} from './site-attributes.util';

function makeStop(overrides: Partial<LaneStop> = {}): LaneStop {
  return {
    id: 1, code: 'AAA', name: 'Stop', location: 'Somewhere', type: 'Air Hub', temperature: 'Ambient',
    complianceStatus: 'GDP Certified', riskTag: 'Risk Low', riskTone: 'positive', leadTime: '10 Hours',
    laneLabel: 'Stop', facility: 'Carrier', summary: 'Summary', planItems: [], ...overrides,
  };
}

describe('storageTypeForSite', () => {
  it('is deterministic — the same site id always yields the same result', () => {
    expect(storageTypeForSite(42)).toBe(storageTypeForSite(42));
    expect(storageTypeForSite(4213)).toBe(storageTypeForSite(4213));
  });

  it('falls back to "unspecified" for a site with no id (no company assigned)', () => {
    expect(storageTypeForSite(null)).toBe('unspecified');
  });

  it('always returns a value from the documented enum', () => {
    for (let id = 1; id <= 50; id++) {
      expect(STORAGE_TYPES).toContain(storageTypeForSite(id));
    }
  });

  it('produces more than one distinct value across a range of ids (not a constant)', () => {
    const results = new Set(Array.from({ length: 50 }, (_, i) => storageTypeForSite(i + 1)));
    expect(results.size).toBeGreaterThan(1);
  });
});

describe('supportedTransportModesForSite', () => {
  it('returns null (unknown) for no site id, not an empty array', () => {
    expect(supportedTransportModesForSite(null)).toBeNull();
  });

  it('is deterministic and a non-empty subset of the vocabulary for a known site', () => {
    const modes = supportedTransportModesForSite(7);
    expect(modes).toEqual(supportedTransportModesForSite(7));
    expect(modes!.length).toBeGreaterThan(0);
    for (const mode of modes!) expect(TRANSPORT_MODE_VOCABULARY).toContain(mode);
  });
});

describe('availableTransportModesForSegment', () => {
  it('never fabricates a restriction when both endpoints are unknown', () => {
    expect(availableTransportModesForSegment(null, null)).toEqual(TRANSPORT_MODE_VOCABULARY);
  });

  it('does not let an unknown endpoint narrow the known endpoint\'s modes', () => {
    const known = supportedTransportModesForSite(3);
    expect(availableTransportModesForSegment(3, null)).toEqual(known);
    expect(availableTransportModesForSegment(null, 3)).toEqual(known);
  });

  it('is the intersection of both known endpoints\' supported modes', () => {
    const fromModes = supportedTransportModesForSite(11)!;
    const toModes = supportedTransportModesForSite(12)!;
    const expected = fromModes.filter((m) => toModes.includes(m));
    expect(availableTransportModesForSegment(11, 12)).toEqual(expected);
  });
});

describe('requiresColdChainHandling', () => {
  it('recognizes cold-chain temperature strings', () => {
    expect(requiresColdChainHandling('2C - 8C (Cold Chain)')).toBe(true);
    expect(requiresColdChainHandling('Cold Room')).toBe(true);
    expect(requiresColdChainHandling('-20C Frozen')).toBe(true);
  });

  it('does not flag ambient temperature strings', () => {
    expect(requiresColdChainHandling('15C - 25C (Ambient)')).toBe(false);
    expect(requiresColdChainHandling('')).toBe(false);
  });
});

describe('isControlledSubstanceText', () => {
  it('matches the exact product-catalog phrasing case-insensitively', () => {
    expect(isControlledSubstanceText('Controlled Substance (Opioid Analgesic)')).toBe(true);
    expect(isControlledSubstanceText('controlled substance run')).toBe(true);
  });

  it('does not match unrelated text', () => {
    expect(isControlledSubstanceText('Vaccine Shipment (2-8C Cold Chain)')).toBe(false);
    expect(isControlledSubstanceText(null)).toBe(false);
  });
});

describe('deriveSiteCapabilityRiskFlags — the two required linkages', () => {
  it('flags a cold-chain stop whose site storage is not cold_chain_2_8', () => {
    // Find a stop id whose deterministic storage type is genuinely NOT
    // cold_chain_2_8, so the flag's presence is actually exercising the
    // mismatch branch rather than accidentally landing on a match.
    let id = 1;
    while (storageTypeForSite(id) === 'cold_chain_2_8') id++;
    const stop = makeStop({ id, temperature: '2C - 8C (Cold Chain)' });

    const flags = deriveSiteCapabilityRiskFlags([stop], { requiresControlledSubstanceHandling: false });

    expect(flags).toHaveLength(1);
    expect(flags[0].kind).toBe('cold_chain');
    expect(flags[0].stopId).toBe(id);
  });

  it('does not flag a cold-chain stop whose site storage IS cold_chain_2_8', () => {
    let id = 1;
    while (storageTypeForSite(id) !== 'cold_chain_2_8') id++;
    const stop = makeStop({ id, temperature: '2C - 8C (Cold Chain)' });

    const flags = deriveSiteCapabilityRiskFlags([stop], { requiresControlledSubstanceHandling: false });
    expect(flags).toHaveLength(0);
  });

  it('does not flag an ambient stop at all, regardless of its site storage', () => {
    const stop = makeStop({ id: 999, temperature: '15C - 25C (Ambient)' });
    const flags = deriveSiteCapabilityRiskFlags([stop], { requiresControlledSubstanceHandling: false });
    expect(flags).toHaveLength(0);
  });

  it('flags every stop on a controlled-substance lane whose site is not a controlled_substance_vault', () => {
    let id = 1;
    while (storageTypeForSite(id) === 'controlled_substance_vault') id++;
    const stop = makeStop({ id, temperature: 'Ambient' });

    const flags = deriveSiteCapabilityRiskFlags([stop], { requiresControlledSubstanceHandling: true });

    expect(flags).toHaveLength(1);
    expect(flags[0].kind).toBe('controlled_substance');
  });

  it('does not flag a controlled-substance-lane stop whose site IS a controlled_substance_vault', () => {
    let id = 1;
    while (storageTypeForSite(id) !== 'controlled_substance_vault') id++;
    const stop = makeStop({ id, temperature: 'Ambient' });

    const flags = deriveSiteCapabilityRiskFlags([stop], { requiresControlledSubstanceHandling: true });
    expect(flags).toHaveLength(0);
  });

  it('can flag the same stop for both reasons at once when both conditions apply', () => {
    let id = 1;
    while (storageTypeForSite(id) === 'cold_chain_2_8' || storageTypeForSite(id) === 'controlled_substance_vault') id++;
    const stop = makeStop({ id, temperature: '-20C Frozen' });

    const flags = deriveSiteCapabilityRiskFlags([stop], { requiresControlledSubstanceHandling: true });
    expect(flags.map((f) => f.kind).sort()).toEqual(['cold_chain', 'controlled_substance']);
  });
});

describe('deriveCertificationRequirement', () => {
  it('suggests GDP + IATA CEIV Pharma for a cold-chain stop on an Air Hub leg', () => {
    expect(deriveCertificationRequirement('2C - 8C (Cold Chain)', 'Air Hub')).toBe('GDP + IATA CEIV Pharma');
  });

  it('suggests plain GDP for a cold-chain stop on a Ground/Reefer leg', () => {
    expect(deriveCertificationRequirement('2C - 8C (Cold Chain)', 'Ground/Reefer')).toBe('GDP');
  });

  it('returns null (no suggestion) when the stop does not require cold-chain handling', () => {
    expect(deriveCertificationRequirement('15C - 25C (Ambient)', 'Air Hub')).toBeNull();
  });

  it('returns null when the mode is not one this rule covers, even for a cold-chain stop', () => {
    expect(deriveCertificationRequirement('2C - 8C (Cold Chain)', 'Final Mile Van')).toBeNull();
  });
});
