import { checkCarrierModeConsistency, formatLeadTime } from './lane-format.util';

describe('formatLeadTime', () => {
  it('appends "Hours" to a bare number with no unit', () => {
    expect(formatLeadTime('12')).toBe('12 Hours');
  });

  it('appends "Hours" to a bare numeric range with no unit', () => {
    expect(formatLeadTime('10-12')).toBe('10-12 Hours');
  });

  it('leaves a value that already carries a unit word untouched', () => {
    expect(formatLeadTime('8-9 Hours')).toBe('8-9 Hours');
    expect(formatLeadTime('Receiving Ready')).toBe('Receiving Ready');
    expect(formatLeadTime('~34 Hours')).toBe('~34 Hours');
  });

  it('returns an empty string as-is rather than "Hours"', () => {
    expect(formatLeadTime('')).toBe('');
    expect(formatLeadTime(undefined)).toBe('');
    expect(formatLeadTime(null)).toBe('');
  });
});

describe('checkCarrierModeConsistency', () => {
  it('flags a ground-sounding carrier ("Theta Overland Freight") at an Air Hub node', () => {
    const result = checkCarrierModeConsistency('Theta Overland Freight', 'Air Hub');
    expect(result.implausible).toBe(true);
    expect(result.reason).toContain('Theta Overland Freight');
  });

  it('flags an air-sounding carrier at a Ground/Reefer node', () => {
    const result = checkCarrierModeConsistency('Delta Airlines Cargo', 'Ground/Reefer');
    expect(result.implausible).toBe(true);
  });

  it('does not flag a real air carrier at an air node', () => {
    expect(checkCarrierModeConsistency('Nordwind Cargo', 'Air Hub').implausible).toBe(false);
  });

  it('does not flag a carrier with no mode-specific keyword at all', () => {
    expect(checkCarrierModeConsistency('Cardinal Health', 'Final Mile Van').implausible).toBe(false);
    expect(checkCarrierModeConsistency('Vantage Healthcare', 'Transit Hub').implausible).toBe(false);
  });
});
