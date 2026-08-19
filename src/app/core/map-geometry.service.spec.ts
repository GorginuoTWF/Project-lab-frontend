import { LaneMapPoint, LaneStop } from './models';
import { buildMapPath, buildMapPathSegments, projectCoordinate, resolveGeoCoordinate } from './map-geometry.service';
import { LOGISTICS_LOCATIONS } from './demo-data';

function makePoint(overrides: Partial<LaneMapPoint> = {}): LaneMapPoint {
  return {
    stopId: 1, code: 'BRU', label: 'Brussels', location: 'Brussels, Belgium',
    x: 10, y: 10, tone: 'positive', kind: 'start', isActive: false,
    ...overrides,
  };
}

function makeStop(overrides: Partial<LaneStop> = {}): LaneStop {
  return {
    id: 1, code: 'BRU', name: 'carrier office', location: 'Brussels, Belgium', type: 'Air Hub',
    temperature: '2C - 8C (Cold Chain)', complianceStatus: 'Pending Review', riskTag: 'Risk Low',
    riskTone: 'positive', leadTime: '12 Hours', laneLabel: 'Checkpoint', facility: 'TBD',
    summary: '', planItems: [],
    ...overrides,
  };
}

// Блок 3 (round 2): the map's marker/arc/background layers all resolve
// coordinates through this one projectCoordinate function — no second,
// divergent interpolation formula anywhere in the map module. These
// reference points regression-test that a stop marker for a known city
// lands at the exact same pixel as that city's own background dot.
describe('projectCoordinate — reference points', () => {
  const REFERENCE_CITIES: ReadonlyArray<{ code: string; tolerancePx: number }> = [
    { code: 'BRU', tolerancePx: 3 },
    { code: 'YYZ', tolerancePx: 3 },
    { code: 'MAD', tolerancePx: 3 },
    { code: 'JFK', tolerancePx: 3 },
    { code: 'SIN', tolerancePx: 3 },
  ];

  REFERENCE_CITIES.forEach(({ code, tolerancePx }) => {
    it(`projects ${code} within ${tolerancePx}px of its known lat/lon position`, () => {
      const location = LOGISTICS_LOCATIONS.find((loc) => loc.code === code);
      expect(location).toBeTruthy();
      const { x, y } = projectCoordinate({ latitude: location!.lat, longitude: location!.lon });
      // Expected pixel position computed independently from the same
      // equirectangular formula documented on projectCoordinate's own
      // comment, not copy-pasted from its implementation.
      const expectedX = ((location!.lon + 180) / 360) * 360;
      const expectedY = ((90 - location!.lat) / 180) * 220;
      expect(Math.abs(x - expectedX)).toBeLessThanOrEqual(tolerancePx);
      expect(Math.abs(y - expectedY)).toBeLessThanOrEqual(tolerancePx);
    });
  });
});

describe('resolveGeoCoordinate — stop markers land on their own city, not a country centroid or an interpolated guess', () => {
  it('resolves a Toronto stop (code YYZ) to Toronto itself, not the Canada country centroid', () => {
    const toronto = LOGISTICS_LOCATIONS.find((loc) => loc.code === 'YYZ')!;
    const coord = resolveGeoCoordinate(makeStop({ code: 'YYZ', name: 'Pharma', location: 'Toronto, Canada' }));
    expect(coord).toEqual({ latitude: toronto.lat, longitude: toronto.lon });
  });

  it('resolves a Madrid stop (code MAD) to Madrid itself, not falling through to interpolation', () => {
    const madrid = LOGISTICS_LOCATIONS.find((loc) => loc.code === 'MAD')!;
    const coord = resolveGeoCoordinate(makeStop({ code: 'MAD', name: 'Transit Hub', location: 'Madrid, Spain' }));
    expect(coord).toEqual({ latitude: madrid.lat, longitude: madrid.lon });
  });

  it('a stop marker resolves to the exact same pixel as that city\'s own background hub dot', () => {
    const brussels = LOGISTICS_LOCATIONS.find((loc) => loc.code === 'BRU')!;
    const stopCoord = resolveGeoCoordinate(makeStop({ code: 'BRU', name: 'carrier office', location: 'Brussels, Belgium' }));
    const markerPx = projectCoordinate(stopCoord!);
    const hubPx = projectCoordinate({ latitude: brussels.lat, longitude: brussels.lon });
    expect(markerPx).toEqual(hubPx);
  });

  it('matches by code case-insensitively', () => {
    const toronto = LOGISTICS_LOCATIONS.find((loc) => loc.code === 'YYZ')!;
    const coord = resolveGeoCoordinate(makeStop({ code: 'yyz', name: 'Pharma', location: 'Toronto, Canada' }));
    expect(coord).toEqual({ latitude: toronto.lat, longitude: toronto.lon });
  });

  it('falls back to the keyword lookup for a demo-fixture facility code with no LOGISTICS_LOCATIONS entry', () => {
    const coord = resolveGeoCoordinate(makeStop({ code: 'bru-wh', name: 'Pharma Hub Brussels', location: '', facility: '' }));
    expect(coord).not.toBeNull();
  });

  it('returns null for a stop with no known code or keyword match at all', () => {
    const coord = resolveGeoCoordinate(makeStop({ code: 'ZZZ99', name: 'Nowhere', location: '', facility: '' }));
    expect(coord).toBeNull();
  });
});

describe('buildMapPathSegments', () => {
  it('returns stops.length - 1 segments for a multi-stop route', () => {
    const points = [
      makePoint({ stopId: 1, x: 0, y: 0 }),
      makePoint({ stopId: 2, x: 10, y: 5 }),
      makePoint({ stopId: 3, x: 20, y: 0 }),
      makePoint({ stopId: 4, x: 30, y: 8 }),
    ];
    const segments = buildMapPathSegments(points);
    expect(segments.length).toBe(points.length - 1);
  });

  it('indexes each segment to its from/to point pair in order', () => {
    const points = [makePoint({ x: 0, y: 0 }), makePoint({ x: 10, y: 0 }), makePoint({ x: 20, y: 0 })];
    const segments = buildMapPathSegments(points);
    expect(segments.map((s) => [s.fromIndex, s.toIndex])).toEqual([[0, 1], [1, 2]]);
  });

  it('returns no segments for 0 or 1 points', () => {
    expect(buildMapPathSegments([])).toEqual([]);
    expect(buildMapPathSegments([makePoint()])).toEqual([]);
  });

  it('draws the same curve as buildMapPath — concatenating segment paths reconstructs an equivalent multi-point path', () => {
    const points = [makePoint({ x: 0, y: 0 }), makePoint({ x: 10, y: 5 }), makePoint({ x: 20, y: 0 })];
    const whole = buildMapPath(points);
    const segments = buildMapPathSegments(points);
    // Each segment's own "M x y Q cx cy x2 y2" should reproduce the same
    // control point the combined path used for that leg.
    segments.forEach((seg) => {
      const q = seg.d.split(' Q ')[1];
      expect(whole).toContain(`Q ${q}`);
    });
  });
});
