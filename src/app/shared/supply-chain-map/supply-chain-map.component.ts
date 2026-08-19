import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { buildMapPath, MapGeometryService, projectCoordinate } from '../../core/map-geometry.service';
import { LOGISTICS_LOCATIONS } from '../../core/demo-data';
import { getTransportModeIconType } from '../../core/lane-format.util';
import { LabelPlacement, layoutMapLabels } from '../../core/map-label-layout.util';
import { clusterMapPoints, MarkerCluster } from '../../core/map-marker-cluster.util';
import { LaneMapPoint, MapHub, MapRouteSegment, MapViewBox } from '../../core/models';

const FULL_WORLD: MapViewBox = { x: 0, y: 0, w: 360, h: 220 };

// Блок 3 (round 2): human labels for the dash-per-mode line styles defined
// in supply-chain-map.component.css (.map-route--<key>) — used to build the
// line-style legend so "dashed vs solid means a different transport mode"
// is stated on screen instead of left implicit.
const MODE_LEGEND_LABELS: Record<string, string> = {
  airplane: 'Air (solid)',
  truck: 'Road (dashed)',
  ship: 'Sea (fine dotted)',
  train: 'Rail (dash-dot)',
  courier: 'Courier / final mile (dotted)',
};

/**
 * The interactive supply-chain SVG map: world outline, background hub dots,
 * a route line with markers, and pan/zoom/fit controls. Previously this
 * ~120-line SVG block (plus its pan/zoom/fit handlers) was duplicated nearly
 * verbatim across the Lane Builder, Lane Editor, and Lane Overview sections
 * of the old monolithic component — this is that logic, written once.
 *
 * `fitTrigger` controls when the map auto-fits to `points`: it re-fits
 * whenever this value changes by reference/equality. Pass `points()` itself
 * to auto-fit on every point change (used by Lane Builder, where the point
 * set only changes when origin/destination/checkpoints change), or a
 * narrower value like the active lane id (used by Lane Editor/Overview, so
 * unrelated stop edits don't yank the viewport away from the user).
 */
