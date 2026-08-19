import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AssessmentDiff,
  COMPLIANCE_STATUS_ICON,
  COMPLIANCE_STATUS_LABEL,
  ComplianceAssessment,
  ComplianceCell,
  ComplianceLeg,
  ComplianceLegCell,
  ComplianceRiskService,
  ComplianceStatus,
  DocumentIntegrityResult,
  ExpiringCertification,
  ExpiringOverview,
  LaneAssessmentDetail,
  LaneAssessmentSummary,
  UnknownOrNotHeldCertification,
} from '../../core/compliance-risk.service';
import { SessionStore } from '../../core/session.store';
import { formatLeadTime } from '../../core/lane-format.util';

// Блок 1 (round 2): planned_departure_date is nullable server-side and the
// builder never sends it anymore — dropped from this interface rather than
// kept as a dead/always-null field. See lane-picker-row's own removal of
// the "Departs ..." caption that used to read it.
interface BackendLane {
  id: number;
  owner_id: number;
  product_id: number | null;
}

interface MatrixColumn {
  certificationTypeId: number;
  code: string;
}

interface MatrixRow {
  stopSequence: number;
  companyName: string;
  cellsByCertType: Map<number, ComplianceCell>;
}

// A leg row for its own mini-matrix below the stop matrix — carries the
// leg's own data (carrier, mode, duration) regardless of whether any
// requirement actually applies to it, since Stage 6 wants a leg with zero
// applicable requirements shown too, not hidden.
interface LegRow {
  leg: ComplianceLeg;
  cellsByCertType: Map<number, ComplianceLegCell>;
}

const STATUS_LABEL = COMPLIANCE_STATUS_LABEL;
const STATUS_ICON = COMPLIANCE_STATUS_ICON;

// Round 4, Блок 2: merged in from the deleted standalone /expiring page —
// same four window buckets, same values, no new ones added. 'all' is not a
// fifth bucket; it means "don't filter", i.e. show every bucket the
// endpoint already returns (bounded by CERT_DIRECTORY_WINDOW_DAYS below,
// same as the old page's own default).
type ExpiryWindow = 'expired' | '0-30' | '31-60' | '61-90';
type ExpiryWindowFilter = 'all' | ExpiryWindow;

interface CertDirectoryRow extends ExpiringCertification {
  daysRemaining: number;
  window: ExpiryWindow;
}

const WINDOW_LABEL: Record<ExpiryWindow, string> = {
  expired: 'Expired',
  '0-30': '0-30 days',
  '31-60': '31-60 days',
  '61-90': '61-90 days',
};
const WINDOW_ORDER: ExpiryWindow[] = ['expired', '0-30', '31-60', '61-90'];
// Same 90-day fetch window the old /expiring page used — "all" means "all
// of what's fetched", not literally unbounded (the backend caps `days` at
// 365 regardless; 90 was already this feature's own established scope).
const CERT_DIRECTORY_WINDOW_DAYS = 90;

// Companies, certification types, and products have no owner column (see
// migrations/0002-0006) — they're a shared catalog, so the five companies
// migrations/0009-0010 seeded for compliance-demo@example.com are already
// visible to every authenticated user via GET /api/companies. "Load
// demonstration example" below builds a new lane, owned by whoever clicks
// it, that references those same shared companies/product — no backend
// change needed, and every user gets their own copy of the walkthrough
// instead of only being able to look at compliance-demo's.
//
// Блок 1 (round 2): this used to send the exact fixed calendar dates the
// seed migrations' certificates were authored against (not "today plus N
// days"), specifically so the demo showed the same five statuses no
// matter when the button was clicked. The compliance engine no longer
// accepts an arrival date at all — every date is computed server-side
// from "now" plus cumulative leg duration (see docs/COMPLIANCE_RISK.md
// in the backend repo) — so that determinism guarantee is gone: this walk-
// through's exact status mix will drift as real time passes the seed
// certificates' fixed expires_at dates. Kept anyway (still a working,
// illustrative example lane) rather than removed, since nothing else in
// this task asked for it to go away — DAY_OFFSETS below are the same
// gaps the original absolute dates had (Sep 3/10/15/20/25 2026), just
// anchored to "now" instead of to those fixed dates.
const DEMO_PRODUCT_NAME = 'Cold-chain vaccine batch (demo)';
const DEMO_STOPS: ReadonlyArray<{ companyName: string; dayOffsetFromPrevious: number }> = [
  { companyName: 'Alpha Pharma Manufacturing', dayOffsetFromPrevious: 0 },
  { companyName: 'Beta Cold Warehouse', dayOffsetFromPrevious: 7 },
  { companyName: 'Gamma Freight Carrier', dayOffsetFromPrevious: 5 },
  { companyName: 'Delta Regional Distributor', dayOffsetFromPrevious: 5 },
  { companyName: 'Epsilon Cross-Dock Hub', dayOffsetFromPrevious: 5 },
];

