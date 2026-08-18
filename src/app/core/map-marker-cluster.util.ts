// Блок 2: groups map markers that sit within `threshold` viewBox units of
// each other into a single cluster (single-linkage / flood-fill, not
// k-means — order-independent and cheap for the handful of stops this app
// ever draws). Pure, Angular-free — same testable-without-TestBed pattern
// as route-estimate.util.ts and map-label-layout.util.ts.

export interface ClusterPoint {
  x: number;
  y: number;
}

export interface MarkerCluster<T extends ClusterPoint> {
  x: number;
  y: number;
  members: T[];
}

export function clusterMapPoints<T extends ClusterPoint>(points: readonly T[], threshold: number): MarkerCluster<T>[] {
  const visited = new Array(points.length).fill(false);
  const clusters: MarkerCluster<T>[] = [];

  for (let i = 0; i < points.length; i++) {
    if (visited[i]) continue;
    visited[i] = true;
    const stack = [i];
    const memberIndexes: number[] = [];

    while (stack.length) {
      const current = stack.pop()!;
      memberIndexes.push(current);
      for (let j = 0; j < points.length; j++) {
        if (visited[j]) continue;
        const dx = points[current].x - points[j].x;
        const dy = points[current].y - points[j].y;
        if (Math.sqrt(dx * dx + dy * dy) <= threshold) {
          visited[j] = true;
          stack.push(j);
        }
      }
    }

    const members = memberIndexes.map((idx) => points[idx]);
    clusters.push({
      x: members.reduce((sum, m) => sum + m.x, 0) / members.length,
      y: members.reduce((sum, m) => sum + m.y, 0) / members.length,
      members,
    });
  }

  return clusters;
}
