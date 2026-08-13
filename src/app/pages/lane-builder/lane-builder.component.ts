import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { GeoLookupService } from '../../core/geo-lookup.service';
import { createLaneDraft, formatDateTimeDisplay, parseDurationHrs } from '../../core/lane-format.util';
import { projectCoordinate } from '../../core/map-geometry.service';
import { CreateLaneInput, LaneWorkspaceStore } from '../../core/lane-workspace.store';
import { BuilderCheckpoint, BuilderMode, BuilderSegment, LaneMapPoint, LogisticsLocation, MapHub } from '../../core/models';
import {
  COMPLIANCE_STATUS_ICON,
  COMPLIANCE_STATUS_LABEL,
  ComplianceAssessment,
} from '../../core/compliance-risk.service';
import { SupplyChainMapComponent } from '../../shared/supply-chain-map/supply-chain-map.component';
import { TransportIconComponent } from '../../shared/transport-icon/transport-icon.component';

type AutocompleteTarget = 'origin' | 'dest' | `cp-${number}`;

@Component({
  selector: 'app-lane-builder-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SupplyChainMapComponent, TransportIconComponent],
  templateUrl: './lane-builder.component.html',
  styleUrls: ['./lane-builder.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaneBuilderPageComponent {
  private readonly router = inject(Router);
  private readonly geo = inject(GeoLookupService);
  protected readonly store = inject(LaneWorkspaceStore);

  readonly temperatureOptions = ['2C - 8C (Cold Chain)', '15C - 25C (Ambient)', '-20C Frozen'] as const;
  readonly serviceLevelOptions = ['Under 72 Hours', 'Under 48 Hours', 'Under 24 Hours'] as const;

  // Compliance status is computed server-side (compliance/engine.go) from
  // certificate records — never picked by hand. Null until the lane has
  // been sent for evaluation.
  readonly complianceAssessment = signal<ComplianceAssessment | null>(null);
  readonly complianceStatusLabel = COMPLIANCE_STATUS_LABEL;
  readonly complianceStatusIcon = COMPLIANCE_STATUS_ICON;

  readonly transportTypeCards: ReadonlyArray<{ id: string; label: string; icon: string; description: string }> = [
    { id: 'Ground/Reefer', label: 'Road / Truck', icon: 'truck', description: 'Cold-chain reefer transport' },
    { id: 'Air Hub', label: 'Air Freight', icon: 'airplane', description: 'IATA certified air cargo' },
    { id: 'Sea Freight', label: 'Sea Freight', icon: 'ship', description: 'Container / break-bulk shipping' },
    { id: 'Rail Transport', label: 'Rail Freight', icon: 'train', description: 'Cross-border rail corridor' },
    { id: 'Final Mile Van', label: 'Last Mile', icon: 'courier', description: 'Last-mile delivery van' },
    { id: 'Transit Hub', label: 'Multimodal', icon: 'warehouse', description: 'Multi-mode transfer hub' },
  ];

  readonly builderMode = signal<BuilderMode | null>(null);
  readonly builderTargetGroupId = signal<string | null>(null);
  readonly builderRouteType = signal<string>('Backup Route');
  readonly originQuery = signal('');
  readonly destQuery = signal('');
  readonly builderOriginLoc = signal<LogisticsLocation | null>(null);
  readonly builderDestLoc = signal<LogisticsLocation | null>(null);
  readonly builderCheckpoints = signal<BuilderCheckpoint[]>([]);
  readonly builderSegments = signal<BuilderSegment[]>([
    { id: 1, carrier: '', transportMode: 'Air Hub', leadTime: '', riskScore: 3, reliability: '', durationHrs: '' },
  ]);
  readonly autocompleteKey = signal<AutocompleteTarget | null>(null);
  readonly builderDepartureDate = signal('');
  readonly builderDepartureTime = signal('');

  laneDraft = createLaneDraft(this.store.routeConfig().temperature);

  private closeAutocompleteHandle: ReturnType<typeof setTimeout> | undefined;

  readonly departureMinDate = computed(() => new Date().toISOString().slice(0, 10));
  readonly builderMinTime = computed(() => {
    if (this.builderDepartureDate() !== this.departureMinDate()) return '00:00';
    const n = new Date();
    return `${n.getHours().toString().padStart(2, '0')}:${n.getMinutes().toString().padStart(2, '0')}`;
  });
  readonly builderDepartureDisplay = computed(() => {
    const d = this.builderDepartureDate();
    const t = this.builderDepartureTime();
    if (!d || !t) return '';
    return formatDateTimeDisplay(new Date(`${d}T${t}`));
  });
  readonly builderArrivalTimes = computed<string[]>(() => {
    const d = this.builderDepartureDate();
    const t = this.builderDepartureTime();
    if (!d || !t) return this.builderSegments().map(() => '');
    const [y, mo, day] = d.split('-').map(Number);
    const [h, m] = t.split(':').map(Number);
    let cur = new Date(y, mo - 1, day, h, m);
    return this.builderSegments().map((seg) => {
      const hrs = parseDurationHrs(seg.durationHrs);
      if (hrs === null || hrs <= 0) return '';
      cur = new Date(cur.getTime() + hrs * 3600000);
      return formatDateTimeDisplay(cur);
    });
  });

  readonly autocompleteSuggestions = computed<LogisticsLocation[]>(() => {
    const key = this.autocompleteKey();
    if (!key) return [];
    let query: string;
    if (key === 'origin') query = this.originQuery();
    else if (key === 'dest') query = this.destQuery();
    else query = this.builderCheckpoints()[parseInt(key.replace('cp-', ''), 10)]?.query ?? '';
    return this.geo.suggest(query);
  });

  readonly builderMapPoints = computed<LaneMapPoint[]>(() => {
    const points: LaneMapPoint[] = [];
    let id = 9000;
    const origin = this.builderOriginLoc();
    const dest = this.builderDestLoc();
    if (origin) points.push(this.toMapPoint(id++, origin, 'start', true));
    this.builderCheckpoints().forEach((cp) => { if (cp.location) points.push(this.toMapPoint(id++, cp.location, 'waypoint', false)); });
    if (dest) points.push(this.toMapPoint(id++, dest, 'destination', false));
    return points;
  });

  readonly allSelectableGroups = this.store.allSelectableGroups;

  getOriginLabel(): string {
    return (this.builderOriginLoc()?.city ?? this.originQuery()) || 'Origin';
  }
  getDestLabel(): string {
    return (this.builderDestLoc()?.city ?? this.destQuery()) || 'Destination';
  }
  getSegmentFromLabel(idx: number): string {
    if (idx === 0) return (this.builderOriginLoc()?.city ?? this.originQuery()) || 'Origin';
    const cp = this.builderCheckpoints()[idx - 1];
    return (cp?.location?.city ?? cp?.query) || `Checkpoint ${idx}`;
  }
  getSegmentToLabel(idx: number): string {
    const cps = this.builderCheckpoints();
    if (idx === cps.length) return (this.builderDestLoc()?.city ?? this.destQuery()) || 'Destination';
    const cp = cps[idx];
    return (cp?.location?.city ?? cp?.query) || `Checkpoint ${idx + 1}`;
  }
  getTargetGroupLabel(): string {
    const id = this.builderTargetGroupId();
    if (!id) return '';
    const g = this.allSelectableGroups().find((g) => g.id === id);
    return g ? `${g.origin} → ${g.destination}` : '';
  }

  selectBuilderMode(mode: BuilderMode): void {
    this.builderMode.set(mode);
    if (mode === 'add-to-group') {
      const firstGroup = this.allSelectableGroups()[0];
      if (firstGroup) this.prefillFromGroup(firstGroup.id);
    }
  }

  resetBuilderToModeSelect(): void {
    this.builderMode.set(null);
    this.builderTargetGroupId.set(null);
    this.builderRouteType.set('Backup Route');
  }

  setBuilderTargetGroup(groupId: string): void {
    this.prefillFromGroup(groupId);
  }

  selectBuilderRouteType(routeType: string): void {
    this.builderRouteType.set(routeType);
    this.laneDraft.label = routeType;
  }

  private prefillFromGroup(groupId: string): void {
    this.builderTargetGroupId.set(groupId);
    const group = this.allSelectableGroups().find((g) => g.id === groupId);
    if (!group) return;
    const originLoc = this.geo.suggest(group.origin, 1)[0];
    const destLoc = this.geo.suggest(group.destination, 1)[0];
    if (originLoc) { this.originQuery.set(originLoc.city); this.builderOriginLoc.set(originLoc); this.store.updateRouteConfig({ originLocation: `${originLoc.city}, ${originLoc.country}` }); }
    else this.originQuery.set(group.origin);
    if (destLoc) { this.destQuery.set(destLoc.city); this.builderDestLoc.set(destLoc); this.store.updateRouteConfig({ destinationLocation: `${destLoc.city}, ${destLoc.country}` }); }
    else this.destQuery.set(group.destination);
  }

  openAutocomplete(key: string): void {
    this.autocompleteKey.set(key as AutocompleteTarget);
  }
  closeAutocompleteDelayed(): void {
    clearTimeout(this.closeAutocompleteHandle);
    this.closeAutocompleteHandle = setTimeout(() => this.autocompleteKey.set(null), 200);
  }
  setOriginQuery(value: string): void {
    this.originQuery.set(value);
    this.builderOriginLoc.set(null);
    this.autocompleteKey.set(value.length >= 2 ? 'origin' : null);
  }
  setDestQuery(value: string): void {
    this.destQuery.set(value);
    this.builderDestLoc.set(null);
    this.autocompleteKey.set(value.length >= 2 ? 'dest' : null);
  }
  setCheckpointQuery(idx: number, value: string): void {
    this.builderCheckpoints.update((cps) => { const u = [...cps]; u[idx] = { ...u[idx], query: value, location: null }; return u; });
    this.autocompleteKey.set(value.length >= 2 ? `cp-${idx}` : null);
  }
  selectOriginLoc(loc: LogisticsLocation): void {
    clearTimeout(this.closeAutocompleteHandle);
    this.builderOriginLoc.set(loc);
    this.originQuery.set(loc.city);
    this.store.updateRouteConfig({ originLocation: `${loc.city}, ${loc.country}` });
    this.autocompleteKey.set(null);
  }
  selectDestLoc(loc: LogisticsLocation): void {
    clearTimeout(this.closeAutocompleteHandle);
    this.builderDestLoc.set(loc);
    this.destQuery.set(loc.city);
    this.store.updateRouteConfig({ destinationLocation: `${loc.city}, ${loc.country}` });
    this.autocompleteKey.set(null);
  }
  selectCheckpointLoc(idx: number, loc: LogisticsLocation): void {
    clearTimeout(this.closeAutocompleteHandle);
    this.builderCheckpoints.update((cps) => { const u = [...cps]; u[idx] = { ...u[idx], query: loc.city, location: loc }; return u; });
    this.autocompleteKey.set(null);
  }

  addBuilderCheckpoint(): void {
    this.builderCheckpoints.update((cps) => [...cps, { id: Date.now(), query: '', location: null, temperature: '2C - 8C (Cold Chain)', certification: '' }]);
    this.builderSegments.update((segs) => [...segs, { id: Date.now() + 1, carrier: '', transportMode: 'Air Hub', leadTime: '', riskScore: 3, reliability: '', durationHrs: '' }]);
  }
  removeBuilderCheckpoint(idx: number): void {
    this.builderCheckpoints.update((cps) => cps.filter((_, i) => i !== idx));
    this.builderSegments.update((segs) => segs.filter((_, i) => i !== idx));
  }
  updateSegmentMode(idx: number, modeId: string): void {
    this.builderSegments.update((segs) => { const u = [...segs]; u[idx] = { ...u[idx], transportMode: modeId }; return u; });
  }
  updateSegmentField(idx: number, field: 'carrier' | 'leadTime' | 'reliability' | 'durationHrs', value: string): void {
    this.builderSegments.update((segs) => { const u = [...segs]; u[idx] = { ...u[idx], [field]: value }; return u; });
  }
  updateCheckpointField(idx: number, field: 'temperature' | 'certification', value: string): void {
    this.builderCheckpoints.update((cps) => { const u = [...cps]; u[idx] = { ...u[idx], [field]: value }; return u; });
  }

  onHubClick(hub: MapHub): void {
    if (!this.builderOriginLoc()) this.selectOriginLoc(hub.loc);
    else if (!this.builderDestLoc()) this.selectDestLoc(hub.loc);
    else {
      this.builderCheckpoints.update((cps) => [...cps, { id: Date.now(), query: hub.loc.city, location: hub.loc, temperature: '2C - 8C (Cold Chain)', certification: '' }]);
      this.builderSegments.update((segs) => [...segs, { id: Date.now() + 1, carrier: '', transportMode: 'Air Hub', leadTime: '', riskScore: 3, reliability: '', durationHrs: '' }]);
    }
  }

  createLane(): void {
    const input: CreateLaneInput = {
      draft: this.laneDraft,
      originLoc: this.builderOriginLoc(),
      destLoc: this.builderDestLoc(),
      originQuery: this.originQuery(),
      destQuery: this.destQuery(),
      checkpoints: this.builderCheckpoints(),
      segments: this.builderSegments(),
      builderMode: this.builderMode(),
      builderTargetGroupId: this.builderTargetGroupId(),
    };
    const createdId = this.store.createLane(input);
    if (!createdId) return;

    this.laneDraft = createLaneDraft(this.store.routeConfig().temperature);
    this.builderCheckpoints.set([]);
    this.builderSegments.set([{ id: 1, carrier: '', transportMode: 'Air Hub', leadTime: '', riskScore: 3, reliability: '', durationHrs: '' }]);
    this.builderOriginLoc.set(null);
    this.builderDestLoc.set(null);
    this.originQuery.set('');
    this.destQuery.set('');
    this.autocompleteKey.set(null);
    this.store.updateRouteConfig({ originLocation: '', destinationLocation: '' });
    this.resetBuilderToModeSelect();
    void this.router.navigate(['lane-editor']);
  }

  trackByIndex(index: number): number {
    return index;
  }

  goToAllLanes(): void {
    void this.router.navigate(['all-lanes']);
  }

  private toMapPoint(id: number, loc: LogisticsLocation, kind: LaneMapPoint['kind'], isActive: boolean): LaneMapPoint {
    const { x, y } = projectCoordinate({ latitude: loc.lat, longitude: loc.lon });
    return { stopId: id, code: loc.code, label: loc.city, location: loc.country, x, y, tone: 'positive', kind, isActive };
  }
}
