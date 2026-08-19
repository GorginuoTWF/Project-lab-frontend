import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  buildScheduleEntries,
  createLaneStopDraft,
  formatLeadTime,
  getPlanItemCertification,
  getPlanItemCompany,
  getPlanItemMode,
  getTransportModeIconType,
  getTransportModeLabel,
  parseDurationHrs,
} from '../../core/lane-format.util';
import { LaneWorkspaceStore } from '../../core/lane-workspace.store';
import { LaneStop, LaneStopDraft, LaneVariantId, RiskVerdict } from '../../core/models';
import { BackendCompany, ComplianceRiskService } from '../../core/compliance-risk.service';
import { buildStopOperationalVerdict } from '../../core/risk-explanation.service';
import { isControlledSubstanceText } from '../../core/site-attributes.util';
import { SupplyChainMapComponent } from '../../shared/supply-chain-map/supply-chain-map.component';
import { RiskExplanationComponent } from '../../shared/risk-explanation/risk-explanation.component';
import { TransportIconComponent } from '../../shared/transport-icon/transport-icon.component';

interface EditorProps {
  label: string;
  priority: string;
  laneStatus: string;
  summary: string;
}

@Component({
  selector: 'app-lane-editor-page',
  standalone: true,
  imports: [CommonModule, FormsModule, SupplyChainMapComponent, TransportIconComponent, RiskExplanationComponent],
  templateUrl: './lane-editor.component.html',
  styleUrls: ['./lane-editor.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaneEditorPageComponent {
  protected readonly store = inject(LaneWorkspaceStore);
  private readonly complianceRisk = inject(ComplianceRiskService);

  readonly transportModeOptions: readonly string[] = ['Air Hub', 'Transit Hub', 'Ground/Reefer', 'Direct Charter', 'Final Mile Van', 'Rail Transport', 'Sea Freight', 'Warehouse Transfer'];
  readonly laneRiskOptions = ['Risk Low', 'Risk Moderate', 'Risk High', 'Watch Required'] as const;
  readonly temperatureOptions = ['2C - 8C (Cold Chain)', '15C - 25C (Ambient)', '-20C Frozen'] as const;
  readonly priorityOptions = ['High', 'Normal', 'Low'] as const;
  readonly laneStatusOptions = ['Active', 'Contingency', 'Draft', 'Archived'] as const;

  readonly editorProps = signal<EditorProps>({ label: '', priority: 'Normal', laneStatus: 'Active', summary: '' });
  readonly stopFormOpen = signal(false);
  readonly editingStopId = signal<number | null>(null);
  stopDraft: LaneStopDraft = createLaneStopDraft(undefined, this.store.routeConfig().temperature);

  // Carrier picker (feature/carrier-compliance, Stage 2) — same
  // shared companies catalog and role filter as lane-builder.component.ts.
  private readonly complianceCompanies = signal<BackendCompany[]>([]);
  readonly complianceCarrierCompanies = computed(() => this.complianceCompanies().filter((c) => c.role === 'carrier'));

  // Блок 1 (round 2): no departure date is collected anymore — this
  // preview anchors on "now" instead of a user-typed date (same change as
  // lane-builder.component.ts's builderArrivalDates). Estimated only;
  // this page edits the frontend's own local LaneVariant model and never
  // talks to the backend compliance engine at all.
  readonly editorArrivalDates = computed<string[]>(() => {
    const now = new Date().toISOString().slice(0, 10);
    const stops = this.store.activeLaneStops();
    let cumulativeHours = 0;
    let broken = false;
    return stops.map((stop, i) => {
      if (i === 0) return now;
      if (broken) return '';
      const hrs = parseDurationHrs(stop.leadTime);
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

  readonly scheduleEntries = computed(() => buildScheduleEntries(this.store.activeLaneStops()));

  // Блок 4 (round 2): the stop card's risk chip used to render stop.riskTag
  // as plain text with no way to see why — same shared risk-explanation
  // panel lane-overview.component.ts uses, wired the same way (operational
  // domain only; this page has no compliance-cell fetch, so there is no
  // compliance verdict to build here).
  readonly openRiskExplanation = signal<{ verdict: RiskVerdict; domainLabel: string } | null>(null);

  stopOperationalVerdict(stop: LaneStop): RiskVerdict {
    const lane = this.store.activeLane();
    const requiresControlledSubstanceHandling =
      isControlledSubstanceText(lane?.title) || isControlledSubstanceText(lane?.label) || isControlledSubstanceText(lane?.summary);
    return buildStopOperationalVerdict(stop, requiresControlledSubstanceHandling);
  }

  openOperationalExplanation(stop: LaneStop): void {
    this.openRiskExplanation.set({ verdict: this.stopOperationalVerdict(stop), domainLabel: 'Operational risk' });
  }

  closeRiskExplanation(): void {
    this.openRiskExplanation.set(null);
  }

  constructor() {
    this.loadEditorProps();
    void this.complianceRisk.listCompanies().then((c) => this.complianceCompanies.set(c)).catch(() => {});
  }

  isKnownCarrierName(name: string): boolean {
    return this.complianceCarrierCompanies().some((c) => c.name === name);
  }

  selectLaneForEditing(laneId: LaneVariantId): void {
    this.store.setActiveLane(laneId);
    this.loadEditorProps();
  }

  loadEditorProps(): void {
    const lane = this.store.activeLane();
    if (lane) {
      this.editorProps.set({ label: lane.label, priority: lane.priority ?? 'Normal', laneStatus: lane.laneStatus ?? 'Active', summary: lane.summary });
    }
  }

  saveEditorProps(): void {
    this.store.saveEditorProps(this.editorProps());
  }

  patchEditorProps(patch: Partial<EditorProps>): void {
    this.editorProps.update((props) => ({ ...props, ...patch }));
  }

  beginAddStop(): void {
    this.editingStopId.set(null);
    this.stopDraft = createLaneStopDraft(undefined, this.store.routeConfig().temperature);
    this.stopFormOpen.set(true);
  }

  editStop(stop: LaneStop): void {
    this.editingStopId.set(stop.id);
    this.stopDraft = createLaneStopDraft(stop, this.store.routeConfig().temperature);
    this.stopFormOpen.set(true);
  }

  cancelStopForm(): void {
    this.stopFormOpen.set(false);
    this.editingStopId.set(null);
  }

  saveStop(): void {
    const ok = this.store.saveStop(this.stopDraft, this.editingStopId());
    if (ok) {
      this.stopFormOpen.set(false);
      this.editingStopId.set(null);
      this.stopDraft = createLaneStopDraft(undefined, this.store.routeConfig().temperature);
    }
  }

  deleteStop(id: number): void {
    this.store.deleteStop(id);
    if (this.editingStopId() === id) this.cancelStopForm();
  }

  togglePlan(id: number): void {
    this.store.togglePlan(id);
  }
  isPlanExpanded(id: number): boolean {
    return this.store.isPlanExpanded(id);
  }
  getPlanToggleLabel(stop: LaneStop): string {
    return this.isPlanExpanded(stop.id) ? `Hide alternatives (${stop.planItems.length})` : `View alternatives (${stop.planItems.length})`;
  }

  getFilteredStopAtIndex(index: number): LaneStop | null {
    return this.store.filteredLaneStops()[index] ?? null;
  }
  getTransportCarrierFromStop(stop: LaneStop | null): string {
    if (!stop) return '';
    const planItem = stop.planItems[0];
    if (planItem) {
      const company = getPlanItemCompany(planItem);
      if (company && company !== '4VISO Partner Network') return company;
    }
    return stop.facility;
  }

  readonly getTransportModeIconType = getTransportModeIconType;
  readonly getTransportModeLabel = getTransportModeLabel;
  readonly formatLeadTime = formatLeadTime;
  readonly getPlanItemCompany = getPlanItemCompany;
  readonly getPlanItemMode = getPlanItemMode;
  readonly getPlanItemCertification = getPlanItemCertification;

  trackById(_index: number, item: { id: number }): number {
    return item.id;
  }
  trackByIndex(index: number): number {
    return index;
  }
}
