import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { checkCarrierModeConsistency, formatLeadTime, getPlanItemCertification, getPlanItemCompany, getPlanItemMode, getTransportModeIconType, getTransportModeLabel } from '../../core/lane-format.util';
import { LaneWorkspaceStore } from '../../core/lane-workspace.store';
import { RiskEngineService } from '../../core/risk-engine.service';
import { LaneStop, LaneVariantId, NotEvaluatedItem, RiskVerdict, SiteCapabilityRiskFlag } from '../../core/models';
import { estimateRoute, formatEstimatedDistanceKm, formatEstimatedDurationHours, RouteEstimate } from '../../core/route-estimate.util';
import { availableTransportModesForSegment, isControlledSubstanceText, STORAGE_TYPE_LABEL, storageTypeForSite } from '../../core/site-attributes.util';
import { buildStopComplianceVerdict, buildStopOperationalVerdict, StopComplianceInput } from '../../core/risk-explanation.service';
import {
  COMPLIANCE_STATUS_ICON,
  COMPLIANCE_STATUS_LABEL,
  ComplianceAssessment,
  ComplianceCell,
  ComplianceRiskService,
  ExpiringCertification,
} from '../../core/compliance-risk.service';
import { SupplyChainMapComponent } from '../../shared/supply-chain-map/supply-chain-map.component';
import { TransportIconComponent } from '../../shared/transport-icon/transport-icon.component';
import { RiskExplanationComponent } from '../../shared/risk-explanation/risk-explanation.component';

/** Stage 4 lane-level rollup: how many assessed stops are clean vs. gapped. */
export interface LaneComplianceSummary {
  assessedCount: number;
  totalStops: number;
  closedCount: number; // status === 'valid'
  gapCount: number; // expiring_soon | expired | not_held | unknown
}

export type StopComplianceState =
  | { kind: 'not-evaluated' }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'no-company' }
  | { kind: 'no-requirements' }
  | { kind: 'assessed'; cells: ComplianceCell[] };

