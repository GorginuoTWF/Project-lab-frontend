import { LaneMapPoint } from './models';
import { buildMapPath, buildMapPathSegments } from './map-geometry.service';

function makePoint(overrides: Partial<LaneMapPoint> = {}): LaneMapPoint {
  return {
    stopId: 1, code: 'BRU', label: 'Brussels', location: 'Brussels, Belgium',
    x: 10, y: 10, tone: 'positive', kind: 'start', isActive: false,
    ...overrides,
  };
}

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