/**
 * Standalone compliance report screen — talks only to the new backend
 * compliance domain (GET /api/lanes, GET /api/lanes/{id}/risk-assessment).
 * Not wired into lane-workspace.store.ts or any of the existing lane
 * pages; see compliance-risk.service.ts for why these are genuinely
 * different "lanes".
 */
@Component({
  selector: 'app-compliance-report-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './compliance-report.component.html',
  styleUrls: ['./compliance-report.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComplianceReportPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly complianceRisk = inject(ComplianceRiskService);
  protected readonly session = inject(SessionStore);

  readonly statusLabel = STATUS_LABEL;
  readonly statusIcon = STATUS_ICON;
  readonly secondaryStatuses: ComplianceStatus[] = ['valid', 'expiring_soon', 'expired', 'not_held'];
  readonly formatLeadTime = formatLeadTime;

  readonly laneId = signal<number | null>(null);
  readonly lanes = signal<BackendLane[]>([]);
  readonly lanesLoading = signal(false);
  readonly lanesError = signal('');

  // ── Certificate directory (round 4, Блок 2) ─────────────────────────────
  // Merged in from the deleted standalone /expiring page: GET /api/expiring
  // fetched once for the lane-list view, bucketed client-side into
  // expired/0-30/31-60/61-90 by real days-remaining arithmetic — identical
  // logic to what that page did, just living here now.
  readonly windowOrder = WINDOW_ORDER;
  readonly windowLabel = WINDOW_LABEL;
  readonly certDirectoryLoading = signal(false);
  readonly certDirectoryError = signal('');
  private readonly certOverview = signal<ExpiringOverview | null>(null);
  readonly windowFilter = signal<ExpiryWindowFilter>('all');

  readonly certRows = computed<CertDirectoryRow[]>(() => {
    const data = this.certOverview();
    if (!data) return [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const toRow = (cert: ExpiringCertification): CertDirectoryRow => {
      const expiry = new Date(cert.expires_at + 'T00:00:00');
      const daysRemaining = Math.round((expiry.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
      const window: ExpiryWindow = daysRemaining < 0 ? 'expired' : daysRemaining <= 30 ? '0-30' : daysRemaining <= 60 ? '31-60' : '61-90';
      return { ...cert, daysRemaining, window };
    };
    return [...data.expired, ...data.expiring_soon].map(toRow).sort((a, b) => a.daysRemaining - b.daysRemaining);
  });

  readonly certRowsByWindow = computed<Record<ExpiryWindow, CertDirectoryRow[]>>(() => {
    const grouped: Record<ExpiryWindow, CertDirectoryRow[]> = { expired: [], '0-30': [], '31-60': [], '61-90': [] };
    for (const row of this.certRows()) grouped[row.window].push(row);
    return grouped;
  });

  // The window control's "count per bucket" badges always reflect every
  // bucket regardless of the current filter — only the table rows below
  // narrow down, so switching windows never hides how many are in the
  // others.
  readonly filteredWindows = computed<ExpiryWindow[]>(() => {
    const filter = this.windowFilter();
    return filter === 'all' ? this.windowOrder : [filter];
  });

  readonly unknownOrNotHeld = computed<UnknownOrNotHeldCertification[]>(() => this.certOverview()?.unknown_or_not_held ?? []);

  readonly assessment = signal<ComplianceAssessment | null>(null);
  readonly reportLoading = signal(false);
  readonly reportError = signal('');

  // ── Assessment history / snapshots (Этап 2) ─────────────────────────────
  // viewingSnapshot is null for the live view (the normal case) and holds
  // a frozen snapshot's full detail while one is open. displayedAssessment
  // is what the whole matrix/summary below actually renders from — every
  // existing computed (columns/rows/legColumns/legRows) and the template
  // read this instead of `assessment` directly, so the same rendering
  // code serves both without a parallel snapshot-only view.
  readonly laneAssessments = signal<LaneAssessmentSummary[]>([]);
  readonly assessmentsLoading = signal(false);
  readonly assessmentsError = signal('');
  readonly historyPanelOpen = signal(false);
  readonly viewingSnapshot = signal<LaneAssessmentDetail | null>(null);
  readonly snapshotLoading = signal(false);
  readonly snapshotError = signal('');
  readonly savingSnapshot = signal(false);
  readonly saveSnapshotError = signal('');

  // Блок 2 (round 3): "what changed since the previous assessment" —
  // computed against whichever snapshot in laneAssessments() was taken
  // right before the one currently being compared.
  readonly assessmentDiff = signal<AssessmentDiff | null>(null);
  readonly diffLoading = signal(false);
  readonly diffError = signal('');

  // ── CSV export (Этап 5) ──────────────────────────────────────────────
  readonly exportingCSV = signal(false);
  readonly exportError = signal('');

  readonly displayedAssessment = computed<ComplianceAssessment | null>(
    () => this.viewingSnapshot()?.payload ?? this.assessment(),
  );

  readonly loadingDemoExample = signal(false);
  readonly demoExampleError = signal('');

  readonly selectedCell = signal<ComplianceCell | null>(null);
  readonly selectedLegCell = signal<ComplianceLegCell | null>(null);
  readonly openingDocument = signal(false);
  readonly documentError = signal('');
  // Document integrity (Этап 3) — see checkIntegrity/resetIntegrityCheck.
  readonly integrityChecking = signal(false);
  readonly integrityResult = signal<DocumentIntegrityResult | null>(null);
  readonly integrityError = signal('');
  // Tracks the most recently created blob: URL so it can be revoked before
  // the next one is created (or when the panel closes) — otherwise each
  // "Open document" click leaks another blob for the tab's lifetime.
  private lastDocumentObjectUrl: string | null = null;

  // ── Attach document from a gap (feature/product-catalog, Stage 5) ──────
  // Available from either detail panel (stop or leg) when the cell's
  // status is 'unknown' or 'expired' — the two gap statuses a fresh
  // document can actually resolve. Submitting creates or updates the
  // underlying company_certifications row (status='held' — attaching a
  // real certificate is the "held" case, not a not_held statement), then
  // uploads the file, then reloads the whole report so every cell
  // recomputes in place — no page reload, no manual re-request.
  readonly attachFormOpen = signal(false);
  readonly attachSubmitting = signal(false);
  readonly attachError = signal('');
  readonly attachReferenceNumber = signal('');
  readonly attachEvidenceSource = signal('');
  readonly attachIssuedAt = signal('');
  readonly attachExpiresAt = signal('');
  private attachFile: File | null = null;
  readonly attachFileName = signal('');

  // ── Verify a claimed record (Task 4 hardening) ──────────────────────────
  // Offered when a cell reads 'unknown' specifically because it has a
  // document but no auditor sign-off yet (session.canManageCertifications()
  // gates the button; the backend enforces the same role check regardless,
  // this is a UX convenience only — see SessionStore.canManageCertifications).
  readonly verifySubmitting = signal(false);
  readonly verifyError = signal('');

  readonly columns = computed<MatrixColumn[]>(() => {
    const seen = new Map<number, MatrixColumn>();
    for (const cell of this.displayedAssessment()?.cells ?? []) {
      if (!seen.has(cell.certification_type_id)) {
        seen.set(cell.certification_type_id, { certificationTypeId: cell.certification_type_id, code: cell.certification_code });
      }
    }
    return [...seen.values()].sort((a, b) => a.code.localeCompare(b.code));
  });

  readonly rows = computed<MatrixRow[]>(() => {
    const byStop = new Map<number, MatrixRow>();
    for (const cell of this.displayedAssessment()?.cells ?? []) {
      let row = byStop.get(cell.stop_sequence);
      if (!row) {
        row = { stopSequence: cell.stop_sequence, companyName: cell.company_name, cellsByCertType: new Map() };
        byStop.set(cell.stop_sequence, row);
      }
      row.cellsByCertType.set(cell.certification_type_id, cell);
    }
    return [...byStop.values()].sort((a, b) => a.stopSequence - b.stopSequence);
  });

  // Legs section (feature/carrier-compliance, Stage 6) — a separate
  // mini-matrix below the stop one, since a leg's required certifications
  // (e.g. an air-only one) are frequently a different set from the stops'.
  readonly legColumns = computed<MatrixColumn[]>(() => {
    const seen = new Map<number, MatrixColumn>();
    for (const cell of this.displayedAssessment()?.leg_cells ?? []) {
      if (!seen.has(cell.certification_type_id)) {
        seen.set(cell.certification_type_id, { certificationTypeId: cell.certification_type_id, code: cell.certification_code });
      }
    }
    return [...seen.values()].sort((a, b) => a.code.localeCompare(b.code));
  });

  readonly legRows = computed<LegRow[]>(() => {
    const byLeg = new Map<number, LegRow>();
    for (const leg of this.displayedAssessment()?.legs ?? []) {
      byLeg.set(leg.sequence, { leg, cellsByCertType: new Map() });
    }
    for (const cell of this.displayedAssessment()?.leg_cells ?? []) {
      const row = byLeg.get(cell.leg_sequence);
      if (row) row.cellsByCertType.set(cell.certification_type_id, cell);
    }
    return [...byLeg.values()].sort((a, b) => a.leg.sequence - b.leg.sequence);
  });

  constructor() {
    this.route.paramMap.subscribe((params) => {
      const idParam = params.get('laneId');
      if (idParam) {
        const id = Number(idParam);
        this.laneId.set(id);
        this.viewingSnapshot.set(null);
        void this.loadReport(id);
        void this.loadLaneAssessments(id);
      } else {
        this.laneId.set(null);
        void this.loadLaneList();
        void this.loadCertDirectory();
      }
    });
    // Round 4, Блок 2: the sidebar's "What's Expiring" badge (still
    // rendered by shell.component.ts, unchanged) now links here with
    // ?window=0-30 instead of navigating to the deleted /expiring page.
    // Must be a live subscription, not a one-time snapshot read: this page
    // is already open (laneId === null) when that link is clicked from the
    // sidebar most of the time, and Angular reuses the existing component
    // instance for a same-route, query-params-only navigation — the
    // constructor does not re-run, only this subscription fires again.
    this.route.queryParamMap.subscribe((params) => {
      const requestedWindow = params.get('window');
      if (requestedWindow === 'expired' || requestedWindow === '0-30' || requestedWindow === '31-60' || requestedWindow === '61-90') {
        this.windowFilter.set(requestedWindow);
      }
    });
  }

  setWindowFilter(filter: ExpiryWindowFilter): void {
    this.windowFilter.set(filter);
  }

  async loadCertDirectory(): Promise<void> {
    this.certDirectoryLoading.set(true);
    this.certDirectoryError.set('');
    try {
      const overview = await this.complianceRisk.getExpiringOverview(CERT_DIRECTORY_WINDOW_DAYS);
      this.certOverview.set(overview);
    } catch {
      this.certDirectoryError.set('Could not load the certificate directory — is the backend running?');
    } finally {
      this.certDirectoryLoading.set(false);
    }
  }

  async loadLaneList(): Promise<void> {
    this.lanesLoading.set(true);
    this.lanesError.set('');
    try {
      const lanes = await firstValueFrom(this.http.get<BackendLane[]>(`${environment.apiUrl}/api/lanes`));
      this.lanes.set(lanes);
    } catch {
      this.lanesError.set('Could not load lanes. Is the backend running?');
    } finally {
      this.lanesLoading.set(false);
    }
  }

  async loadReport(laneId: number): Promise<void> {
    this.reportLoading.set(true);
    this.reportError.set('');
    this.assessment.set(null);
    try {
      const result = await this.complianceRisk.getLaneRiskAssessment(laneId);
      this.assessment.set(result);
    } catch {
      this.reportError.set('Could not load the compliance report for this lane.');
    } finally {
      this.reportLoading.set(false);
    }
  }

  async loadLaneAssessments(laneId: number): Promise<void> {
    this.assessmentsLoading.set(true);
    this.assessmentsError.set('');
    try {
      const result = await this.complianceRisk.listLaneAssessments(laneId);
      this.laneAssessments.set(result);
    } catch {
      this.assessmentsError.set('Could not load snapshot history.');
    } finally {
      this.assessmentsLoading.set(false);
    }
  }

  toggleHistoryPanel(): void {
    this.historyPanelOpen.update((v) => !v);
  }

  async saveSnapshot(): Promise<void> {
    const laneId = this.laneId();
    if (laneId === null) return;
    this.savingSnapshot.set(true);
    this.saveSnapshotError.set('');
    try {
      // Блок 2 item 3/7: "two assessments in a row create two history
      // entries, and a comparison opens" — the list BEFORE this save is
      // exactly the set of candidates the new snapshot can be diffed
      // against, so capture it first.
      const previousMostRecent = this.laneAssessments()[0] ?? null;
      const created = await this.complianceRisk.createLaneAssessment(laneId);
      await this.loadLaneAssessments(laneId);
      if (previousMostRecent) {
        await this.loadDiff(created.id, previousMostRecent.id);
      } else {
        this.assessmentDiff.set(null);
      }
    } catch {
      this.saveSnapshotError.set('Could not save a snapshot — is the backend running?');
    } finally {
      this.savingSnapshot.set(false);
    }
  }

  async viewSnapshot(id: number): Promise<void> {
    this.snapshotLoading.set(true);
    this.snapshotError.set('');
    this.assessmentDiff.set(null);
    try {
      const detail = await this.complianceRisk.getAssessment(id);
      this.viewingSnapshot.set(detail);
      this.historyPanelOpen.set(false);
      this.closeDetail();
      const list = this.laneAssessments();
      const idx = list.findIndex((s) => s.id === id);
      const previous = idx >= 0 ? list[idx + 1] : undefined; // list is newest-first, so idx+1 is the one taken just before this
      if (previous) await this.loadDiff(id, previous.id);
    } catch {
      this.snapshotError.set('Could not load this snapshot.');
    } finally {
      this.snapshotLoading.set(false);
    }
  }

  private async loadDiff(id: number, against: number): Promise<void> {
    this.diffLoading.set(true);
    this.diffError.set('');
    try {
      const diff = await this.complianceRisk.getAssessmentDiff(id, against);
      this.assessmentDiff.set(diff);
    } catch {
      this.diffError.set('Could not load the comparison.');
    } finally {
      this.diffLoading.set(false);
    }
  }

  closeDiff(): void {
    this.assessmentDiff.set(null);
    this.diffError.set('');
  }

  backToLiveView(): void {
    this.viewingSnapshot.set(null);
    this.assessmentDiff.set(null);
  }

  // Exports whichever view is currently showing — the live report, or the
  // open snapshot's own frozen payload — so the downloaded file always
  // matches what's on screen.
  async exportCSV(): Promise<void> {
    const snapshot = this.viewingSnapshot();
    const laneId = this.laneId();
    if (snapshot === null && laneId === null) return;

    this.exportingCSV.set(true);
    this.exportError.set('');
    try {
      const blob = snapshot !== null
        ? await this.complianceRisk.downloadAssessmentCSV(snapshot.id)
        : await this.complianceRisk.downloadRiskAssessmentCSV(laneId!);
      const filename = snapshot !== null ? `assessment-${snapshot.id}.csv` : `lane-${laneId}-risk-assessment.csv`;
      this.triggerDownload(blob, filename);
    } catch {
      this.exportError.set('Could not export CSV — is the backend running?');
    } finally {
      this.exportingCSV.set(false);
    }
  }

  private triggerDownload(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  openLane(id: number): void {
    void this.router.navigate(['compliance-report', id]);
  }

  async loadDemoExample(): Promise<void> {
    this.loadingDemoExample.set(true);
    this.demoExampleError.set('');
    try {
      const [companies, products] = await Promise.all([
        this.complianceRisk.listCompanies(),
        this.complianceRisk.listProducts(),
      ]);

      const product = products.find((p) => p.name === DEMO_PRODUCT_NAME);
      if (!product) {
        this.demoExampleError.set('Demo product not found on the backend — the seed migrations may not have run.');
        return;
      }

      const lane = await this.complianceRisk.createLane({ productId: product.id });

      // Блок 1 (round 2): stops carry no date of their own anymore — the
      // day gaps between them become leg durations instead, so the engine
      // can compute each stop's ETA itself (origin = now, then + each
      // leg's duration in sequence).
      let sequence = 1;
      let legSequence = 1;
      let previousSequence: number | null = null;
      for (const stop of DEMO_STOPS) {
        const company = companies.find((c) => c.name === stop.companyName);
        if (!company) continue; // seed data incomplete — skip rather than fail the whole walkthrough
        const thisSequence = sequence++;
        await this.complianceRisk.createLaneStop(lane.id, { sequence: thisSequence, companyId: company.id, expectedArrival: null });
        if (previousSequence !== null) {
          await this.complianceRisk.createLaneLeg(lane.id, {
            sequence: legSequence++,
            fromStopSequence: previousSequence,
            toStopSequence: thisSequence,
            carrierCompanyId: null,
            transportMode: 'Air Hub',
            expectedDurationHours: stop.dayOffsetFromPrevious * 24,
            expectedArrival: null,
          });
        }
        previousSequence = thisSequence;
      }

      void this.router.navigate(['compliance-report', lane.id]);
    } catch {
      this.demoExampleError.set('Could not load the demonstration example. Is the backend running?');
    } finally {
      this.loadingDemoExample.set(false);
    }
  }

  cellFor(row: MatrixRow, column: MatrixColumn): ComplianceCell | undefined {
    return row.cellsByCertType.get(column.certificationTypeId);
  }

  legCellFor(row: LegRow, column: MatrixColumn): ComplianceLegCell | undefined {
    return row.cellsByCertType.get(column.certificationTypeId);
  }

  selectCell(cell: ComplianceCell): void {
    this.documentError.set('');
    this.resetIntegrityCheck();
    this.selectedLegCell.set(null);
    this.selectedCell.set(cell);
    this.closeAttachForm();
  }

  selectLegCell(cell: ComplianceLegCell): void {
    this.documentError.set('');
    this.resetIntegrityCheck();
    this.selectedCell.set(null);
    this.selectedLegCell.set(cell);
    this.closeAttachForm();
  }

  closeDetail(): void {
    this.selectedCell.set(null);
    this.selectedLegCell.set(null);
    this.documentError.set('');
    this.resetIntegrityCheck();
    this.closeAttachForm();
  }

  async openDocument(cell: ComplianceCell): Promise<void> {
    await this.openDocumentById(cell.company_certification_id);
  }

  async openLegDocument(cell: ComplianceLegCell): Promise<void> {
    await this.openDocumentById(cell.company_certification_id);
  }

  // ── Document integrity (Этап 3) — checked on click, never automatically.
  // Scoped to whichever detail panel is currently open; reset whenever the
  // selection changes so a stale result from a different cell's document
  // can never be shown against the wrong one.
  private resetIntegrityCheck(): void {
    this.integrityChecking.set(false);
    this.integrityResult.set(null);
    this.integrityError.set('');
  }

  async checkIntegrity(companyCertificationId: number | null): Promise<void> {
    if (companyCertificationId === null) return;
    this.integrityChecking.set(true);
    this.integrityResult.set(null);
    this.integrityError.set('');
    try {
      const result = await this.complianceRisk.checkDocumentIntegrity(companyCertificationId);
      this.integrityResult.set(result);
    } catch {
      this.integrityError.set('Could not check document integrity — is the backend running?');
    } finally {
      this.integrityChecking.set(false);
    }
  }

  private async openDocumentById(companyCertificationId: number | null): Promise<void> {
    if (companyCertificationId === null) {
      return;
    }
    this.openingDocument.set(true);
    this.documentError.set('');
    try {
      const url = await this.complianceRisk.getCertificationDocumentUrl(companyCertificationId);
      if (this.lastDocumentObjectUrl) {
        URL.revokeObjectURL(this.lastDocumentObjectUrl);
      }
      this.lastDocumentObjectUrl = url;
      window.open(url, '_blank', 'noopener');
    } catch {
      this.documentError.set('Could not load the document. It may not have been uploaded, or the backend is unreachable.');
    } finally {
      this.openingDocument.set(false);
    }
  }

  // A frozen snapshot (Этап 2) is read-only by definition — editing
  // evidence from inside one wouldn't even mean anything ("attach a
  // document to what this record looked like six weeks ago"?), so every
  // write action here — attach, verify — is gated on this too, not just
  // on cell status/role.
  canAttachDocument(status: ComplianceStatus): boolean {
    return !this.viewingSnapshot() && (status === 'unknown' || status === 'expired');
  }

  openAttachForm(): void {
    this.attachFormOpen.set(true);
    this.attachError.set('');
    this.attachReferenceNumber.set('');
    this.attachEvidenceSource.set('');
    this.attachIssuedAt.set('');
    this.attachExpiresAt.set('');
    this.attachFile = null;
    this.attachFileName.set('');
  }

  closeAttachForm(): void {
    this.attachFormOpen.set(false);
    this.attachError.set('');
  }

  onAttachFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.attachFile = file;
    this.attachFileName.set(file?.name ?? '');
  }

  /**
   * Resolves the (companyId, certificationTypeId, existing-row-id-or-null)
   * triple for whichever detail panel is currently open — a stop cell's
   * company_id, or a leg cell's carrier_company_id. A leg with no carrier
   * assigned has nothing to attach a certification to (there's no company
   * on either end of that gap yet), so that case returns null rather than
   * pretending an id exists.
   */
  private attachTarget(): { companyId: number; certificationTypeId: number; certificationId: number | null } | null {
    const cell = this.selectedCell();
    if (cell) {
      return { companyId: cell.company_id, certificationTypeId: cell.certification_type_id, certificationId: cell.company_certification_id };
    }
    const legCell = this.selectedLegCell();
    if (legCell && legCell.carrier_company_id !== null) {
      return { companyId: legCell.carrier_company_id, certificationTypeId: legCell.certification_type_id, certificationId: legCell.company_certification_id };
    }
    return null;
  }

  async submitAttachDocument(): Promise<void> {
    const target = this.attachTarget();
    if (!target) {
      this.attachError.set('No carrier is assigned to this leg — assign one before attaching a document.');
      return;
    }
    if (!this.attachFile) {
      this.attachError.set('Choose a PDF file first.');
      return;
    }
    // "срок окончания раньше даты выдачи" must be rejected client-side —
    // but an expiry that's already in the past is explicitly NOT an
    // error per the task (the record is created and immediately reads as
    // expired, which is the honest result, not a failure).
    if (this.attachIssuedAt() && this.attachExpiresAt() && this.attachExpiresAt() < this.attachIssuedAt()) {
      this.attachError.set('Expiry date cannot be before the issue date.');
      return;
    }

    this.attachSubmitting.set(true);
    this.attachError.set('');
    try {
      const payload = {
        companyId: target.companyId,
        certificationTypeId: target.certificationTypeId,
        status: 'held' as const,
        issuedAt: this.attachIssuedAt() || null,
        expiresAt: this.attachExpiresAt() || null,
        referenceNumber: this.attachReferenceNumber(),
        evidenceSource: this.attachEvidenceSource(),
      };

      let certificationId = target.certificationId;
      if (certificationId === null) {
        const created = await this.complianceRisk.createCompanyCertification(payload);
        certificationId = created.id;
      } else {
        await this.complianceRisk.updateCompanyCertification(certificationId, payload);
      }

      await this.complianceRisk.uploadCertificationDocument(certificationId, this.attachFile);

      this.closeAttachForm();
      this.closeDetail();
      const laneId = this.laneId();
      if (laneId !== null) {
        await this.loadReport(laneId);
      }
    } catch {
      this.attachError.set('Could not attach the document — check it is a PDF under 10 MB and try again.');
    } finally {
      this.attachSubmitting.set(false);
    }
  }

  // companyCertificationId is null for a cell with no record at all (the
  // "nobody has checked yet" case) — the Verify button is only ever shown
  // once a document has been attached, but the null check stays here as a
  // guard against calling the endpoint with nothing to verify.
  async verifyCertification(companyCertificationId: number | null): Promise<void> {
    if (companyCertificationId === null) {
      return;
    }
    this.verifySubmitting.set(true);
    this.verifyError.set('');
    try {
      await this.complianceRisk.verifyCompanyCertification(companyCertificationId);
      this.closeDetail();
      const laneId = this.laneId();
      if (laneId !== null) {
        await this.loadReport(laneId);
      }
    } catch {
      this.verifyError.set('Could not verify this record — it may already be verified, or the backend is unreachable.');
    } finally {
      this.verifySubmitting.set(false);
    }
  }
}
