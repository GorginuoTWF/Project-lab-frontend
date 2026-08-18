import { clusterMapPoints } from './map-marker-cluster.util';

describe('clusterMapPoints', () => {
  it('keeps far-apart points as their own single-member clusters', () => {
    const points = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 200, y: 0 }];
    const clusters = clusterMapPoints(points, 5);
    expect(clusters.length).toBe(3);
    clusters.forEach((c) => expect(c.members.length).toBe(1));
  });

  it('groups the JFK/BOS-style close pair into one cluster centered on their midpoint', () => {
    const points = [{ x: 40, y: 5 }, { x: 40.4, y: 5.3 }];
    const clusters = clusterMapPoints(points, 2);
    expect(clusters.length).toBe(1);
    expect(clusters[0].members.length).toBe(2);
    expect(clusters[0].x).toBeCloseTo(40.2, 5);
    expect(clusters[0].y).toBeCloseTo(5.15, 5);
  });

  it('chains transitively — A close to B, B close to C, but A far from C still forms one cluster', () => {
    const points = [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 6, y: 0 }];
    const clusters = clusterMapPoints(points, 3.5);
    expect(clusters.length).toBe(1);
    expect(clusters[0].members.length).toBe(3);
  });

  it('returns no clusters for an empty input', () => {
    expect(clusterMapPoints([], 5)).toEqual([]);
  });

  it('preserves the original point objects as cluster members', () => {
    const points = [{ x: 0, y: 0, id: 'a' }, { x: 1, y: 0, id: 'b' }];
    const clusters = clusterMapPoints(points, 5);
    expect(clusters[0].members.map((m) => m.id).sort()).toEqual(['a', 'b']);
  });
});
