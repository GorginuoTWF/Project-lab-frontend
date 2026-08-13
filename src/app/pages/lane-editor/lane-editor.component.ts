import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  buildScheduleEntries,
  createLaneStopDraft,
  formatDateTimeDisplay,
  getPlanItemCertification,
  getPlanItemCompany,
  getPlanItemMode,
  getTransportModeIconType,
  getTransportModeLabel,
  parseDurationHrs,
} from '../../core/lane-format.util';
import { LaneWorkspaceStore } from '../../core/lane-workspace.store';
import { LaneStop, LaneStopDraft, LaneVariantId } from '../../core/models';
import { SupplyChainMapComponent } from '../../shared/supply-chain-map/supply-chain-map.component';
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
  imports: [CommonModule, FormsModule, SupplyChainMapComponent, TransportIconComponent],
  templateUrl: './lane-editor.component.html',
  styleUrls: ['./lane-editor.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaneEditorPageComponent {
  protected readonly store = inject(LaneWorkspaceStore);

  readonly transportModeOptions: readonly string[] = ['Air Hub', 'Transit Hub', 'Ground/Reefer', 'Direct Charter', 'Final Mile Van', 'Rail Transport', 'Sea Freight', 'Warehouse Transfer'];
  readonly laneRiskOptions = ['Risk Low', 'Risk Moderate', 'Risk High', 'Watch Required'] as const;
  readonly temperatureOptions = ['2C - 8C (Cold Chain)', '15C - 25C (Ambient)', '-20C Frozen'] as const;
  readonly priorityOptions = ['High', 'Normal', 'Low'] as const;
  readonly laneStatusOptions = ['Active', 'Contingency', 'Draft', 'Archived'] as const;

  readonly editorProps = signal<EditorProps>({ label: '', priority: 'Normal', laneStatus: 'Active', summary: '' });
  readonly editorDepartureDate = signal('');
  readonly editorDepartureTime = signal('');
  readonly stopFormOpen = signal(false);
  readonly editingStopId = signal<number | null>(null);
  stopDraft: LaneStopDraft = createLaneStopDraft(undefined, this.store.routeConfig().temperature);

  readonly departureMinDate = computed(() => new Date().toISOString().slice(0, 10));
  readonly editorMinTime = computed(() => {
    if (this.editorDepartureDate() !== this.departureMinDate()) return '00:00';
    const n = new Date();
    return `${n.getHours().toString().padStart(2, '0')}:${n.getMinutes().toString().padStart(2, '0')}`;
  });

  readonly editorArrivalTimes = computed<string[]>(() => {
    const d = this.editorDepartureDate();
    const t = this.editorDepartureTime();
    const stops = this.store.activeLaneStops();
    if (!d || !t) return stops.map(() => '');
    const [y, mo, day] = d.split('-').map(Number);
    const [h, m] = t.split(':').map(Number);
    let cur = new Date(y, mo - 1, day, h, m);
    return stops.map((stop, i) => {
      if (i === 0) return formatDateTimeDisplay(cur);
      const hrs = parseDurationHrs(stop.leadTime);
      if (hrs === null || hrs <= 0) return '';
      cur = new Date(cur.getTime() + hrs * 3600000);
      return formatDateTimeDisplay(cur);
    });
  });

  readonly scheduleEntries = computed(() => buildScheduleEntries(this.store.activeLaneStops()));

  constructor() {
    this.loadEditorProps();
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
