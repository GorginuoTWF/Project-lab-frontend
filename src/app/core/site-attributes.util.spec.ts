import { LaneStop } from './models';
import {
  CAPABILITY_MATRIX,
  STORAGE_TYPES,
  TRANSPORT_MODE_VOCABULARY,
  availableTransportModesForSegment,
  checkTemperatureCapabilityConflict,
  deriveCertificationRequirement,
  deriveHandlingRequirement,
  deriveSiteCapabilityRiskFlags,
  isControlledSubstanceText,
  requiresColdChainHandling,
  siteCapabilityCoversRequirement,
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

  // Блок 2 (round 2) domain fix: a frozen site is COLDER than a 2-8C
  // requirement, not merely "not equal to it" — the old exact-match check
  // incorrectly flagged this as a conflict.
  it('does not flag a cold-chain (2-8C) requirement at a frozen site — frozen legitimately covers it', () => {
    let id = 1;
    while (storageTypeForSite(id) !== 'frozen_minus_20') id++;
    const stop = makeStop({ id, temperature: '2C - 8C (Cold Chain)' });

    const flags = deriveSiteCapabilityRiskFlags([stop], { requiresControlledSubstanceHandling: false });
    expect(flags).toHaveLength(0);
  });

  it('DOES flag a frozen (-20C) requirement at a merely cold_chain_2_8 site — that site is not cold enough', () => {
    let id = 1;
    while (storageTypeForSite(id) !== 'cold_chain_2_8') id++;
    const stop = makeStop({ id, temperature: '-20C Frozen' });

    const flags = deriveSiteCapabilityRiskFlags([stop], { requiresControlledSubstanceHandling: false });
    expect(flags).toHaveLength(1);
    expect(flags[0].kind).toBe('cold_chain');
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

describe('deriveHandlingRequirement', () => {
  it('recognizes the three temperatureOptions strings lane-editor already uses', () => {
    expect(deriveHandlingRequirement('2C - 8C (Cold Chain)')).toBe('cold_chain_2_8');
    expect(deriveHandlingRequirement('15C - 25C (Ambient)')).toBe('ambient');
    expect(deriveHandlingRequirement('-20C Frozen')).toBe('frozen_minus_20');
  });

  it('returns null for unrecognized free text rather than guessing', () => {
    expect(deriveHandlingRequirement('Room temperature, ish')).toBeNull();
    expect(deriveHandlingRequirement('')).toBeNull();
  });
});

describe('CAPABILITY_MATRIX / siteCapabilityCoversRequirement', () => {
  it('a colder site covers every less-demanding requirement (domain fix: frozen covers 2-8C)', () => {
    expect(siteCapabilityCoversRequirement('frozen_minus_20', 'frozen_minus_20')).toBe(true);
    expect(siteCapabilityCoversRequirement('frozen_minus_20', 'cold_chain_2_8')).toBe(true);
    expect(siteCapabilityCoversRequirement('frozen_minus_20', 'ambient')).toBe(true);
  });

  it('a warmer site never covers a colder requirement', () => {
    expect(siteCapabilityCoversRequirement('cold_chain_2_8', 'frozen_minus_20')).toBe(false);
    expect(siteCapabilityCoversRequirement('ambient', 'cold_chain_2_8')).toBe(false);
  });

  it('bonded_warehouse, cross_dock, and controlled_substance_vault carry no more capability than plain ambient storage', () => {
    for (const capability of ['bonded_warehouse', 'cross_dock', 'controlled_substance_vault'] as const) {
      expect(siteCapabilityCoversRequirement(capability, 'ambient')).toBe(true);
      expect(siteCapabilityCoversRequirement(capability, 'cold_chain_2_8')).toBe(false);
    }
  });

  it('unspecified claims no capability at all', () => {
    expect(CAPABILITY_MATRIX.unspecified).toEqual([]);
  });

  it('every StorageType has a matrix row', () => {
    for (const type of STORAGE_TYPES) {
      expect(CAPABILITY_MATRIX[type]).toBeDefined();
    }
  });
});

describe('checkTemperatureCapabilityConflict', () => {
  it('flags a real conflict naming both the site and both sides of the mismatch (the reported carrier office / bonded_warehouse / 2-8C case)', () => {
    const result = checkTemperatureCapabilityConflict('carrier office (Brussels)', 'bonded_warehouse', '2C - 8C (Cold Chain)');
    expect(result.conflict).toBe(true);
    expect(result.unverified).toBe(false);
    expect(result.reason).toContain('carrier office (Brussels)');
    expect(result.reason).toContain('bonded_warehouse');
    expect(result.reason).toContain('cold_chain_2_8');
  });

  it('does not flag a compatible combination', () => {
    const result = checkTemperatureCapabilityConflict('Beta Cold Warehouse', 'cold_chain_2_8', '2C - 8C (Cold Chain)');
    expect(result.conflict).toBe(false);
    expect(result.reason).toBeNull();
  });

  it('marks an unspecified site capability as unverified, not a confirmed conflict', () => {
    const result = checkTemperatureCapabilityConflict('Unknown Site', 'unspecified', '2C - 8C (Cold Chain)');
    expect(result.conflict).toBe(false);
    expect(result.unverified).toBe(true);
    expect(result.reason).not.toBeNull();
  });

  it('does not flag anything when the temperature text is not one this app recognizes', () => {
    const result = checkTemperatureCapabilityConflict('Some Site', 'ambient', 'Room temperature, ish');
    expect(result.conflict).toBe(false);
    expect(result.unverified).toBe(false);
    expect(result.reason).toBeNull();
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
