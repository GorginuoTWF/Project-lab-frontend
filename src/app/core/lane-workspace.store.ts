import { Injectable, computed, inject, signal } from '@angular/core';
import { buildBuiltInLanes, DEFAULT_LANE_GROUPS, DEFAULT_LANE_STOPS, DEFAULT_REPORT_ROWS, DEFAULT_ROUTE_CONFIG } from './demo-data';
import { GeoLookupService } from './geo-lookup.service';
import { buildMapPath, buildMapPathSegments, interpolateGeoCoordinate, projectCoordinate, resolveGeoCoordinate } from './map-geometry.service';
import { checkLegPlausibility } from './route-estimate.util';
import {
  BuilderCheckpoint,
  BuilderSegment,
  BuilderMode,
  cloneLaneStops,
  CustomGroup,
  LaneDraft,
  LaneGroupEntry,
  LaneGroupId,
  LaneMapPoint,
  LaneStop,
  LaneStopDraft,
  LaneVariant,
  LaneVariantId,
  LogisticsLocation,
  MapRouteSegment,
  MetricCard,
  PlanItem,
  ReportDraft,
  ReportRow,
  RouteConfig,
  RouteRiskProfile,
} from './models';
import { RiskEngineService } from './risk-engine.service';
import { ToastService } from './toast.service';
import { buildPlanItemsFromDraft, computeComplianceStopSequences, formatDateLabel, inferRiskTone, inferVarianceTone, todayIso } from './lane-format.util';

const ROUTE_CONFIG_STORAGE_KEY = 'aviso-route-config';
const LANE_STORAGE_KEY = 'aviso-lane-stops';
const REPORT_STORAGE_KEY = 'aviso-report-rows';
const CUSTOM_LANE_STORAGE_KEY = 'aviso-custom-lanes';
const CUSTOM_GROUPS_STORAGE_KEY = 'aviso-custom-groups';
const ACTIVE_LANE_STORAGE_KEY = 'aviso-active-lane';
const LANE_PROPERTY_OVERRIDES_KEY = 'aviso-lane-property-overrides';
const CUSTOM_BUILTIN_STOPS_KEY = 'aviso-custom-builtin-stops';

interface LanePropertyOverride {
  label?: string;
  priority?: string;
  laneStatus?: string;
  summary?: string;
}

export interface CreateLaneInput {
  draft: LaneDraft;
  originLoc: LogisticsLocation | null;
  destLoc: LogisticsLocation | null;
  originQuery: string;
  destQuery: string;
  checkpoints: BuilderCheckpoint[];
  segments: BuilderSegment[];
  // Resolves a segment's carrierCompanyId to a display name — the store
  // itself never fetches the companies catalog (that's the compliance
  // backend's job, handled in lane-builder.component.ts), so the caller
  // resolves names once and hands over the lookup rather than an id the
  // store couldn't do anything with.
  carrierNameById: ReadonlyMap<number, string>;
  builderMode: BuilderMode | null;
  builderTargetGroupId: string | null;
  // Origin/destination company assignments and the backend lane id (if
  // "Evaluate Compliance" has been run) — used only to stamp
  // complianceLaneId/complianceStopSequence onto the created LaneVariant
  // and its stops (see createLane() below), not for anything route-shape
  // related. Checkpoints already carry their own companyId.
  originCompanyId: number | null;
  destCompanyId: number | null;
  complianceLaneId: number | null;
}

/**
 * Shared domain store for the lane/report workspace: the data every workspace
 * page (Lane Builder, Lane Editor, All Lanes, Analysis, Lane Overview) reads
 * and mutates. Replaces the state that used to live directly on the single
 * LaneBuilderComponent. Persists to localStorage — see the project README
 * for why this is a prototype rather than a backend-integrated app.
 */
@Injectable({ providedIn: 'root' })
export class LaneWorkspaceStore {
  private readonly geo = inject(GeoLookupService);
  private readonly riskEngine = inject(RiskEngineService);
  private readonly toast = inject(ToastService);

  readonly routeConfig = signal<RouteConfig>({ ...DEFAULT_ROUTE_CONFIG });
  readonly laneStops = signal<LaneStop[]>(cloneLaneStops(DEFAULT_LANE_STOPS));
  readonly customLanes = signal<LaneVariant[]>([]);
  readonly customGroups = signal<CustomGroup[]>([]);
  readonly reportRows = signal<ReportRow[]>(DEFAULT_REPORT_ROWS.map((r) => ({ ...r })));
  readonly lanePropertyOverrides = signal<Record<LaneVariantId, LanePropertyOverride>>({});
  readonly customBuiltinStops = signal<Record<LaneVariantId, LaneStop[]>>({});

  readonly activeLaneId = signal<LaneVariantId>('main');
  readonly activeStopId = signal<number | null>(null);
  readonly searchQuery = signal('');
  readonly laneManagementExpanded = signal(true);
  readonly expandedPlanIds = signal<number[]>([1, 2, 3, 4]);

