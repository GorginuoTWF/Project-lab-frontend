// Блок 2: greedy label-collision layout for the supply-chain map. Pure,
// Angular-free geometry so it's directly unit-testable (same pattern as
// route-estimate.util.ts) — no DOM text measurement, since the real
// rendered glyph metrics aren't available outside a browser. Widths are an
// approximation (see estimateLabelWidth); that's an accepted trade-off for
// a demo map, not a claim of pixel-perfect layout.

export interface LabelLayoutInput {
  x: number;
  y: number;
  text: string;
  // Higher priority is placed first, so it wins any contested space.
  // Ties keep their original array order.
  priority: number;
}

export interface LabelPlacement {
  visible: boolean;
  // Offset from the point to the label's anchor position, in the same
  // units as x/y — 0 when not visible (label is hidden by default,
  // revealed on hover by the caller's own CSS).
  dx: number;
  dy: number;
  anchor: 'start' | 'middle' | 'end';
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function boxesOverlap(a: Box, b: Box): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

/** Average glyph width as a fraction of font size — a common sans-serif rule of thumb, not a measurement of this app's actual font. */
const AVG_CHAR_WIDTH_RATIO = 0.62;

export function estimateLabelWidth(text: string, fontSize: number): number {
  return text.length * fontSize * AVG_CHAR_WIDTH_RATIO;
}

type CandidateId = 'right' | 'left' | 'top' | 'bottom';

function candidateBox(point: LabelLayoutInput, candidate: CandidateId, width: number, height: number, gap: number): { box: Box; dx: number; dy: number; anchor: LabelPlacement['anchor'] } {
  const halfHeight = height / 2;
  switch (candidate) {
    case 'right':
      return { box: { x0: point.x + gap, y0: point.y - halfHeight, x1: point.x + gap + width, y1: point.y + halfHeight }, dx: gap, dy: 0, anchor: 'start' };
    case 'left':
      return { box: { x0: point.x - gap - width, y0: point.y - halfHeight, x1: point.x - gap, y1: point.y + halfHeight }, dx: -gap, dy: 0, anchor: 'end' };
    case 'top':
      return { box: { x0: point.x - width / 2, y0: point.y - gap - height, x1: point.x + width / 2, y1: point.y - gap }, dx: 0, dy: -gap, anchor: 'middle' };
    case 'bottom':
      return { box: { x0: point.x - width / 2, y0: point.y + gap, x1: point.x + width / 2, y1: point.y + gap + height }, dx: 0, dy: gap + height, anchor: 'middle' };
  }
}

/**
 * Greedy label placement: for each point (highest priority first), try the
 * 4 candidate positions in order (right, left, top, bottom) and take the
 * first that doesn't overlap an already-placed label's box. A point that
 * fits nowhere is marked not visible rather than stacked on top of
 * another label — the caller is expected to still show it on hover.
 */
export function layoutMapLabels(points: readonly LabelLayoutInput[], fontSize: number, gap: number): LabelPlacement[] {
  const order = points.map((_, index) => index).sort((a, b) => points[b].priority - points[a].priority);
  const lineHeight = fontSize * 1.3;
  const placedBoxes: Box[] = [];
  const results: LabelPlacement[] = points.map(() => ({ visible: false, dx: 0, dy: 0, anchor: 'middle' }));

  for (const index of order) {
    const point = points[index];
    const width = estimateLabelWidth(point.text, fontSize);
    const candidates: CandidateId[] = ['right', 'left', 'top', 'bottom'];
    let placed = false;
    for (const candidate of candidates) {
      const { box, dx, dy, anchor } = candidateBox(point, candidate, width, lineHeight, gap);
      if (placedBoxes.some((existing) => boxesOverlap(existing, box))) continue;
      placedBoxes.push(box);
      results[index] = { visible: true, dx, dy, anchor };
      placed = true;
      break;
    }
    if (!placed) {
      results[index] = { visible: false, dx: 0, dy: -gap, anchor: 'middle' };
    }
  }

  return results;
}
