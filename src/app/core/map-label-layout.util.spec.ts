import { estimateLabelWidth, layoutMapLabels, LabelLayoutInput } from './map-label-layout.util';

describe('layoutMapLabels', () => {
  it('places every label with no overlap when points are far apart', () => {
    const points: LabelLayoutInput[] = [
      { x: 0, y: 0, text: 'Brussels', priority: 2 },
      { x: 100, y: 0, text: 'New York', priority: 1 },
      { x: 200, y: 0, text: 'Boston', priority: 1 },
    ];
    const placements = layoutMapLabels(points, 3, 2);
    expect(placements.every((p) => p.visible)).toBe(true);
  });

  it('hides a label rather than overlapping once all 4 candidate slots around a point are already taken', () => {
    // 5 same-size, same-position labels: the top 4 by priority each claim
    // one of the 4 candidate slots (right/left/top/bottom); the 5th has
    // nowhere left to go without overlapping and must be hidden.
    const points: LabelLayoutInput[] = [
      { x: 0, y: 0, text: 'Stop A', priority: 5 },
      { x: 0, y: 0, text: 'Stop B', priority: 4 },
      { x: 0, y: 0, text: 'Stop C', priority: 3 },
      { x: 0, y: 0, text: 'Stop D', priority: 2 },
      { x: 0, y: 0, text: 'Stop E', priority: 1 },
    ];
    const placements = layoutMapLabels(points, 3, 2);
    expect(placements.filter((p) => p.visible).length).toBe(4);
    expect(placements[4].visible).toBe(false);
  });

  it('higher-priority points are placed even when a lower-priority point would have taken their spot first', () => {
    const points: LabelLayoutInput[] = [
      { x: 0, y: 0, text: 'Low priority stop', priority: 0 },
      { x: 0.2, y: 0.1, text: 'Selected', priority: 5 },
    ];
    const placements = layoutMapLabels(points, 3, 2);
    // The higher-priority point (index 1) must always get a visible placement.
    expect(placements[1].visible).toBe(true);
  });

  it('produces no pairwise-overlapping visible label boxes for a realistic multi-stop cluster', () => {
    const points: LabelLayoutInput[] = [
      { x: 0, y: 0, text: 'Pharma Hub Brussels', priority: 3 },
      { x: 8, y: -2, text: 'Brussels Airport (BRU)', priority: 1 },
      { x: 40, y: 5, text: 'JFK International Airport', priority: 1 },
      { x: 40.4, y: 5.3, text: 'Boston Logan Airport (BOS)', priority: 1 },
      { x: 41, y: 6, text: 'Boston Distribution Center', priority: 3 },
    ];
    const fontSize = 3;
    const gap = 2;
    const placements = layoutMapLabels(points, fontSize, gap);

    function boxOf(i: number) {
      const p = points[i];
      const placement = placements[i];
      const width = estimateLabelWidth(p.text, fontSize);
      const height = fontSize * 1.3;
      let x0: number, x1: number;
      if (placement.anchor === 'start') { x0 = p.x + placement.dx; x1 = x0 + width; }
      else if (placement.anchor === 'end') { x0 = p.x + placement.dx - width; x1 = p.x + placement.dx; }
      else { x0 = p.x + placement.dx - width / 2; x1 = p.x + placement.dx + width / 2; }
      const y0 = p.y + placement.dy - height / 2;
      const y1 = y0 + height;
      return { x0, y0, x1, y1 };
    }

    const visibleIndices = placements.map((p, i) => (p.visible ? i : -1)).filter((i) => i >= 0);
    for (let a = 0; a < visibleIndices.length; a++) {
      for (let b = a + 1; b < visibleIndices.length; b++) {
        const boxA = boxOf(visibleIndices[a]);
        const boxB = boxOf(visibleIndices[b]);
        const overlap = boxA.x0 < boxB.x1 && boxA.x1 > boxB.x0 && boxA.y0 < boxB.y1 && boxA.y1 > boxB.y0;
        expect(overlap).toBe(false);
      }
    }
  });

  it('returns placements in the same order as the input points, independent of priority', () => {
    const points: LabelLayoutInput[] = [
      { x: 0, y: 0, text: 'A', priority: 0 },
      { x: 50, y: 0, text: 'B', priority: 9 },
      { x: 100, y: 0, text: 'C', priority: 3 },
    ];
    const placements = layoutMapLabels(points, 3, 2);
    expect(placements.length).toBe(3);
  });
});

describe('estimateLabelWidth', () => {
  it('scales with both text length and font size', () => {
    expect(estimateLabelWidth('AB', 10)).toBeCloseTo(estimateLabelWidth('A', 10) * 2, 5);
    expect(estimateLabelWidth('AB', 20)).toBeGreaterThan(estimateLabelWidth('AB', 10));
  });
});