  constructor() {
    this.loadStoredState();
  }

  // ── Derived lane catalog ────────────────────────────────────────────────

  readonly laneEndpoints = computed(() => ({
    start: this.routeConfig().originLocation.trim() || 'Origin pending',
    destination: this.routeConfig().destinationLocation.trim() || 'Destination pending',
  }));

  readonly laneVariants = computed<LaneVariant[]>(() => {
    const { start, destination } = this.laneEndpoints();
    const originCode = this.geo.buildLocationCode(start, 'ORG');
    const destinationCode = this.geo.buildLocationCode(destination, 'DST');
    const mainStops = this.applyRouteEndpoints(cloneLaneStops(this.laneStops()), start, destination);
    const builtIns = buildBuiltInLanes(mainStops, originCode, destinationCode);

    const propOverrides = this.lanePropertyOverrides();
    const stopOverrides = this.customBuiltinStops();
    const resolvedBuiltIns = builtIns.map((lane) => {
      const po = propOverrides[lane.id];
      const so = stopOverrides[lane.id];
      return {
        ...lane,
        ...(po?.label ? { label: po.label } : {}),
        ...(po?.priority !== undefined ? { priority: po.priority } : {}),
        ...(po?.laneStatus !== undefined ? { laneStatus: po.laneStatus } : {}),
        ...(po?.summary ? { summary: po.summary } : {}),
        stops: so ? cloneLaneStops(so) : lane.stops,
      };
    });

    return [...resolvedBuiltIns, ...this.customLanes().map((lane) => ({ ...lane, stops: cloneLaneStops(lane.stops), isCustom: true }))];
  });

  readonly activeLane = computed<LaneVariant>(
    () => this.laneVariants().find((lane) => lane.id === this.activeLaneId()) ?? this.laneVariants()[0],
  );
  readonly activeLaneStops = computed(() => this.activeLane()?.stops ?? []);
  readonly currentLaneDuration = computed(() => this.activeLane()?.duration ?? '~36 Hours');
  readonly customLaneCount = computed(() => this.customLanes().length);