@Component({
  selector: 'app-supply-chain-map',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './supply-chain-map.component.html',
  styleUrls: ['./supply-chain-map.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SupplyChainMapComponent {
  private readonly mapGeometry = inject(MapGeometryService);

  readonly points = input<LaneMapPoint[]>([]);
  // Блок 1: per-leg mode/carrier/lead-time + implausible-leg data. Optional
  // — callers that haven't been updated yet (lane-builder, lane-editor,
  // both still on the pre-Блок-1 `points`-only contract) fall back to one
  // uniform-styled path built from `points`, same as before this block.
  readonly segments = input<MapRouteSegment[]>([]);
  readonly fitTrigger = input<unknown>(undefined);
  readonly highlightHubCodes = input<readonly string[]>([]);
  readonly interactiveHubs = input(false);

  readonly hubClick = output<MapHub>();
  readonly markerClick = output<number>();

  private readonly svgRef = viewChild<ElementRef<SVGSVGElement>>('mapSvg');

  readonly landPaths = this.mapGeometry.landPaths;
  readonly countryPaths = this.mapGeometry.countryPaths;

  readonly viewBox = signal<MapViewBox>({ ...FULL_WORLD });
  private dragOrigin: { mouseX: number; mouseY: number; vbX: number; vbY: number } | null = null;

  readonly viewBoxStr = computed(() => {
    const v = this.viewBox();
    return `${v.x.toFixed(2)} ${v.y.toFixed(2)} ${v.w.toFixed(2)} ${v.h.toFixed(2)}`;
  });
  readonly labelSize = computed(() => ((this.viewBox().w / FULL_WORLD.w) * 3.0).toFixed(2));
  readonly markerR = computed(() => ((this.viewBox().w / FULL_WORLD.w) * 2.2).toFixed(2));
  readonly hubR = computed(() => ((this.viewBox().w / FULL_WORLD.w) * 1.1).toFixed(2));
  readonly strokeW = computed(() => ((this.viewBox().w / FULL_WORLD.w) * 0.9).toFixed(2));

  /** One renderable path per leg, either from the caller's `segments` (Блок 1, mode-styled + tooltipped) or, when that's empty, a single fallback path covering the whole route (pre-Блок-1 behavior). */
  readonly displaySegments = computed<{ d: string; modeClass: string; implausible: boolean; tooltip: string }[]>(() => {
    const provided = this.segments();
    if (provided.length) {
      return provided.map((seg) => ({
        d: seg.d,
        modeClass: `map-route--${getTransportModeIconType(seg.mode)}`,
        implausible: seg.implausible,
        tooltip: seg.implausible && seg.implausibleReason
          ? `Implausible leg: ${seg.implausibleReason}`
          : `${seg.mode || 'Transport'} · ${seg.carrier || 'Unknown carrier'} · ${seg.leadTime || 'Lead time TBD'}`,
      }));
    }
    const d = buildMapPath(this.points());
    return d ? [{ d, modeClass: '', implausible: false, tooltip: '' }] : [];
  });

  /** De-duped, first-appearance-ordered list of line styles actually used by the current route's legs — empty (and hidden) when the caller hasn't provided per-leg `segments` at all. */
  readonly routeModeLegend = computed<{ modeClass: string; label: string }[]>(() => {
    const seen = new Set<string>();
    const legend: { modeClass: string; label: string }[] = [];
    for (const seg of this.segments()) {
      const type = getTransportModeIconType(seg.mode);
      if (seen.has(type)) continue;
      seen.add(type);
      legend.push({ modeClass: `map-route--${type}`, label: MODE_LEGEND_LABELS[type] ?? seg.mode });
    }
    return legend;
  });

  private readonly allHubs = computed<MapHub[]>(() =>
    LOGISTICS_LOCATIONS.map((loc) => {
      const p = projectCoordinate({ latitude: loc.lat, longitude: loc.lon });
      return { code: loc.code, city: loc.city, country: loc.country, px: p.x, py: p.y, loc };
    }),
  );

  readonly visibleHubs = computed<MapHub[]>(() => {
    const v = this.viewBox();
    const pad = v.w * 0.15;
    const routeCodes = new Set(this.points().map((p) => p.code));
    const highlighted = new Set(this.highlightHubCodes());
    const zoom = FULL_WORLD.w / v.w;
    return this.allHubs().filter((hub) => {
      // A route marker already draws its own dot+label at this exact
      // projected point (both go through projectCoordinate) — drawing the
      // background hub dot here too would duplicate it (Блок 3).
      if (routeCodes.has(hub.code)) return false;
      const inView = hub.px >= v.x - pad && hub.px <= v.x + v.w + pad && hub.py >= v.y - pad && hub.py <= v.y + v.h + pad;
      if (!inView) return false;
      if (highlighted.has(hub.code)) return true;
      return zoom >= 1.8;
    });
  });

  private readonly zoomScale = computed(() => this.viewBox().w / FULL_WORLD.w);

  // Блок 2: markers within this many world (FULL_WORLD-scale) units of each
  // other collapse into one cluster badge — scaled by zoomScale so it
  // behaves like a fixed on-screen distance at any zoom level, not a fixed
  // geographic one (the JFK/BOS default-zoom case this exists for is ~1
  // world unit apart at full-world zoom, comfortably under this).
  private static readonly CLUSTER_THRESHOLD = 6;
  private static readonly LABEL_GAP = 1.6;

  readonly markerClusters = computed<MarkerCluster<LaneMapPoint>[]>(() =>
    clusterMapPoints(this.points(), SupplyChainMapComponent.CLUSTER_THRESHOLD * this.zoomScale()),
  );

  /** Label placement for each SINGLE (non-clustered) route marker — clustered markers get one combined badge instead (see markerClusters). */
  readonly markerLabelPlacements = computed<Map<number, LabelPlacement>>(() => {
    const singles = this.markerClusters().filter((c) => c.members.length === 1).map((c) => c.members[0]);
    const fontSize = parseFloat(this.labelSize());
    const gap = SupplyChainMapComponent.LABEL_GAP * this.zoomScale();
    const inputs = singles.map((point) => ({
      x: point.x,
      y: point.y,
      text: point.label,
      priority: point.isActive ? 3 : point.kind === 'start' || point.kind === 'destination' ? 2 : 1,
    }));
    const placements = layoutMapLabels(inputs, fontSize, gap);
    const map = new Map<number, LabelPlacement>();
    singles.forEach((point, index) => map.set(point.stopId, placements[index]));
    return map;
  });

  markerLabelPlacement(stopId: number): LabelPlacement {
    return this.markerLabelPlacements().get(stopId) ?? { visible: true, dx: 0, dy: -parseFloat(this.markerR()) * 3.2, anchor: 'middle' };
  }

  markerLabelPos(point: LaneMapPoint): { x: number; y: number; anchor: LabelPlacement['anchor'] } {
    const placement = this.markerLabelPlacement(point.stopId);
    return { x: point.x + placement.dx, y: point.y + placement.dy, anchor: placement.anchor };
  }

  /** Same greedy layout as markers, applied to background hub labels independently (hub labels don't currently share collision space with marker labels — see docs/UI_AUDIT_2026-08-17.md for this known scoping limit). */
  readonly hubLabelPlacements = computed<Map<string, LabelPlacement>>(() => {
    const hubs = this.visibleHubs();
    const fontSize = parseFloat(this.labelSize());
    const gap = SupplyChainMapComponent.LABEL_GAP * this.zoomScale();
    const routeCodes = new Set(this.points().map((p) => p.code));
    const highlighted = new Set(this.highlightHubCodes());
    const inputs = hubs.map((hub) => ({
      x: hub.px,
      y: hub.py,
      text: hub.city,
      priority: routeCodes.has(hub.code) || highlighted.has(hub.code) ? 2 : 1,
    }));
    const placements = layoutMapLabels(inputs, fontSize, gap);
    const map = new Map<string, LabelPlacement>();
    hubs.forEach((hub, index) => map.set(hub.code, placements[index]));
    return map;
  });

  hubLabelPos(hub: MapHub): { x: number; y: number; anchor: LabelPlacement['anchor']; visible: boolean } {
    const placement = this.hubLabelPlacements().get(hub.code) ?? { visible: true, dx: 0, dy: -parseFloat(this.hubR()) * 4.0, anchor: 'middle' as const };
    return { x: hub.px + placement.dx, y: hub.py + placement.dy, anchor: placement.anchor, visible: placement.visible };
  }

  onClusterClick(cluster: MarkerCluster<LaneMapPoint>, event: Event): void {
    event.stopPropagation();
    if (cluster.members.length === 1) {
      this.markerClick.emit(cluster.members[0].stopId);
      return;
    }
    this.fitToPoints(cluster.members);
  }

  constructor() {
    this.mapGeometry.ensureLoaded();
    // Automation: re-fit whenever the caller-supplied trigger changes,
    // instead of requiring a manual "Fit Route" click every time.
    effect(() => {
      this.fitTrigger();
      this.fitToPoints(this.points());
    });
  }

  isRouteStop(code: string): boolean {
    return this.points().some((p) => p.code === code);
  }

  isHighlighted(code: string): boolean {
    return this.highlightHubCodes().includes(code);
  }

  onHubClick(hub: MapHub, event: Event): void {
    event.stopPropagation();
    if (this.interactiveHubs()) this.hubClick.emit(hub);
  }

  onWheel(event: WheelEvent): void {
    event.preventDefault();
    const svgEl = this.svgRef()?.nativeElement;
    if (!svgEl) return;
    const rect = svgEl.getBoundingClientRect();
    const v = this.viewBox();
    const scaleX = v.w / rect.width;
    const scaleY = v.h / rect.height;
    const mx = v.x + (event.clientX - rect.left) * scaleX;
    const my = v.y + (event.clientY - rect.top) * scaleY;
    const factor = event.deltaY > 0 ? 1.18 : 0.85;
    const newW = Math.min(FULL_WORLD.w, Math.max(12, v.w * factor));
    const newH = Math.min(FULL_WORLD.h, Math.max(7.3, v.h * factor));
    const newX = Math.max(0, Math.min(FULL_WORLD.w - newW, mx - (mx - v.x) * (newW / v.w)));
    const newY = Math.max(0, Math.min(FULL_WORLD.h - newH, my - (my - v.y) * (newH / v.h)));
    this.viewBox.set({ x: newX, y: newY, w: newW, h: newH });
  }

  onMouseDown(event: MouseEvent): void {
    if (event.button !== 0) return;
    const v = this.viewBox();
    this.dragOrigin = { mouseX: event.clientX, mouseY: event.clientY, vbX: v.x, vbY: v.y };
  }

  onMouseMove(event: MouseEvent): void {
    if (!this.dragOrigin) return;
    const svgEl = this.svgRef()?.nativeElement;
    if (!svgEl) return;
    const rect = svgEl.getBoundingClientRect();
    const v = this.viewBox();
    const scaleX = v.w / rect.width;
    const scaleY = v.h / rect.height;
    const dx = (event.clientX - this.dragOrigin.mouseX) * scaleX;
    const dy = (event.clientY - this.dragOrigin.mouseY) * scaleY;
    const newX = Math.max(0, Math.min(FULL_WORLD.w - v.w, this.dragOrigin.vbX - dx));
    const newY = Math.max(0, Math.min(FULL_WORLD.h - v.h, this.dragOrigin.vbY - dy));
    this.viewBox.set({ x: newX, y: newY, w: v.w, h: v.h });
  }

  onMouseUp(): void {
    this.dragOrigin = null;
  }

  zoomIn(): void {
    const v = this.viewBox();
    const cx = v.x + v.w / 2, cy = v.y + v.h / 2;
    const newW = Math.max(12, v.w * 0.75), newH = Math.max(7.3, v.h * 0.75);
    this.viewBox.set({ x: Math.max(0, cx - newW / 2), y: Math.max(0, cy - newH / 2), w: newW, h: newH });
  }

  zoomOut(): void {
    const v = this.viewBox();
    const cx = v.x + v.w / 2, cy = v.y + v.h / 2;
    const newW = Math.min(FULL_WORLD.w, v.w * 1.33), newH = Math.min(FULL_WORLD.h, v.h * 1.33);
    this.viewBox.set({ x: Math.max(0, Math.min(FULL_WORLD.w - newW, cx - newW / 2)), y: Math.max(0, Math.min(FULL_WORLD.h - newH, cy - newH / 2)), w: newW, h: newH });
  }

  fitNow(): void {
    this.fitToPoints(this.points());
  }

  private fitToPoints(points: LaneMapPoint[]): void {
    if (!points.length) { this.viewBox.set({ ...FULL_WORLD }); return; }
    const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const rX = Math.max(maxX - minX, 18), rY = Math.max(maxY - minY, 11);
    const padX = rX * 0.45, padY = rY * 0.45;
    const x = Math.max(0, minX - padX);
    const y = Math.max(0, minY - padY);
    const w = Math.min(FULL_WORLD.w - x, rX + padX * 2);
    const h = Math.min(FULL_WORLD.h - y, rY + padY * 2);
    this.viewBox.set({ x, y, w, h });
  }
}
