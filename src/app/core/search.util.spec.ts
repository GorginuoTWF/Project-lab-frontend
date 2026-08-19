import { LaneVariant } from './models';
import { buildSearchResults, matchesSearchQuery, MIN_SEARCH_QUERY_LENGTH, normalizeForSearch } from './search.util';

function makeLane(overrides: Partial<LaneVariant> = {}): LaneVariant {
  return {
    id: 'lane-1',
    label: 'JFK Primary Route',
    title: 'BRU → JFK → BOS',
    score: '94%',
    duration: '~36 Hours',
    tone: 'positive',
    summary: 'Test lane',
    stops: [],
    ...overrides,
  };
}

function makeStop(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    code: 'BRU-AIR',
    name: 'Brussels Airport',
    location: 'Zaventem, Belgium',
    type: 'Air Hub',
    temperature: 'Cold Room',
    complianceStatus: 'GDP Certified',
    riskTag: 'Risk Low',
    riskTone: 'positive' as const,
    leadTime: '8 Hours',
    laneLabel: 'Origin',
    facility: 'Nordwind Cargo',
    summary: 'Origin facility',
    planItems: [],
    ...overrides,
  };
}

describe('normalizeForSearch', () => {
  it('lowercases plain text', () => {
    expect(normalizeForSearch('JFK Primary Route')).toBe('jfk primary route');
  });

  it('strips diacritics so accented and plain forms match the same way', () => {
    expect(normalizeForSearch('Kraków')).toBe('krakow');
    expect(normalizeForSearch('É')).toBe('e');
    expect(normalizeForSearch('café')).toBe('cafe');
  });
});

describe('matchesSearchQuery', () => {
  it('matches a case-insensitive substring', () => {
    expect(matchesSearchQuery('Brussels Airport', normalizeForSearch('brussels'))).toBe(true);
    expect(matchesSearchQuery('Brussels Airport', normalizeForSearch('AIRPORT'))).toBe(true);
  });

  it('matches diacritic-insensitively in both directions', () => {
    expect(matchesSearchQuery('Kraków Distribution Center', normalizeForSearch('krakow'))).toBe(true);
    expect(matchesSearchQuery('Krakow Distribution Center', normalizeForSearch('kraków'))).toBe(true);
  });

  it('does not match unrelated text', () => {
    expect(matchesSearchQuery('Brussels Airport', normalizeForSearch('tokyo'))).toBe(false);
  });

  it('never matches an empty query', () => {
    expect(matchesSearchQuery('Brussels Airport', '')).toBe(false);
  });
});

describe('buildSearchResults', () => {
  it('returns no groups below the minimum query length', () => {
    expect(MIN_SEARCH_QUERY_LENGTH).toBe(2);
    const lanes = [makeLane()];
    expect(buildSearchResults(lanes, 'j')).toEqual([]);
    expect(buildSearchResults(lanes, ' j ')).toEqual([]);
    expect(buildSearchResults(lanes, '')).toEqual([]);
  });

  it('matches a lane by label or title and groups it under "Lanes"', () => {
    const lanes = [makeLane({ id: 'lane-1', label: 'JFK Primary Route', title: 'BRU → JFK → BOS' })];
    const groups = buildSearchResults(lanes, 'jfk');
    expect(groups).toHaveLength(1);
    expect(groups[0].kind).toBe('lane');
    expect(groups[0].label).toBe('Lanes');
    expect(groups[0].results).toEqual([
      { kind: 'lane', key: 'lane:lane-1', title: 'JFK Primary Route', subtitle: 'BRU → JFK → BOS', laneId: 'lane-1' },
    ]);
  });

  it('matches a stop by code, name, location, or facility and groups it under "Stops"', () => {
    const lanes = [
      makeLane({
        id: 'lane-2',
        label: 'ORD Route',
        stops: [makeStop({ id: 5, code: 'ORD-HUB', name: "Chicago O'Hare", location: 'Chicago, USA', facility: 'Vantage Healthcare' })],
      }),
    ];
    expect(buildSearchResults(lanes, 'ord-hub')[0].results[0].key).toBe('stop:lane-2:5');
    expect(buildSearchResults(lanes, 'chicago')[0].kind).toBe('stop');
    expect(buildSearchResults(lanes, 'vantage healthcare')[0].results[0].subtitle).toBe('ORD Route · Chicago, USA');
  });

  it('groups lanes and stops separately when both match the same query', () => {
    const lanes = [
      makeLane({
        id: 'lane-3',
        label: 'Boston Route',
        title: 'BRU → BOS',
        stops: [makeStop({ id: 9, name: 'Boston Distribution Center', location: 'Boston, USA' })],
      }),
    ];
    const groups = buildSearchResults(lanes, 'boston');
    expect(groups.map((g) => g.kind)).toEqual(['lane', 'stop']);
    expect(groups[0].results).toHaveLength(1);
    expect(groups[1].results).toHaveLength(1);
  });

  it('omits a group entirely when it has zero matches, rather than returning it empty', () => {
    const lanes = [makeLane({ label: 'JFK Route', title: 'A → B', stops: [] })];
    const groups = buildSearchResults(lanes, 'jfk');
    expect(groups.some((g) => g.kind === 'stop')).toBe(false);
  });

  it('returns no groups at all when nothing matches', () => {
    const lanes = [makeLane({ label: 'JFK Route', stops: [makeStop({ name: 'Brussels Airport' })] })];
    expect(buildSearchResults(lanes, 'nonexistent-query')).toEqual([]);
  });

  it('searches across every lane, not just the first', () => {
    const lanes = [
      makeLane({ id: 'lane-a', label: 'Route A', stops: [] }),
      makeLane({ id: 'lane-b', label: 'Route B — Tokyo', stops: [] }),
    ];
    const groups = buildSearchResults(lanes, 'tokyo');
    expect(groups[0].results).toEqual([
      { kind: 'lane', key: 'lane:lane-b', title: 'Route B — Tokyo', subtitle: lanes[1].title, laneId: 'lane-b' },
    ]);
  });
});