  readonly filteredLaneStops = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    if (!query) return this.activeLaneStops();
    return this.activeLaneStops().filter((stop) =>
      [stop.code, stop.name, stop.location, stop.type, stop.complianceStatus, stop.facility].join(' ').toLowerCase().includes(query),
    );
  });

  // ── Risk engine ─────────────────────────────────────────────────────────

  readonly laneRiskProfiles = computed<Map<LaneVariantId, RouteRiskProfile>>(() => {
    const lanes = this.laneVariants();
    const groupSizes = new Map<LaneGroupId, number>();
    lanes.forEach((l) => { if (l.groupId) groupSizes.set(l.groupId, (groupSizes.get(l.groupId) ?? 0) + 1); });
    const map = new Map<LaneVariantId, RouteRiskProfile>();
    lanes.forEach((l) => {
      const backupCount = l.groupId ? Math.max(0, (groupSizes.get(l.groupId) ?? 1) - 1) : 0;
      map.set(l.id, this.riskEngine.computeRiskProfile(l, backupCount));
    });
    return map;
  });

  getLaneRiskScoreNum(lane: LaneVariant): number {
    return this.laneRiskProfiles().get(lane.id)?.riskScore ?? 5;
  }

  // ── Lane groups / directory ─────────────────────────────────────────────

  readonly laneGroupsWithRoutes = computed<LaneGroupEntry[]>(() => {
    const variants = this.laneVariants();
    const variantMap = new Map(variants.map((v) => [v.id, v]));
    const customLanes = this.customLanes();

    return DEFAULT_LANE_GROUPS.map((group): LaneGroupEntry => {
      const primary = variantMap.get(group.primaryRouteId) ?? variants[0];
      const builtInAlts = group.alternativeRouteIds.map((id) => variantMap.get(id)).filter((v): v is LaneVariant => v !== undefined);
      const customAlts = customLanes.filter((l) => l.groupId === group.id);
      const alternatives = [...builtInAlts, ...customAlts];
      const groupStatus = primary.tone === 'positive' ? 'healthy' as const : primary.tone === 'negative' ? 'disrupted' as const : 'warning' as const;
      const recommended = groupStatus !== 'healthy' ? (alternatives.find((a) => a.tone === 'positive') ?? alternatives[0] ?? null) : null;
      const issueText = groupStatus !== 'healthy'
        ? (primary.stops.find((s) => s.riskTone !== 'positive')?.alertNote ?? (groupStatus === 'disrupted' ? 'Primary route has a critical disruption.' : 'Primary route is experiencing delays.'))
        : null;
      return { group, primary, alternatives, groupStatus, recommended, issueText };
    });
  });

  readonly customLaneAsGroups = computed<LaneGroupEntry[]>(() => {
    const entries: LaneGroupEntry[] = [];
    const customLanes = this.customLanes();

    this.customGroups().forEach((cg) => {
      const groupLanes = customLanes.filter((l) => l.groupId === cg.id);
      if (!groupLanes.length) return;
      const [primary, ...alternatives] = groupLanes;
      const groupStatus = primary.tone === 'positive' ? 'healthy' as const : primary.tone === 'negative' ? 'disrupted' as const : 'warning' as const;
      entries.push({
        group: { id: cg.id, label: cg.label, description: `${cg.origin} → ${cg.destination}`, primaryRouteId: primary.id, alternativeRouteIds: alternatives.map((a) => a.id), origin: cg.origin, destination: cg.destination, tags: ['Custom'] },
        primary, alternatives, groupStatus,
        recommended: groupStatus !== 'healthy' ? (alternatives.find((a) => a.tone === 'positive') ?? null) : null,
        issueText: groupStatus !== 'healthy' ? 'Custom lane requires attention.' : null,
      });
    });

    customLanes.filter((l) => !l.groupId).forEach((lane) => {
      const groupStatus = lane.tone === 'positive' ? 'healthy' as const : lane.tone === 'negative' ? 'disrupted' as const : 'warning' as const;
      entries.push({
        group: { id: `custom-group-${lane.id}`, label: lane.label, description: lane.summary, primaryRouteId: lane.id, alternativeRouteIds: [], origin: lane.stops[0]?.location ?? 'Origin', destination: lane.stops[lane.stops.length - 1]?.location ?? 'Destination', tags: ['Custom'] },
        primary: lane, alternatives: [], groupStatus, recommended: null,
        issueText: groupStatus !== 'healthy' ? 'Custom lane requires attention.' : null,
      });
    });

    return entries;
  });

  readonly allSelectableGroups = computed<{ id: string; label: string; origin: string; destination: string; routeCount: number }[]>(() => {
    const customLanes = this.customLanes();
    const builtIn = DEFAULT_LANE_GROUPS.map((g) => ({
      id: g.id, label: g.label, origin: g.origin, destination: g.destination,
      routeCount: 1 + g.alternativeRouteIds.length + customLanes.filter((l) => l.groupId === g.id).length,
    }));
    const customGroupItems = this.customGroups().map((cg) => ({
      id: cg.id, label: cg.label, origin: cg.origin, destination: cg.destination,
      routeCount: customLanes.filter((l) => l.groupId === cg.id).length,
    }));
    const standalone = customLanes.filter((l) => !l.groupId).map((l) => ({
      id: `custom-group-${l.id}`, label: l.label, origin: l.stops[0]?.location ?? 'Origin', destination: l.stops[l.stops.length - 1]?.location ?? 'Destination', routeCount: 1,
    }));
    return [...builtIn, ...customGroupItems, ...standalone];
  });

  readonly effectiveGroupId = computed<LaneGroupId>(() => {
    const laneId = this.activeLaneId();
    const builtInGroup = DEFAULT_LANE_GROUPS.find((g) => g.primaryRouteId === laneId || g.alternativeRouteIds.includes(laneId));
    if (builtInGroup) return builtInGroup.id;
    const customLane = this.customLanes().find((l) => l.id === laneId);
    if (customLane?.groupId) return customLane.groupId;
    if (customLane) return `custom-group-${customLane.id}`;
    return DEFAULT_LANE_GROUPS[0]?.id ?? '';
  });

  readonly activeGroup = computed<LaneGroupEntry | null>(() => {
    const groupId = this.effectiveGroupId();
    const allGroups = [...this.laneGroupsWithRoutes(), ...this.customLaneAsGroups()];
    return allGroups.find((entry) => entry.group.id === groupId) ?? null;
  });

  readonly laneDirectoryMetrics = computed<MetricCard[]>(() => {
    const lanes = this.laneVariants();
    const activeWarnings = lanes.filter((lane) => lane.tone === 'warning' || lane.tone === 'negative').length;
    return [
      { label: 'Total Lanes', value: `${lanes.length}`, detail: 'Primary, contingency, and custom lanes', tone: 'positive' },
      { label: 'Custom Lanes', value: `${this.customLaneCount()}`, detail: 'Created from lane overview', tone: this.customLaneCount() ? 'positive' : 'neutral' },
      { label: 'Attention Needed', value: `${activeWarnings}`, detail: 'Lanes with active warning or recovery states', tone: activeWarnings ? 'warning' : 'positive' },
    ];
  });

  getOnTimeForRoute(routeId: LaneVariantId): string {
    const onTimeMap: Record<string, string> = {
      main: '94%', 'lane-2': '97%', 'lane-3': '96%', 'lane-4': '91%', 'lane-5': '95%', 'lane-6': '88%',
      'lane-7': '93%', 'lane-8': '96%', 'lane-9': '98%', 'lane-10': '97%', 'lane-11': '89%', 'lane-12': '91%',
      'lane-13': '97%', 'lane-14': '95%', 'lane-15': '87%', 'lane-16': '92%', 'lane-17': '94%',
    };
    return onTimeMap[routeId] ?? '92%';
  }

  // ── Selection / navigation state (router navigation itself is left to the caller) ──

  readonly highlightedOverviewStopId = computed(() => {
    const selected = this.activeStopId();
    if (selected !== null && this.activeLaneStops().some((stop) => stop.id === selected)) return selected;
    const warningStop = this.activeLaneStops().find((stop) => stop.riskTone !== 'positive');
    return warningStop?.id ?? this.activeLaneStops()[0]?.id ?? null;
  });

  readonly selectedStop = computed(() => this.activeLaneStops().find((stop) => stop.id === this.highlightedOverviewStopId()) ?? null);
  readonly selectedStopPlanItems = computed(() => this.selectedStop()?.planItems ?? []);

  readonly currentLaneRiskLabel = computed(() => {
    const highlighted = this.activeLaneStops().find((stop) => stop.id === this.highlightedOverviewStopId());
    return highlighted?.riskTag ?? 'Risk Low';
  });

  readonly routeMapPoints = computed<LaneMapPoint[]>(() => {
    const stops = this.activeLaneStops();
    const highlightedId = this.highlightedOverviewStopId();
    return stops.map((stop, index) => {
      const coordinates = this.resolveMapCoordinates(stop, index, stops.length);
      return {
        stopId: stop.id, code: stop.code, label: stop.code ? `${stop.code} · ${stop.name}` : stop.name, location: stop.location,
        x: coordinates.x, y: coordinates.y, tone: stop.riskTone,
        kind: index === 0 ? 'start' as const : index === stops.length - 1 ? 'destination' as const : 'waypoint' as const,
        isActive: stop.id === highlightedId,
      };
    });
  });
  readonly routeMapPath = computed(() => buildMapPath(this.routeMapPoints()));

  // Блок 1: one entry per drawn leg (stops.length - 1), carrying transport
  // mode/carrier/lead time so the map can style and explain each leg
  // individually instead of one uniform-colored line for the whole route,
  // plus an implausible-leg flag (see checkLegPlausibility) computed from
  // the same coordinates resolveMapCoordinates already resolves.
  readonly routeMapSegments = computed<MapRouteSegment[]>(() => {
    const stops = this.activeLaneStops();
    const points = this.routeMapPoints();
    return buildMapPathSegments(points).map((segment) => {
      const fromStop = stops[segment.fromIndex];
      const toStop = stops[segment.toIndex];
      const mode = fromStop?.type ?? '';
      const leadTime = fromStop?.leadTime ?? '';
      const plausibility = checkLegPlausibility(
        fromStop ? resolveGeoCoordinate(fromStop) : null,
        toStop ? resolveGeoCoordinate(toStop) : null,
        mode,
        leadTime,
      );
      return {
        d: segment.d, fromIndex: segment.fromIndex, toIndex: segment.toIndex,
        mode, carrier: fromStop?.facility ?? '', leadTime,
        implausible: plausibility.implausible, implausibleReason: plausibility.reason,
      };
    });
  });

  // Блок 1: the ACTIVE lane's own first/last stop location — unlike
  // laneEndpoints() (which reads the lane-builder's draft routeConfig, used
  // to preview edits to the 'main' lane before it's saved), this always
  // matches whatever lane is actually on screen, so the Selected Checkpoint
  // panel can't show a different lane's endpoints than the one the map is
  // currently drawing.
  readonly activeLaneEndpoints = computed(() => {
    const stops = this.activeLaneStops();
    return {
      start: stops[0]?.location ?? 'Origin pending',
      destination: stops[stops.length - 1]?.location ?? 'Destination pending',
    };
  });

  setActiveLane(laneId: LaneVariantId): void {
    this.activeLaneId.set(laneId);
    this.activeStopId.set(null);
    this.persistState();
  }

  selectStop(stopId: number): void {
    this.activeStopId.set(stopId);
  }

  setSearchQuery(value: string): void {
    this.searchQuery.set(value);
  }

  toggleLaneManagement(): void {
    this.laneManagementExpanded.update((v) => !v);
  }

  updateRouteConfig(patch: Partial<RouteConfig>): void {
    this.routeConfig.update((rc) => ({ ...rc, ...patch }));
    this.persistState();
  }

  // ── Lane creation / editing ─────────────────────────────────────────────

  createLane(input: CreateLaneInput): LaneVariantId | null {
    const {
      draft, originLoc, destLoc, originQuery, destQuery, checkpoints, segments, carrierNameById, builderMode, builderTargetGroupId,
      originCompanyId, destCompanyId, complianceLaneId,
    } = input;
    const originCity = (originLoc?.city ?? originQuery).trim();
    const destCity = (destLoc?.city ?? destQuery).trim();
    const stopSequences = computeComplianceStopSequences(originCompanyId, checkpoints.map((cp) => cp.companyId), destCompanyId);
    const carrierName = (seg: BuilderSegment | undefined): string =>
      (seg?.carrierCompanyId !== null && seg?.carrierCompanyId !== undefined ? carrierNameById.get(seg.carrierCompanyId) : undefined) ?? 'TBD';

    if (!draft.label.trim()) { this.toast.show('Lane label is required.', 'warning'); return null; }
    if (!originCity) { this.toast.show('Origin location is required.', 'warning'); return null; }
    if (!destCity) { this.toast.show('Destination location is required.', 'warning'); return null; }

    const originLabel = originLoc ? `${originLoc.city}, ${originLoc.country}` : originCity;
    const destLabel = destLoc ? `${destLoc.city}, ${destLoc.country}` : destCity;
    const originCode = originLoc?.code ?? this.geo.buildLocationCode(originLabel, 'ORG');
    const destCode = destLoc?.code ?? this.geo.buildLocationCode(destLabel, 'DST');
    const laneId = `custom-${Date.now()}`;
    const viaTone = inferRiskTone(draft.riskTag);
    const baseSeed = this.nextStopSeed();
    const routeConfig = this.routeConfig();

    const stops: LaneStop[] = [];
    const seg0 = segments[0];
    stops.push({
      id: baseSeed + 1, code: originCode, name: routeConfig.originSite.trim() || originCity, location: originLabel,
      type: seg0?.transportMode ?? 'Ground/Reefer', temperature: routeConfig.temperature, complianceStatus: 'GDP Certified',
      riskTag: 'Risk Low', riskTone: 'positive', leadTime: seg0?.leadTime || 'TBD', laneLabel: 'Origin / Manufacturer',
      facility: carrierName(seg0), summary: `Origin facility at ${originLabel}.`,
      planItems: [{ label: 'Primary transport', detail: `Company: ${carrierName(seg0)}   Mode: ${seg0?.transportMode || 'Ground/Reefer'}`, status: 'Low', tone: 'positive' }],
      complianceStopSequence: stopSequences.origin,
    });

    checkpoints.forEach((cp, idx) => {
      const cpLoc = cp.location;
      const cpCity = (cpLoc?.city ?? cp.query).trim();
      const cpLabel = cpLoc ? `${cpLoc.city}, ${cpLoc.country}` : cpCity;
      const cpCode = cpLoc?.code ?? `CP${idx + 1}`;
      const cpSeg = segments[idx + 1];
      stops.push({
        id: baseSeed + idx + 2, code: cpCode, name: cpCity || `Checkpoint ${idx + 1}`, location: cpLabel || `Checkpoint ${idx + 1}`,
        type: cpSeg?.transportMode ?? 'Transit Hub', temperature: cp.temperature || routeConfig.temperature,
        complianceStatus: cp.certification || 'Pending Review', riskTag: draft.riskTag || 'Risk Low', riskTone: viaTone,
        leadTime: cpSeg?.leadTime || 'TBD', laneLabel: 'Checkpoint', facility: carrierName(cpSeg),
        summary: `Checkpoint at ${cpLabel || `position ${idx + 1}`}.`,
        planItems: [{ label: 'Transit handling', detail: `Company: ${carrierName(cpSeg)}   Mode: ${cpSeg?.transportMode || 'Transit Hub'}`, status: viaTone === 'positive' ? 'Low' : 'Moderate', tone: viaTone }],
        complianceStopSequence: stopSequences.checkpoints[idx] ?? null,
      });
    });

    const lastSeg = segments[segments.length - 1];
    stops.push({
      id: baseSeed + checkpoints.length + 2, code: destCode, name: routeConfig.destinationSite.trim() || destCity, location: destLabel,
      type: 'Final Mile Van', temperature: routeConfig.temperature, complianceStatus: 'Pending Review', riskTag: 'Risk Low', riskTone: 'positive',
      leadTime: lastSeg?.leadTime || 'Ready', laneLabel: 'Customer / Destination', facility: carrierName(lastSeg),
      summary: `Destination facility at ${destLabel}.`,
      planItems: [{ label: 'Final delivery', detail: `Company: ${carrierName(lastSeg)}   Mode: ${lastSeg?.transportMode || 'Final Mile Van'}`, status: 'Ready', tone: 'positive' }],
      complianceStopSequence: stopSequences.destination,
    });

    let assignedGroupId: string | undefined;
    if (builderMode === 'add-to-group' && builderTargetGroupId) {
      assignedGroupId = builderTargetGroupId;
      if (builderTargetGroupId.startsWith('custom-group-')) {
        const originalLaneId = builderTargetGroupId.slice('custom-group-'.length);
        const groupAlreadyExists = this.customGroups().some((g) => g.id === builderTargetGroupId);
        if (!groupAlreadyExists) {
          const originalLane = this.customLanes().find((l) => l.id === originalLaneId);
          if (originalLane) {
            this.customGroups.update((groups) => [...groups, {
              id: builderTargetGroupId, label: originalLane.label,
              origin: originalLane.stops[0]?.location ?? 'Origin',
              destination: originalLane.stops[originalLane.stops.length - 1]?.location ?? 'Destination',
            }]);
            this.customLanes.update((lanes) => lanes.map((l) => (l.id === originalLaneId ? { ...l, groupId: builderTargetGroupId } : l)));
          }
        }
      }
    } else if (builderMode === 'new-group') {
      const newGroupId = `cg-${Date.now()}`;
      this.customGroups.update((groups) => [...groups, { id: newGroupId, label: draft.label.trim() || `${originCity} → ${destCity}`, origin: originLabel, destination: destLabel }]);
      assignedGroupId = newGroupId;
    }

    const customLane: LaneVariant = {
      id: laneId, label: draft.label.trim(), title: [originCode, ...checkpoints.map((cp, i) => cp.location?.code ?? `CP${i + 1}`), destCode].join(' → '),
      score: draft.score.trim() || '92%',
      duration: draft.duration.trim() || 'TBD', tone: viaTone, summary: draft.summary.trim() || `Custom lane from ${originLabel} to ${destLabel}.`,
      isCustom: true, priority: draft.priority || 'Normal', laneStatus: draft.laneStatus || 'Active', groupId: assignedGroupId, stops,
      complianceLaneId: complianceLaneId ?? undefined,
    };

    this.customLanes.update((lanes) => [...lanes, customLane]);
    this.setActiveLane(customLane.id);
    this.toast.show(`Created ${customLane.label}.`, 'success');
    return customLane.id;
  }

  deleteCustomLane(laneId: LaneVariantId): void {
    this.customLanes.update((lanes) => lanes.filter((lane) => lane.id !== laneId));
    if (this.activeLaneId() === laneId) this.activeLaneId.set('main');
    this.persistState();
    this.toast.show('Lane removed.', 'warning');
  }

  saveEditorProps(props: { label: string; priority: string; laneStatus: string; summary: string }): void {
    const laneId = this.activeLaneId();
    const isCustom = this.customLanes().some((l) => l.id === laneId);
    if (isCustom) {
      this.customLanes.update((lanes) => lanes.map((l) => (l.id !== laneId ? l : {
        ...l, label: props.label.trim() || l.label, priority: props.priority, laneStatus: props.laneStatus, summary: props.summary.trim() || l.summary,
      })));
    } else {
      this.lanePropertyOverrides.update((overrides) => ({
        ...overrides,
        [laneId]: { ...(overrides[laneId] ?? {}), label: props.label.trim() || undefined, priority: props.priority, laneStatus: props.laneStatus, summary: props.summary.trim() || undefined },
      }));
    }
    this.persistState();
    this.toast.show('Lane properties saved.', 'success');
  }

  isLaneCustom(laneId: LaneVariantId): boolean {
    return this.customLanes().some((l) => l.id === laneId);
  }

  // ── Stops ────────────────────────────────────────────────────────────────

  saveStop(draft: LaneStopDraft, editingId: number | null): boolean {
    if (!draft.code.trim() || !draft.name.trim() || !draft.location.trim()) {
      this.toast.show('Code, name, and location are required for a stop.', 'warning');
      return false;
    }

    const nextStop: LaneStop = {
      id: editingId ?? this.nextLaneStopId(),
      code: draft.code.trim().toUpperCase(),
      name: draft.name.trim(),
      location: draft.location.trim(),
      type: draft.type.trim() || 'Checkpoint',
      temperature: draft.temperature.trim() || this.routeConfig().temperature,
      complianceStatus: draft.complianceStatus.trim() || 'Pending Review',
      riskTag: draft.riskTag.trim() || 'Risk Moderate',
      riskTone: inferRiskTone(draft.riskTag),
      leadTime: draft.leadTime.trim() || 'TBD',
      laneLabel: draft.laneLabel.trim() || 'Lane Stop',
      facility: draft.facility.trim() || 'Operations',
      summary: draft.summary.trim() || 'Manual lane update created from the planner.',
      planItems: buildPlanItemsFromDraft(draft),
    };

    const activeId = this.activeLaneId();
    const isCustom = this.customLanes().some((l) => l.id === activeId);
    if (isCustom) {
      this.customLanes.update((lanes) => lanes.map((lane) => {
        if (lane.id !== activeId) return lane;
        const stops = editingId === null ? [...lane.stops, nextStop] : lane.stops.map((s) => (s.id === editingId ? nextStop : s));
        return { ...lane, stops };
      }));
    } else if (activeId === 'main') {
      this.laneStops.update((stops) => (editingId === null ? [...stops, nextStop] : stops.map((stop) => (stop.id === editingId ? nextStop : stop))));
    } else {
      this.customBuiltinStops.update((cs) => {
        const existing = cs[activeId] ?? this.activeLane().stops;
        const updated = editingId === null ? [...existing, nextStop] : existing.map((s) => (s.id === editingId ? nextStop : s));
        return { ...cs, [activeId]: updated };
      });
    }

    if (editingId !== null && !this.expandedPlanIds().includes(editingId)) {
      this.expandedPlanIds.update((ids) => [...ids, editingId]);
    }

    this.persistState();
    this.toast.show(editingId === null ? 'Stop added.' : 'Stop updated.', 'success');
    return true;
  }

  deleteStop(id: number): void {
    const activeId = this.activeLaneId();
    const isCustom = this.customLanes().some((l) => l.id === activeId);
    if (isCustom) {
      this.customLanes.update((lanes) => lanes.map((lane) => (lane.id !== activeId ? lane : { ...lane, stops: lane.stops.filter((s) => s.id !== id) })));
    } else if (activeId === 'main') {
      this.laneStops.update((stops) => stops.filter((stop) => stop.id !== id));
    } else {
      this.customBuiltinStops.update((cs) => {
        const existing = cs[activeId] ?? this.activeLane().stops;
        return { ...cs, [activeId]: existing.filter((s) => s.id !== id) };
      });
    }
    this.expandedPlanIds.update((ids) => ids.filter((entry) => entry !== id));
    this.persistState();
    this.toast.show('Stop deleted.', 'warning');
  }

  togglePlan(id: number): void {
    this.expandedPlanIds.update((ids) => (ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id]));
  }

  isPlanExpanded(id: number): boolean {
    return this.expandedPlanIds().includes(id);
  }

  // ── Reports ─────────────────────────────────────────────────────────────

  saveReport(draft: ReportDraft, editingId: number | null): boolean {
    if (!draft.name.trim() || !draft.owner.trim()) {
      this.toast.show('Risk scenario name and owner are required.', 'warning');
      return false;
    }

    const nextReport: ReportRow = {
      id: editingId ?? this.nextReportId(),
      name: draft.name.trim(),
      owner: draft.owner.trim(),
      status: draft.status.trim() || 'Draft',
      variance: draft.variance.trim() || 'Low',
      varianceTone: inferVarianceTone(draft.variance),
      updatedOn: draft.updatedOn || todayIso(),
      updatedLabel: formatDateLabel(draft.updatedOn || todayIso()),
    };

    this.reportRows.update((rows) => (editingId === null ? [...rows, nextReport] : rows.map((row) => (row.id === editingId ? nextReport : row))));
    this.persistState();
    this.toast.show(editingId === null ? 'Risk scenario added.' : 'Risk scenario updated.', 'success');
    return true;
  }

  deleteReport(id: number): void {
    this.reportRows.update((rows) => rows.filter((row) => row.id !== id));
    this.persistState();
    this.toast.show('Risk scenario deleted.', 'warning');
  }

  // ── Group navigation helpers ────────────────────────────────────────────

  primaryLaneIdForGroup(groupId: LaneGroupId): LaneVariantId | null {
    const allGroups = [...this.laneGroupsWithRoutes(), ...this.customLaneAsGroups()];
    return allGroups.find((e) => e.group.id === groupId)?.primary.id ?? null;
  }

  // ── Internal helpers ────────────────────────────────────────────────────

  private applyRouteEndpoints(stops: LaneStop[], origin: string, destination: string): LaneStop[] {
    const routeConfig = this.routeConfig();
    return stops.map((stop, index, allStops) => {
      if (index === 0) {
        return { ...stop, location: origin, name: routeConfig.originSite.trim() || stop.name, temperature: routeConfig.temperature, summary: `Origin staging is configured for ${origin}.` };
      }
      if (index === allStops.length - 1) {
        return { ...stop, location: destination, name: routeConfig.destinationSite.trim() || stop.name, temperature: routeConfig.temperature, summary: `Destination handling is aligned to ${destination}.` };
      }
      return { ...stop, temperature: stop.temperature || routeConfig.temperature };
    });
  }

  private resolveMapCoordinates(stop: LaneStop, index: number, totalStops: number): { x: number; y: number } {
    const coordinate = resolveGeoCoordinate(stop) ?? this.interpolateForActiveLane(index, totalStops);
    return projectCoordinate(coordinate);
  }

  private interpolateForActiveLane(index: number, totalStops: number) {
    const fallbackStart = { latitude: 50.8503, longitude: 4.3517 };
    if (totalStops <= 1) return fallbackStart;
    const stops = this.activeLaneStops();
    const start = resolveGeoCoordinate(stops[0] ?? DEFAULT_LANE_STOPS[0]) ?? fallbackStart;
    const dest = resolveGeoCoordinate(stops[totalStops - 1] ?? DEFAULT_LANE_STOPS[DEFAULT_LANE_STOPS.length - 1]) ?? { latitude: 33.9416, longitude: -118.4085 };
    return interpolateGeoCoordinate(index, totalStops, start, dest);
  }

  private nextLaneStopId(): number {
    const customBuiltinMax = Object.values(this.customBuiltinStops()).flatMap((stops) => stops.map((s) => s.id)).reduce((max, id) => Math.max(max, id), 0);
    return Math.max(this.laneStops().reduce((max, stop) => Math.max(max, stop.id), 0), customBuiltinMax) + 1;
  }

  private nextReportId(): number {
    return this.reportRows().reduce((max, row) => Math.max(max, row.id), 0) + 1;
  }

  private nextStopSeed(): number {
    const customStopIds = this.customLanes().flatMap((lane) => lane.stops.map((stop) => stop.id));
    return [...this.laneStops().map((stop) => stop.id), ...customStopIds].reduce((max, id) => Math.max(max, id), 0);
  }

  // ── Persistence ─────────────────────────────────────────────────────────

  private getStorage(): Storage | null {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  }

  private parseStoredValue<T>(rawValue: string | null): T | null {
    if (!rawValue) return null;
    try { return JSON.parse(rawValue) as T; } catch { return null; }
  }

  private hydrateStoredLaneStops(storedStops: LaneStop[]): LaneStop[] {
    const seededStops = new Map(DEFAULT_LANE_STOPS.map((stop) => [stop.id, cloneLaneStops([stop])[0]]));
    const seededIds = new Set(seededStops.keys());

    const mergedSeededStops = DEFAULT_LANE_STOPS.map((defaultStop) => {
      const storedStop = storedStops.find((stop) => stop.id === defaultStop.id);
      return storedStop
        ? {
            ...storedStop,
            ...seededStops.get(defaultStop.id),
            location: storedStop.location,
            name: storedStop.name,
            summary: storedStop.summary,
            temperature: defaultStop.id === 1 || defaultStop.id === 4 ? storedStop.temperature : seededStops.get(defaultStop.id)?.temperature ?? storedStop.temperature,
          }
        : cloneLaneStops([defaultStop])[0];
    });

    const customStoredStops = storedStops.filter((stop) => !seededIds.has(stop.id)).map((stop) => ({ ...stop, planItems: stop.planItems.map((item: PlanItem) => ({ ...item })) }));
    return [...mergedSeededStops, ...customStoredStops];
  }

  private loadStoredState(): void {
    const storage = this.getStorage();
    if (!storage) return;

    const storedRouteConfig = this.parseStoredValue<RouteConfig>(storage.getItem(ROUTE_CONFIG_STORAGE_KEY));
    if (storedRouteConfig) this.routeConfig.set({ ...DEFAULT_ROUTE_CONFIG, ...storedRouteConfig });

    const storedStops = this.parseStoredValue<LaneStop[]>(storage.getItem(LANE_STORAGE_KEY));
    if (storedStops?.length) this.laneStops.set(this.hydrateStoredLaneStops(storedStops));

    const storedCustomLanes = this.parseStoredValue<LaneVariant[]>(storage.getItem(CUSTOM_LANE_STORAGE_KEY));
    if (storedCustomLanes?.length) this.customLanes.set(storedCustomLanes.map((lane) => ({ ...lane, isCustom: true, stops: cloneLaneStops(lane.stops) })));

    const storedCustomGroups = this.parseStoredValue<CustomGroup[]>(storage.getItem(CUSTOM_GROUPS_STORAGE_KEY));
    if (storedCustomGroups?.length) this.customGroups.set(storedCustomGroups);

    const storedReports = this.parseStoredValue<ReportRow[]>(storage.getItem(REPORT_STORAGE_KEY));
    if (storedReports?.length) this.reportRows.set(storedReports);

    const storedActiveLane = this.parseStoredValue<LaneVariantId>(storage.getItem(ACTIVE_LANE_STORAGE_KEY));
    if (storedActiveLane) this.activeLaneId.set(storedActiveLane);

    const storedPropOverrides = this.parseStoredValue<Record<LaneVariantId, LanePropertyOverride>>(storage.getItem(LANE_PROPERTY_OVERRIDES_KEY));
    if (storedPropOverrides) this.lanePropertyOverrides.set(storedPropOverrides);

    const storedCustomBuiltinStops = this.parseStoredValue<Record<LaneVariantId, LaneStop[]>>(storage.getItem(CUSTOM_BUILTIN_STOPS_KEY));
    if (storedCustomBuiltinStops) this.customBuiltinStops.set(storedCustomBuiltinStops);
  }

  private persistState(): void {
    const storage = this.getStorage();
    if (!storage) return;
    storage.setItem(ROUTE_CONFIG_STORAGE_KEY, JSON.stringify(this.routeConfig()));
    storage.setItem(LANE_STORAGE_KEY, JSON.stringify(this.laneStops()));
    storage.setItem(CUSTOM_LANE_STORAGE_KEY, JSON.stringify(this.customLanes()));
    storage.setItem(CUSTOM_GROUPS_STORAGE_KEY, JSON.stringify(this.customGroups()));
    storage.setItem(REPORT_STORAGE_KEY, JSON.stringify(this.reportRows()));
    storage.setItem(ACTIVE_LANE_STORAGE_KEY, JSON.stringify(this.activeLaneId()));
    storage.setItem(LANE_PROPERTY_OVERRIDES_KEY, JSON.stringify(this.lanePropertyOverrides()));
    storage.setItem(CUSTOM_BUILTIN_STOPS_KEY, JSON.stringify(this.customBuiltinStops()));
  }
}
