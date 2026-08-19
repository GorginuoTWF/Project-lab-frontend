import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { GeoLookupService } from '../../core/geo-lookup.service';
import { computeComplianceStopSequences, createLaneDraft, parseDurationHrs } from '../../core/lane-format.util';
import { projectCoordinate } from '../../core/map-geometry.service';
import { CreateLaneInput, LaneWorkspaceStore } from '../../core/lane-workspace.store';
import { BuilderCheckpoint, BuilderMode, BuilderSegment, LaneMapPoint, LaneRiskAnalysis, LaneRiskAnalysisException, LogisticsLocation, MapHub } from '../../core/models';
import { estimateRouteFromLocations, formatEstimatedDistanceKm, formatEstimatedDurationHours, RouteEstimate } from '../../core/route-estimate.util';
import { CapabilityConflict, checkTemperatureCapabilityConflict, deriveCertificationRequirement, storageTypeForSite } from '../../core/site-attributes.util';
import { LaneRiskAnalysisStopInput, buildLaneRiskAnalysis, renderLaneRiskAnalysisMarkdown } from '../../core/lane-risk-analysis.service';
import {
  BackendCertificationType,
  BackendCompany,
  BackendProduct,
  COMPLIANCE_STATUS_ICON,
  COMPLIANCE_STATUS_LABEL,
  ComplianceAssessment,
  ComplianceCell,
  ComplianceLegCell,
  ComplianceRiskService,
  ComplianceStatus,
  RemediationCandidate,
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
  private readonly complianceRisk = inject(ComplianceRiskService);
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
    { id: 1, carrierCompanyId: null, transportMode: 'Air Hub', leadTime: '', riskScore: 3, durationHrs: '' },
  ]);
  readonly autocompleteKey = signal<AutocompleteTarget | null>(null);

  // ── Compliance inputs (Stage 3): the data the backend engine actually
  // needs — a product (determines required certifications), and for every
  // stop (origin, each checkpoint, destination) a real backend company
  // plus the date the shipment is expected there. None of this existed
  // before; `location`/`query` above are purely geographic (for the map)
  // and carry no compliance meaning.
  readonly complianceProducts = signal<BackendProduct[]>([]);
  readonly complianceCertTypes = signal<BackendCertificationType[]>([]);
  readonly complianceCompanies = signal<BackendCompany[]>([]);
  // Carriers move cargo between stops, not sit at one — a narrower slice
  // of the same catalog used for the "Compliance Company" pickers below
  // (feature/carrier-compliance, Stage 2).
  readonly complianceCarrierCompanies = computed(() => this.complianceCompanies().filter((c) => c.role === 'carrier'));

  // Блок 2 (round 2): ORIGIN/DESTINATION SITE / FACILITY used to be free
  // text, so SITE CAPABILITY had nowhere verifiable to come from — now a
  // catalog selection (the same complianceCompanies() the "Compliance
  // Company" pickers already use), with an explicit "Custom name
  // (unverified)" escape hatch instead of silently accepting arbitrary
  // text. CUSTOM_SITE_OPTION is a sentinel value for that <select> option,
  // never itself persisted as the site name.
  static readonly CUSTOM_SITE_OPTION = '__custom__';
  readonly originSiteCustomMode = signal(false);
  readonly destSiteCustomMode = signal(false);

  readonly originSiteSelectValue = computed(() => {
    if (this.originSiteCustomMode()) return LaneBuilderPageComponent.CUSTOM_SITE_OPTION;
    const site = this.store.routeConfig().originSite.trim();
    if (!site) return '';
    return this.complianceCompanies().some((c) => c.name === site) ? site : LaneBuilderPageComponent.CUSTOM_SITE_OPTION;
  });
  readonly destSiteSelectValue = computed(() => {
    if (this.destSiteCustomMode()) return LaneBuilderPageComponent.CUSTOM_SITE_OPTION;
    const site = this.store.routeConfig().destinationSite.trim();
    if (!site) return '';
    return this.complianceCompanies().some((c) => c.name === site) ? site : LaneBuilderPageComponent.CUSTOM_SITE_OPTION;
  });
  readonly originSiteIsCustom = computed(() => this.originSiteSelectValue() === LaneBuilderPageComponent.CUSTOM_SITE_OPTION);
  readonly destSiteIsCustom = computed(() => this.destSiteSelectValue() === LaneBuilderPageComponent.CUSTOM_SITE_OPTION);

  onOriginSiteSelect(value: string): void {
    const isCustom = value === LaneBuilderPageComponent.CUSTOM_SITE_OPTION;
    this.originSiteCustomMode.set(isCustom);
    this.store.updateRouteConfig({ originSite: isCustom ? '' : value });
  }
  onDestSiteSelect(value: string): void {
    const isCustom = value === LaneBuilderPageComponent.CUSTOM_SITE_OPTION;
    this.destSiteCustomMode.set(isCustom);
    this.store.updateRouteConfig({ destinationSite: isCustom ? '' : value });
  }

  readonly builderProductId = signal<number | null>(null);
  readonly builderOriginCompanyId = signal<number | null>(null);
  readonly builderDestCompanyId = signal<number | null>(null);

  // Блок 5: "Not linked — excluded from evaluation" was true on every
  // individual company picker, but nothing ever added those exclusions up
  // — a lane could have most of its stops excluded and Evaluate
  // Compliance would still run silently, producing a result that only
  // covers whichever stops happened to have a company. totalStopCount
  // always includes origin + destination (+1 for the "no requirements"
  // display was fine, but that's a display concern, not this count).
  readonly totalStopCount = computed(() => 2 + this.builderCheckpoints().length);
  readonly excludedStopCount = computed(() => {
    const originExcluded = this.builderOriginCompanyId() === null ? 1 : 0;
    const destExcluded = this.builderDestCompanyId() === null ? 1 : 0;
    const checkpointsExcluded = this.builderCheckpoints().filter((cp) => cp.companyId === null).length;
    return originExcluded + destExcluded + checkpointsExcluded;
  });

  // The selected product, resolved from the fetched catalog — null both
  // before any product is picked and while the catalog is still loading;
  // callers must not conflate the two (see selectedProductRequirementDetails
  // vs. the "no product chosen yet" case in the template).
  readonly selectedProduct = computed<BackendProduct | null>(() => {
    const productId = this.builderProductId();
    if (productId === null) return null;
    return this.complianceProducts().find((p) => p.id === productId) ?? null;
  });

  /**
   * What the selected product actually requires, resolved to full
   * certification-type info plus where each requirement applies
   * (feature/product-catalog, Stage 2) — shown right after picking a
   * product, before "Evaluate Compliance" is ever clicked, so the user
   * knows what's expected of them up front rather than only after the
   * fact. An empty array with a product selected means "requires
   * nothing" (Stage 3's own outcome), not "still loading".
   */
  readonly selectedProductRequirementDetails = computed<
    Array<{ certType: BackendCertificationType; appliesTo: 'stop' | 'leg' | 'both'; transportMode: string }>
  >(() => {
    const product = this.selectedProduct();
    if (!product) return [];
    const byId = new Map(this.complianceCertTypes().map((ct) => [ct.id, ct]));
    return product.requirements
      .map((req) => {
        const certType = byId.get(req.certification_type_id);
        return certType ? { certType, appliesTo: req.applies_to, transportMode: req.transport_mode } : null;
      })
      .filter((entry): entry is { certType: BackendCertificationType; appliesTo: 'stop' | 'leg' | 'both'; transportMode: string } => entry !== null);
  });

  /**
   * After evaluation, who among the assessed stops/legs falls short of a
   * requirement — surfaced right next to the requirements list above
   * rather than only in the per-stop chips, so "what's expected" and
   * "who isn't meeting it" read as one picture (Stage 2's "и — после
   * оценки — кто из участников этому не соответствует").
   */
  readonly nonCompliantParticipants = computed<
    Array<{
      label: string;
      certCode: string;
      certTypeId: number;
      status: ComplianceStatus;
      reason: string;
      remediation: RemediationCandidate[] | null;
      applySlot: 'origin' | number | 'destination' | null;
    }>
  >(() => {
    const assessment = this.complianceAssessment();
    if (!assessment) return [];
    const stopEntries = assessment.cells
      .filter((c) => c.status !== 'valid')
      .map((c) => ({
        label: `Stop #${c.stop_sequence} — ${c.company_name}`,
        certCode: c.certification_code,
        certTypeId: c.certification_type_id,
        status: c.status,
        reason: c.reason,
        remediation: c.remediation,
        applySlot: this.slotForStopSequence(c.stop_sequence),
      }));
    const legEntries = assessment.leg_cells
      .filter((c: ComplianceLegCell) => c.status !== 'valid')
      .map((c) => ({
        label: `Leg #${c.leg_sequence} — ${c.carrier_company_name ?? 'no carrier assigned'}`,
        certCode: c.certification_code,
        certTypeId: c.certification_type_id,
        status: c.status,
        reason: c.reason,
        remediation: c.remediation,
        applySlot: null, // Блок 1 (round 3): "apply to constructor" only wired for stop companies today — a leg's carrier picker isn't keyed the same way (see updateCheckpointCompany's sibling for legs, which doesn't exist yet).
      }));
    return [...stopEntries, ...legEntries];
  });

  // Блок 1 (round 3): "chem razblokirovat'" — reverse of stopSequenceFor,
  // so a backend stop_sequence coming back on a compliance cell can be
  // mapped to the actual company picker to update when a remediation
  // candidate is applied.
  private slotForStopSequence(seq: number): 'origin' | number | 'destination' | null {
    const seqs = computeComplianceStopSequences(
      this.builderOriginCompanyId(),
      this.builderCheckpoints().map((cp) => cp.companyId),
      this.builderDestCompanyId(),
    );
    if (seqs.origin === seq) return 'origin';
    if (seqs.destination === seq) return 'destination';
    const cpIdx = seqs.checkpoints.findIndex((s) => s === seq);
    return cpIdx >= 0 ? cpIdx : null;
  }

  applyRemediationCandidate(applySlot: 'origin' | number | 'destination', candidate: RemediationCandidate): void {
    if (applySlot === 'origin') this.builderOriginCompanyId.set(candidate.company_id);
    else if (applySlot === 'destination') this.builderDestCompanyId.set(candidate.company_id);
    else this.updateCheckpointCompany(applySlot, candidate.company_id);
  }

  // ── Compliance evaluation (Stage 2): sends the route above to the
  // backend and reads back a real assessment. `builderComplianceLaneId`
  // remembers the backend lane created on the first evaluation so a
  // second click re-evaluates the same lane instead of creating another.
  readonly builderComplianceLaneId = signal<number | null>(null);
  readonly isEvaluatingCompliance = signal(false);
  readonly complianceEvaluationError = signal('');

  laneDraft = createLaneDraft(this.store.routeConfig().temperature);

  private closeAutocompleteHandle: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    // Best-effort: if the backend isn't reachable, the product/company
    // pickers just render empty rather than failing the whole page — the
    // rest of the (localStorage-only) builder still works either way.
    void this.complianceRisk.listProducts().then((p) => this.complianceProducts.set(p)).catch(() => {});
    void this.complianceRisk.listCertificationTypes().then((c) => this.complianceCertTypes.set(c)).catch(() => {});
    void this.complianceRisk.listCompanies().then((c) => this.complianceCompanies.set(c)).catch(() => {});
  }

  /**
   * Preview-only arrival estimate at each slot after origin (checkpoint 0,
   * checkpoint 1, ..., destination), computed as "now" plus the
   * cumulative expected duration of every leg up to and including that
   * slot (feature/carrier-compliance, Stage 5; anchor changed from a
   * user-typed departure date to "now" in Блок 1, round 2 — the backend
   * computes its own authoritative version of this at evaluation time
   * from the SAME leg durations, see compliance/engine.go's
   * computeStopETAs in the backend repo; this client-side copy exists
   * purely so the builder can show a live preview before the user clicks
   * Evaluate Compliance). builderSegments()[i] is the leg between slot i
   * and slot i+1 (slot 0 = origin, slots 1..checkpoints.length =
   * checkpoints, the last slot = destination), so builderArrivalDates()[i]
   * is the estimated arrival at slot i+1. A duration that hasn't been
   * filled in (or is 0) breaks the chain from that point on — there's
   * nothing sound to compute past a leg with an unknown length, so every
   * slot after it reads as not-yet-computed too.
   */
  readonly builderArrivalDates = computed<string[]>(() => {
    const now = new Date().toISOString().slice(0, 10);
    let cumulativeHours = 0;
    let broken = false;
    return this.builderSegments().map((seg) => {
      if (broken) return '';
      const hrs = parseDurationHrs(seg.durationHrs);
      if (hrs === null || hrs <= 0) {
        broken = true;
        return '';
      }
      cumulativeHours += hrs;
      const date = new Date(`${now}T00:00:00`);
      date.setDate(date.getDate() + Math.ceil(cumulativeHours / 24));
      return date.toISOString().slice(0, 10);
    });
  });

  checkpointArrivalDate(idx: number): string {
    return this.builderArrivalDates()[idx] ?? '';
  }
  destArrivalDate(): string {
    const dates = this.builderArrivalDates();
    return dates[dates.length - 1] ?? '';
  }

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

  // ── Whole-route estimate (Task 5) — see docs/ROUTE_ESTIMATE.md for the
  // method and its explicit non-routing limitations. Draft-state version:
  // origin/checkpoints/destination locations plus one real transport mode
  // per segment (BuilderSegment.transportMode, already tracked in lockstep
  // with checkpoint count — see addBuilderCheckpoint).
  readonly builderRouteEstimate = computed<RouteEstimate>(() => {
    const locations = [this.builderOriginLoc(), ...this.builderCheckpoints().map((cp) => cp.location), this.builderDestLoc()];
    const segmentModes = this.builderSegments().map((seg) => seg.transportMode);
    return estimateRouteFromLocations(locations, segmentModes);
  });
  readonly builderRouteEstimateDistanceLabel = computed(() => formatEstimatedDistanceKm(this.builderRouteEstimate().totalDistanceKm));
  readonly builderRouteEstimateDurationLabel = computed(() => formatEstimatedDurationHours(this.builderRouteEstimate().estimatedTransitHours));
  // Both endpoints picked from the autocomplete (not just typed) is the
  // bar for showing any number at all — before that, "2 stops without
  // coordinates" would be a true but useless thing to tell someone who
  // hasn't started filling in the form yet.
  readonly builderRouteEstimateReady = computed(() => this.builderOriginLoc() !== null && this.builderDestLoc() !== null);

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
    this.builderCheckpoints.update((cps) => [...cps, { id: Date.now(), query: '', location: null, temperature: '2C - 8C (Cold Chain)', certification: '', companyId: null }]);
    this.builderSegments.update((segs) => [...segs, { id: Date.now() + 1, carrierCompanyId: null, transportMode: 'Air Hub', leadTime: '', riskScore: 3, durationHrs: '' }]);
  }
  removeBuilderCheckpoint(idx: number): void {
    this.builderCheckpoints.update((cps) => cps.filter((_, i) => i !== idx));
    this.builderSegments.update((segs) => segs.filter((_, i) => i !== idx));
  }
  updateSegmentMode(idx: number, modeId: string): void {
    this.builderSegments.update((segs) => { const u = [...segs]; u[idx] = { ...u[idx], transportMode: modeId }; return u; });
  }
  updateSegmentCarrier(idx: number, carrierCompanyId: number | null): void {
    this.builderSegments.update((segs) => { const u = [...segs]; u[idx] = { ...u[idx], carrierCompanyId }; return u; });
  }
  updateSegmentField(idx: number, field: 'leadTime' | 'durationHrs', value: string): void {
    this.builderSegments.update((segs) => { const u = [...segs]; u[idx] = { ...u[idx], [field]: value }; return u; });
  }
  updateCheckpointField(idx: number, field: 'temperature' | 'certification', value: string): void {
    this.builderCheckpoints.update((cps) => { const u = [...cps]; u[idx] = { ...u[idx], [field]: value }; return u; });
  }

  /**
   * Блок 5: derived from THIS checkpoint's own temperature and the mode of
   * the segment arriving at it (builderSegments()[idx], same index — a
   * checkpoint at position i is rendered right after segment i in the
   * template). null means "no rule applies", not "nothing required" —
   * see deriveCertificationRequirement's own doc comment for why this
   * intentionally doesn't cover every combination.
   */
  certificationSuggestionForCheckpoint(idx: number): string | null {
    const checkpoint = this.builderCheckpoints()[idx];
    const segment = this.builderSegments()[idx];
    if (!checkpoint) return null;
    return deriveCertificationRequirement(checkpoint.temperature, segment?.transportMode ?? '');
  }

  acceptCertificationSuggestion(idx: number): void {
    const suggestion = this.certificationSuggestionForCheckpoint(idx);
    if (suggestion) this.updateCheckpointField(idx, 'certification', suggestion);
  }

  // Блок 2 (round 2): warn at selection time, not after evaluation.
  // Preview capability keyed on the checkpoint's own picked location code
  // (stable and tied to real site identity) rather than the checkpoint's
  // internal id (which lane-workspace.store.ts's createLane() reassigns
  // fresh sequential ids for on commit — an id-keyed preview here would
  // silently disagree with the capability the committed stop actually
  // gets). Known limitation, not silently glossed over: this preview key
  // and the committed stop's real key (site-attributes.util.ts's
  // storageTypeForSite call sites, keyed on LaneStop.id) are DIFFERENT
  // deterministic hashes, so this is a best-effort preview using the most
  // stable identity available pre-commit, not a byte-for-byte guarantee
  // of what the stop card will show after Evaluate Compliance.
  checkpointCapabilityConflict(idx: number): CapabilityConflict {
    const checkpoint = this.builderCheckpoints()[idx];
    if (!checkpoint?.location) return { conflict: false, unverified: false, reason: null };
    const siteLabel = `${checkpoint.location.city} (${checkpoint.location.code})`;
    const capability = storageTypeForSite(checkpoint.location.code);
    return checkTemperatureCapabilityConflict(siteLabel, capability, checkpoint.temperature);
  }

  // Блок 4 (round 2): found while building the Risk Analysis report — only
  // checkpoints ever got a capability-conflict check (above); origin and
  // destination sites never did, even though they use the SAME shared
  // Temperature Control field (routeConfig().temperature) and the exact
  // screenshot this round is grounded in has its conflict on the
  // DESTINATION stop ("carrier office, Brussels"), not a checkpoint. Same
  // pattern, reused rather than re-derived.
  originSiteCapabilityConflict(): CapabilityConflict {
    const loc = this.builderOriginLoc();
    if (!loc) return { conflict: false, unverified: false, reason: null };
    const siteLabel = `${loc.city} (${loc.code})`;
    return checkTemperatureCapabilityConflict(siteLabel, storageTypeForSite(loc.code), this.store.routeConfig().temperature);
  }
  destSiteCapabilityConflict(): CapabilityConflict {
    const loc = this.builderDestLoc();
    if (!loc) return { conflict: false, unverified: false, reason: null };
    const siteLabel = `${loc.city} (${loc.code})`;
    return checkTemperatureCapabilityConflict(siteLabel, storageTypeForSite(loc.code), this.store.routeConfig().temperature);
  }

  // Keyed by checkpoint id (stable across reorders/re-renders within this
  // browser session — not persisted past it, since this whole builder
  // draft is itself local/unsaved state until Evaluate Compliance).
  readonly acceptedCapabilityExceptions = signal<Map<number, { reason: string; acceptedAt: string }>>(new Map());
  readonly capabilityExceptionDraftReason = signal<Record<number, string>>({});

  checkpointAcceptedException(idx: number): { reason: string; acceptedAt: string } | null {
    const checkpoint = this.builderCheckpoints()[idx];
    if (!checkpoint) return null;
    return this.acceptedCapabilityExceptions().get(checkpoint.id) ?? null;
  }

  setCapabilityExceptionDraftReason(idx: number, value: string): void {
    const checkpoint = this.builderCheckpoints()[idx];
    if (!checkpoint) return;
    this.capabilityExceptionDraftReason.update((r) => ({ ...r, [checkpoint.id]: value }));
  }

  capabilityExceptionDraftReasonFor(idx: number): string {
    const checkpoint = this.builderCheckpoints()[idx];
    if (!checkpoint) return '';
    return this.capabilityExceptionDraftReason()[checkpoint.id] ?? '';
  }

  acceptCapabilityException(idx: number): void {
    const checkpoint = this.builderCheckpoints()[idx];
    if (!checkpoint) return;
    const reason = (this.capabilityExceptionDraftReason()[checkpoint.id] ?? '').trim();
    if (!reason) return; // saving without a stated reason isn't an accepted exception, it's the silent pass-through this block exists to prevent
    this.acceptedCapabilityExceptions.update((m) => {
      const next = new Map(m);
      next.set(checkpoint.id, { reason, acceptedAt: new Date().toISOString() });
      return next;
    });
  }

  revokeCapabilityException(idx: number): void {
    const checkpoint = this.builderCheckpoints()[idx];
    if (!checkpoint) return;
    this.acceptedCapabilityExceptions.update((m) => {
      const next = new Map(m);
      next.delete(checkpoint.id);
      return next;
    });
  }

  // Блок 4 (round 2): origin/destination counterpart to the checkpoint
  // accepted_exception workflow above — only one origin and one
  // destination per lane, so a plain nullable signal each rather than a
  // Map keyed by checkpoint id.
  readonly originAcceptedException = signal<{ reason: string; acceptedAt: string } | null>(null);
  readonly destAcceptedException = signal<{ reason: string; acceptedAt: string } | null>(null);
  readonly originExceptionDraftReason = signal('');
  readonly destExceptionDraftReason = signal('');

  acceptOriginCapabilityException(): void {
    const reason = this.originExceptionDraftReason().trim();
    if (!reason) return;
    this.originAcceptedException.set({ reason, acceptedAt: new Date().toISOString() });
  }
  revokeOriginCapabilityException(): void {
    this.originAcceptedException.set(null);
  }
  acceptDestCapabilityException(): void {
    const reason = this.destExceptionDraftReason().trim();
    if (!reason) return;
    this.destAcceptedException.set({ reason, acceptedAt: new Date().toISOString() });
  }
  revokeDestCapabilityException(): void {
    this.destAcceptedException.set(null);
  }

  updateCheckpointCompany(idx: number, companyId: number | null): void {
    this.builderCheckpoints.update((cps) => { const u = [...cps]; u[idx] = { ...u[idx], companyId }; return u; });
  }

  onHubClick(hub: MapHub): void {
    if (!this.builderOriginLoc()) this.selectOriginLoc(hub.loc);
    else if (!this.builderDestLoc()) this.selectDestLoc(hub.loc);
    else {
      this.builderCheckpoints.update((cps) => [...cps, { id: Date.now(), query: hub.loc.city, location: hub.loc, temperature: '2C - 8C (Cold Chain)', certification: '', companyId: null }]);
      this.builderSegments.update((segs) => [...segs, { id: Date.now() + 1, carrierCompanyId: null, transportMode: 'Air Hub', leadTime: '', riskScore: 3, durationHrs: '' }]);
    }
  }

  updateOriginCompany(companyId: number | null): void {
    this.builderOriginCompanyId.set(companyId);
  }
  updateDestCompany(companyId: number | null): void {
    this.builderDestCompanyId.set(companyId);
  }

  /**
   * Sends the route as currently built to the compliance backend and reads
   * back a real assessment — never picked by hand, never a silent fallback
   * to demo data on failure. Reuses `builderComplianceLaneId` on repeat
   * calls so re-evaluating after a tweak updates the same backend lane
   * instead of creating another one.
   */
  // Блок 2 (round 2), closed out during Блок 5's acceptance self-check: the
  // conflict banners were visible in the UI but nothing actually stopped
  // Evaluate Compliance / Create Lane from running while one was still
  // unresolved — "saving an incompatible combination must not pass
  // silently" meant the ACTION, not just the display. Checks all three
  // site slots the same way the banners themselves do.
  private unresolvedCapabilityConflictSiteLabel(): string | null {
    if (this.originSiteCapabilityConflict().conflict && !this.originAcceptedException()) return this.getOriginLabel();
    if (this.destSiteCapabilityConflict().conflict && !this.destAcceptedException()) return this.getDestLabel();
    const checkpoints = this.builderCheckpoints();
    for (let i = 0; i < checkpoints.length; i++) {
      if (this.checkpointCapabilityConflict(i).conflict && !this.checkpointAcceptedException(i)) {
        return checkpoints[i].location?.city ?? checkpoints[i].query ?? `Checkpoint ${i + 1}`;
      }
    }
    return null;
  }

  async evaluateCompliance(): Promise<void> {
    this.complianceEvaluationError.set('');

    const conflictSite = this.unresolvedCapabilityConflictSiteLabel();
    if (conflictSite) {
      this.complianceEvaluationError.set(`Resolve or accept the site-capability conflict at ${conflictSite} before evaluating compliance.`);
      return;
    }

    const stops = this.collectComplianceStops();
    if (this.builderProductId() === null) {
      this.complianceEvaluationError.set('Select a product before evaluating compliance.');
      return;
    }
    if (stops.length === 0) {
      this.complianceEvaluationError.set('Assign a company to at least one stop (origin, a checkpoint, or the destination) before evaluating compliance.');
      return;
    }

    this.isEvaluatingCompliance.set(true);
    try {
      // Блок 1 (round 2): no departure date is collected or sent anymore —
      // the compliance engine computes its own assessment anchor
      // server-side (time.Now() when this evaluation runs).
      let laneId = this.builderComplianceLaneId();

      if (laneId === null) {
        const lane = await this.complianceRisk.createLane({ productId: this.builderProductId() });
        laneId = lane.id;
        this.builderComplianceLaneId.set(laneId);
      } else {
        await this.complianceRisk.updateLane(laneId, { productId: this.builderProductId() });
        const existingStops = await this.complianceRisk.listLaneStops(laneId);
        for (const stop of existingStops) {
          await this.complianceRisk.deleteLaneStop(laneId, stop.id);
        }
      }

      let sequence = 1;
      for (const stop of stops) {
        await this.complianceRisk.createLaneStop(laneId, {
          sequence: sequence++,
          companyId: stop.companyId,
          expectedArrival: null,
        });
      }

      // Legs are sent after stops for the same reason existing stops are
      // deleted and recreated on re-evaluation above: from/to stop
      // sequences must refer to the stops that now actually exist on this
      // lane.
      const existingLegs = await this.complianceRisk.listLaneLegs(laneId);
      for (const leg of existingLegs) {
        await this.complianceRisk.deleteLaneLeg(laneId, leg.id);
      }
      let legSequence = 1;
      for (const leg of this.collectComplianceLegs()) {
        await this.complianceRisk.createLaneLeg(laneId, {
          sequence: legSequence++,
          fromStopSequence: leg.fromSequence,
          toStopSequence: leg.toSequence,
          carrierCompanyId: leg.carrierCompanyId,
          transportMode: leg.transportMode,
          expectedDurationHours: leg.durationHours,
          expectedArrival: null,
        });
      }

      const assessment = await this.complianceRisk.getLaneRiskAssessment(laneId);
      this.complianceAssessment.set(assessment);
      this.laneRiskAnalysis.set(buildLaneRiskAnalysis(
        this.buildRiskAnalysisStopInputs(),
        this.store.routeConfig().serviceLevel,
        this.collectAcceptedExceptions(),
        new Date(),
      ));
    } catch {
      this.complianceEvaluationError.set('Could not reach the compliance backend. Is it running?');
    } finally {
      this.isEvaluatingCompliance.set(false);
    }
  }

  // ── Блок 4 (round 2): the written Risk Analysis report ──────────────────
  // Built once, right after a fresh assessment comes back, from the SAME
  // data that just produced it — see lane-risk-analysis.service.ts for why
  // this stays deterministic (same inputs -> same report, never hand-typed
  // per case).
  readonly laneRiskAnalysis = signal<LaneRiskAnalysis | null>(null);
  readonly showRiskAnalysisPanel = signal(false);

  private buildRiskAnalysisStopInputs(): LaneRiskAnalysisStopInput[] {
    const segments = this.builderSegments();
    const checkpoints = this.builderCheckpoints();
    const originLoc = this.builderOriginLoc();
    const destLoc = this.builderDestLoc();

    const stops: LaneRiskAnalysisStopInput[] = [];
    stops.push({
      slotKey: 'origin',
      code: originLoc?.code ?? '',
      name: originLoc?.city ?? this.originQuery() ?? 'Origin',
      companyLinked: this.builderOriginCompanyId() !== null,
      leadTimeHoursToHere: null,
      capabilityConflict: this.originSiteCapabilityConflict(),
      acceptedException: this.originAcceptedException(),
      cells: this.complianceCellsForStop('origin'),
    });
    checkpoints.forEach((cp, i) => {
      stops.push({
        slotKey: `checkpoint-${i}`,
        code: cp.location?.code ?? '',
        name: cp.location?.city ?? cp.query ?? `Checkpoint ${i + 1}`,
        companyLinked: cp.companyId !== null,
        leadTimeHoursToHere: parseDurationHrs(segments[i]?.durationHrs ?? ''),
        capabilityConflict: this.checkpointCapabilityConflict(i),
        acceptedException: this.checkpointAcceptedException(i),
        cells: this.complianceCellsForStop(i),
      });
    });
    stops.push({
      slotKey: 'destination',
      code: destLoc?.code ?? '',
      name: destLoc?.city ?? this.destQuery() ?? 'Destination',
      companyLinked: this.builderDestCompanyId() !== null,
      leadTimeHoursToHere: parseDurationHrs(segments[checkpoints.length]?.durationHrs ?? ''),
      capabilityConflict: this.destSiteCapabilityConflict(),
      acceptedException: this.destAcceptedException(),
      cells: this.complianceCellsForStop('destination'),
    });
    return stops;
  }

  private collectAcceptedExceptions(): LaneRiskAnalysisException[] {
    const exceptions: LaneRiskAnalysisException[] = [];
    const origin = this.originAcceptedException();
    if (origin) exceptions.push({ stopLabel: this.getOriginLabel(), reason: origin.reason, acceptedAt: origin.acceptedAt });
    this.builderCheckpoints().forEach((cp, i) => {
      const exception = this.checkpointAcceptedException(i);
      if (exception) exceptions.push({ stopLabel: cp.location?.city ?? cp.query ?? `Checkpoint ${i + 1}`, reason: exception.reason, acceptedAt: exception.acceptedAt });
    });
    const dest = this.destAcceptedException();
    if (dest) exceptions.push({ stopLabel: this.getDestLabel(), reason: dest.reason, acceptedAt: dest.acceptedAt });
    return exceptions;
  }

  toggleRiskAnalysisPanel(): void {
    this.showRiskAnalysisPanel.update((v) => !v);
  }

  exportRiskAnalysisMarkdown(): void {
    const analysis = this.laneRiskAnalysis();
    if (!analysis) return;
    const laneLabel = `${this.getOriginLabel()} → ${this.getDestLabel()}`;
    const markdown = renderLaneRiskAnalysisMarkdown(analysis, laneLabel);
    const blob = new Blob([markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `risk-analysis-${this.builderComplianceLaneId() ?? 'draft'}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  /**
   * Which backend stop sequence (if any) a given builder slot maps to —
   * mirrors collectComplianceStops()'s own skip-if-no-company logic, so
   * the compact per-stop indicator (Stage 3.4) looks up the cells that
   * actually correspond to what was sent, not just an index guess. Shared
   * with lane-workspace.store.ts's createLane() via
   * computeComplianceStopSequences so the two can't drift apart.
   */
  private stopSequenceFor(slot: 'origin' | number | 'destination'): number | null {
    const seqs = computeComplianceStopSequences(
      this.builderOriginCompanyId(),
      this.builderCheckpoints().map((cp) => cp.companyId),
      this.builderDestCompanyId(),
    );
    if (slot === 'origin') return seqs.origin;
    if (slot === 'destination') return seqs.destination;
    return seqs.checkpoints[slot] ?? null;
  }

  complianceCellsForStop(slot: 'origin' | number | 'destination'): ComplianceCell[] {
    const seq = this.stopSequenceFor(slot);
    if (seq === null) return [];
    return this.complianceAssessment()?.cells.filter((c) => c.stop_sequence === seq) ?? [];
  }

  // Блок 1 (round 2): stops no longer carry an expectedArrival — the
  // backend computes each stop's ETA itself from cumulative leg
  // durations (see collectComplianceLegs below), so there is nothing
  // date-related left to collect here at all.
  private collectComplianceStops(): Array<{ companyId: number }> {
    const stops: Array<{ companyId: number }> = [];
    const originCompany = this.builderOriginCompanyId();
    if (originCompany !== null) {
      stops.push({ companyId: originCompany });
    }
    this.builderCheckpoints().forEach((cp) => {
      if (cp.companyId !== null) {
        stops.push({ companyId: cp.companyId });
      }
    });
    const destCompany = this.builderDestCompanyId();
    if (destCompany !== null) {
      stops.push({ companyId: destCompany });
    }
    return stops;
  }

  /**
   * Legs to send alongside the stops above (feature/carrier-compliance,
   * Stage 3+5). builderSegments()[i] is the leg between builder slot i and
   * slot i+1 (see builderArrivalDates's doc comment for the slot
   * numbering); it's only sent when BOTH flanking slots were actually
   * assessed (have a company and therefore a real backend stop sequence)
   * — a leg touching a slot that was skipped (no company assigned) has no
   * stop on either end to attach to on the backend, so it's dropped
   * rather than guessing which farther-away stop it should connect to.
   * This is a deliberate simplification: the common case (every slot
   * assigned) sends every leg; a lane with gaps sends fewer.
   */
  // Блок 1 (round 2): durationHours is the ONE input the backend now needs
  // to compute ETAs at all (see docs/COMPLIANCE_RISK.md in the backend
  // repo) — sent as null, not defaulted to 0, when the field hasn't been
  // filled in, so a missing lead time correctly makes every stop after it
  // unable to get a computed ETA instead of silently being treated as an
  // instant (zero-hour) leg.
  private collectComplianceLegs(): Array<{
    fromSequence: number; toSequence: number; carrierCompanyId: number | null; transportMode: string; durationHours: number | null;
  }> {
    const seqs = computeComplianceStopSequences(
      this.builderOriginCompanyId(),
      this.builderCheckpoints().map((cp) => cp.companyId),
      this.builderDestCompanyId(),
    );
    const slotSequences = [seqs.origin, ...seqs.checkpoints, seqs.destination];

    const legs: Array<{ fromSequence: number; toSequence: number; carrierCompanyId: number | null; transportMode: string; durationHours: number | null }> = [];
    this.builderSegments().forEach((seg, i) => {
      const fromSeq = slotSequences[i];
      const toSeq = slotSequences[i + 1];
      if (fromSeq === null || fromSeq === undefined || toSeq === null || toSeq === undefined) return;
      legs.push({
        fromSequence: fromSeq,
        toSequence: toSeq,
        carrierCompanyId: seg.carrierCompanyId,
        transportMode: seg.transportMode,
        durationHours: parseDurationHrs(seg.durationHrs),
      });
    });
    return legs;
  }

  createLane(): void {
    const carrierNameById = new Map(this.complianceCompanies().map((c) => [c.id, c.name]));
    const input: CreateLaneInput = {
      draft: this.laneDraft,
      originLoc: this.builderOriginLoc(),
      destLoc: this.builderDestLoc(),
      originQuery: this.originQuery(),
      destQuery: this.destQuery(),
      checkpoints: this.builderCheckpoints(),
      segments: this.builderSegments(),
      carrierNameById,
      builderMode: this.builderMode(),
      builderTargetGroupId: this.builderTargetGroupId(),
      originCompanyId: this.builderOriginCompanyId(),
      destCompanyId: this.builderDestCompanyId(),
      complianceLaneId: this.builderComplianceLaneId(),
    };
    const createdId = this.store.createLane(input);
    if (!createdId) return;

    this.laneDraft = createLaneDraft(this.store.routeConfig().temperature);
    this.builderCheckpoints.set([]);
    this.builderSegments.set([{ id: 1, carrierCompanyId: null, transportMode: 'Air Hub', leadTime: '', riskScore: 3, durationHrs: '' }]);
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
    return { stopId: id, code: loc.code, label: `${loc.code} · ${loc.city}`, location: loc.country, x, y, tone: 'positive', kind, isActive };
  }
}