@Component({
  selector: 'app-lane-overview-page',
  standalone: true,
  imports: [CommonModule, SupplyChainMapComponent, TransportIconComponent, RiskExplanationComponent],
  templateUrl: './lane-overview.component.html',
  styleUrls: ['./lane-overview.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaneOverviewPageComponent {
  private readonly router = inject(Router);
  private readonly riskEngine = inject(RiskEngineService);
  private readonly complianceRisk = inject(ComplianceRiskService);
  protected readonly store = inject(LaneWorkspaceStore);

  readonly getTransportModeIconType = getTransportModeIconType;
  readonly getTransportModeLabel = getTransportModeLabel;
  readonly formatLeadTime = formatLeadTime;
  readonly getPlanItemCompany = getPlanItemCompany;
  readonly getPlanItemMode = getPlanItemMode;
  readonly getPlanItemCertification = getPlanItemCertification;
  readonly complianceStatusLabel = COMPLIANCE_STATUS_LABEL;
  readonly complianceStatusIcon = COMPLIANCE_STATUS_ICON;

  // Real per-stop certification status (Stage 4), fetched from the backend
  // whenever the active lane has a complianceLaneId — i.e. it's actually
  // been sent through "Evaluate Compliance" in the Lane Builder at least
  // once (see LaneVariant.complianceLaneId). null covers both "not fetched
  // yet" and "this lane has never been evaluated" — complianceLaneIdKnown
  // below tells those two apart for the template.
  readonly complianceAssessment = signal<ComplianceAssessment | null>(null);
  readonly complianceLoading = signal(false);
  readonly complianceError = signal('');

  // ── Expiring-soon widget (Этап 4) — GET /api/expiring is portfolio-
  // wide (every company touched by ANY of the caller's lanes), not scoped
  // to the currently active lane, so it's loaded once here rather than
  // inside the per-active-lane effect below.
  readonly expiringSoonDays = 30;
  readonly expiringCertifications = signal<ExpiringCertification[]>([]);
  readonly expiringLoading = signal(false);
  readonly expiringError = signal('');

  constructor() {
    this.expiringLoading.set(true);
    this.complianceRisk
      .listExpiringCertifications(this.expiringSoonDays)
      .then((result) => this.expiringCertifications.set(result))
      .catch(() => this.expiringError.set('Could not load expiring certifications.'))
      .finally(() => this.expiringLoading.set(false));

    // Re-fetch whenever the active lane changes to one with a different
    // (or absent) complianceLaneId — not on every store mutation, so
    // switching between two lanes that both already have an assessment
    // doesn't re-fetch on unrelated signal changes.
    let lastFetchedLaneId: number | undefined;
    effect(() => {
      const laneId = this.store.activeLane()?.complianceLaneId;
      if (laneId === lastFetchedLaneId) return;
      lastFetchedLaneId = laneId;

      if (laneId === undefined) {
        this.complianceAssessment.set(null);
        this.complianceError.set('');
        return;
      }
      this.complianceLoading.set(true);
      this.complianceError.set('');
      this.complianceRisk
        .getLaneRiskAssessment(laneId)
        .then((assessment) => this.complianceAssessment.set(assessment))
        .catch(() => this.complianceError.set('Could not load compliance status for this lane. Is the backend running?'))
        .finally(() => this.complianceLoading.set(false));
    });
  }

  /** Whether the active lane has ever been sent through Evaluate Compliance at all. */
  readonly complianceLaneIdKnown = computed(() => this.store.activeLane()?.complianceLaneId !== undefined);

  readonly laneComplianceSummary = computed<LaneComplianceSummary | null>(() => {
    const assessment = this.complianceAssessment();
    if (!assessment) return null;
    const stops = this.store.activeLaneStops();
    let closedCount = 0;
    let gapCount = 0;
    let assessedCount = 0;
    for (const stop of stops) {
      const cells = this.stopComplianceCells(stop);
      if (cells.length === 0) continue;
      assessedCount++;
      // A stop counts as "closed" only if every required certification at
      // it is valid — one gap anywhere at the stop makes the stop gapped,
      // matching how the matrix on /compliance-report never blends cells.
      if (cells.every((c) => c.status === 'valid')) closedCount++;
      else gapCount++;
    }
    return { assessedCount, totalStops: stops.length, closedCount, gapCount };
  });

  // ── Whole-route estimate (Task 5) — see docs/ROUTE_ESTIMATE.md for the
  // method and its explicit non-routing limitations. Pure computation off
  // the active lane's committed stops; not routing, not live tracking.
  readonly routeEstimate = computed<RouteEstimate>(() => estimateRoute(this.store.activeLaneStops()));
  readonly routeEstimateDistanceLabel = computed(() => formatEstimatedDistanceKm(this.routeEstimate().totalDistanceKm));
  readonly routeEstimateDurationLabel = computed(() => formatEstimatedDurationHours(this.routeEstimate().estimatedTransitHours));

  // ── Site storage / transport-mode capability (Task 6) ───────────────────
  // Deterministic per-stop attributes (site-attributes.util.ts) — same
  // stop id always yields the same storage type. siteCapabilityFlags come
  // straight off this lane's own operational-risk profile (already
  // computed by RiskEngineService, reused here rather than re-derived) so
  // the reasons shown match exactly what actually moved the risk score.
  readonly storageTypeLabel = (stop: LaneStop): string => STORAGE_TYPE_LABEL[storageTypeForSite(stop.id)];

  readonly activeLaneSiteCapabilityFlags = computed<SiteCapabilityRiskFlag[]>(() => {
    const laneId = this.store.activeLaneId();
    return this.store.laneRiskProfiles().get(laneId)?.siteCapabilityFlags ?? [];
  });

  flagsForStop(stopId: number): SiteCapabilityRiskFlag[] {
    return this.activeLaneSiteCapabilityFlags().filter((f) => f.stopId === stopId);
  }

  /** Блок 4: "Theta Overland Freight" at an Air Hub-style plausibility check — a minor advisory, surfaced but never silently accepted. */
  carrierModeWarning(stop: LaneStop): string | null {
    return checkCarrierModeConsistency(stop.facility, stop.type).reason;
  }

  segmentAvailableModes(precedingStopIndex: number): readonly string[] {
    const stops = this.store.activeLaneStops();
    const from = stops[precedingStopIndex];
    const to = stops[precedingStopIndex + 1];
    if (!from || !to) return [];
    return availableTransportModesForSegment(from.id, to.id);
  }

  stopComplianceCells(stop: LaneStop): ComplianceCell[] {
    const sequence = stop.complianceStopSequence;
    if (sequence === undefined || sequence === null) return [];
    return this.complianceAssessment()?.cells.filter((c) => c.stop_sequence === sequence) ?? [];
  }

  /** Narrows StopComplianceState for the template, which can't do TS discriminated-union narrowing itself inside *ngFor. */
  asAssessedCells(state: StopComplianceState): ComplianceCell[] {
    return state.kind === 'assessed' ? state.cells : [];
  }

  /**
   * A single "why is this cell showing what it's showing" descriptor for
   * a stop card, so the template doesn't have to re-derive it from four
   * different signals (complianceLaneIdKnown / complianceLoading /
   * complianceError / stop.complianceStopSequence) with nested *ngIf.
   * 'no-company' and 'no-requirements' are both legitimate "nothing to
   * show" states, distinct from an actual gap — a stop the compliance
   * flow never saw is not the same as a stop that failed a check.
   */
  stopComplianceState(stop: LaneStop): StopComplianceState {
    if (!this.complianceLaneIdKnown()) return { kind: 'not-evaluated' };
    if (this.complianceLoading()) return { kind: 'loading' };
    const error = this.complianceError();
    if (error) return { kind: 'error', message: error };
    if (stop.complianceStopSequence === undefined || stop.complianceStopSequence === null) return { kind: 'no-company' };
    const cells = this.stopComplianceCells(stop);
    if (cells.length === 0) return { kind: 'no-requirements' };
    return { kind: 'assessed', cells };
  }

  // ── Блок 3: risk explainability ─────────────────────────────────────────
  // The card's "Operational risk" chip and the Certifications section's
  // per-cert status chips both open the SAME shared risk-explanation
  // component — it never recomputes a level itself, it only renders what
  // risk-explanation.service.ts's builders returned. See that service's
  // doc comment for why this stays two clearly-labeled domains rather than
  // one blended score.
  readonly openRiskExplanation = signal<{ verdict: RiskVerdict; domainLabel: string } | null>(null);

  private stopComplianceInputFor(stop: LaneStop): StopComplianceInput {
    const state = this.stopComplianceState(stop);
    return {
      laneEvaluated: this.complianceLaneIdKnown(),
      loading: state.kind === 'loading',
      error: state.kind === 'error' ? state.message : null,
      companyLinked: state.kind === 'assessed' || state.kind === 'no-requirements',
      cells: state.kind === 'assessed' ? state.cells : [],
    };
  }

  stopOperationalVerdict(stop: LaneStop): RiskVerdict {
    const lane = this.store.activeLane();
    const requiresControlledSubstanceHandling =
      isControlledSubstanceText(lane?.title) || isControlledSubstanceText(lane?.label) || isControlledSubstanceText(lane?.summary);
    return buildStopOperationalVerdict(stop, requiresControlledSubstanceHandling);
  }

  stopComplianceVerdict(stop: LaneStop): RiskVerdict {
    return buildStopComplianceVerdict(stop, this.stopComplianceInputFor(stop));
  }

  openOperationalExplanation(stop: LaneStop): void {
    this.openRiskExplanation.set({ verdict: this.stopOperationalVerdict(stop), domainLabel: 'Operational risk' });
  }

  openComplianceExplanation(stop: LaneStop): void {
    this.openRiskExplanation.set({ verdict: this.stopComplianceVerdict(stop), domainLabel: 'Compliance risk' });
  }

  closeRiskExplanation(): void {
    this.openRiskExplanation.set(null);
  }

  onRiskExplanationNotEvaluatedAction(_item: NotEvaluatedItem): void {
    this.closeRiskExplanation();
    this.goToLaneBuilder();
  }

  goToAllLanes(): void {
    void this.router.navigate(['all-lanes']);
  }
  goToLaneBuilder(): void {
    void this.router.navigate(['lane-builder']);
  }
  goToComplianceReport(): void {
    void this.router.navigate(['compliance-report']);
  }

  selectRouteInGroup(routeId: LaneVariantId): void {
    this.store.setActiveLane(routeId);
  }

  getStopAtIndex(index: number): LaneStop | null {
    return this.store.activeLaneStops()[index] ?? null;
  }

  readonly hasImplausibleLeg = computed(() => this.store.routeMapSegments().some((seg) => seg.implausible));

  getTransportCarrierFromStop(stop: LaneStop | null): string {
    if (!stop) return '';
    const planItem = stop.planItems[0];
    if (planItem) {
      const company = getPlanItemCompany(planItem);
      if (company && company !== '4VISO Partner Network') return company;
    }
    return stop.facility;
  }
  getTransportCarrierForConnector(stopIndex: number): string {
    return this.getTransportCarrierFromStop(this.getStopAtIndex(stopIndex));
  }

  getLegReliabilityDisplay(stopIndex: number): string {
    return this.riskEngine.deriveLegReliability(this.getStopAtIndex(stopIndex));
  }
  getLegRiskScore(stopIndex: number): number {
    return this.riskEngine.deriveLegRiskScore(this.getStopAtIndex(stopIndex));
  }
  getLegRiskLabel(stopIndex: number): string {
    const stop = this.getStopAtIndex(stopIndex);
    if (!stop) return 'Low';
    return stop.riskTone === 'negative' ? 'High' : stop.riskTone === 'warning' ? 'Moderate' : 'Low';
  }

  trackById(_index: number, item: { id: number }): number {
    return item.id;
  }
  trackByIndex(index: number): number {
    return index;
  }
}
