import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ComplianceAssessment,
  ComplianceCell,
  ComplianceRiskService,
  ComplianceStatus,
} from '../../core/compliance-risk.service';

interface BackendLane {
  id: number;
  owner_id: number;
  product_id: number | null;
  planned_departure_date: string;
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

const STATUS_LABEL: Record<ComplianceStatus, string> = {
  valid: 'Valid',
  expiring_soon: 'Expiring soon',
  expired: 'Expired',
  not_held: 'Not held',
  unknown: 'Unknown',
};

// Deliberately not a color-only encoding — unknown vs expired must read
// as different even without color (accessibility, and the task's own
// explicit requirement that they never look like "the same red").
const STATUS_ICON: Record<ComplianceStatus, string> = {
  valid: '✓',
  expiring_soon: '⏱',
  expired: '✕',
  not_held: '⊘',
  unknown: '?',
};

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
  imports: [CommonModule, RouterLink],
  templateUrl: './compliance-report.component.html',
  styleUrls: ['./compliance-report.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComplianceReportPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly complianceRisk = inject(ComplianceRiskService);

  readonly statusLabel = STATUS_LABEL;
  readonly statusIcon = STATUS_ICON;
  readonly secondaryStatuses: ComplianceStatus[] = ['valid', 'expiring_soon', 'expired', 'not_held'];

  readonly laneId = signal<number | null>(null);
  readonly lanes = signal<BackendLane[]>([]);
  readonly lanesLoading = signal(false);
  readonly lanesError = signal('');

  readonly assessment = signal<ComplianceAssessment | null>(null);
  readonly reportLoading = signal(false);
  readonly reportError = signal('');

  readonly columns = computed<MatrixColumn[]>(() => {
    const seen = new Map<number, MatrixColumn>();
    for (const cell of this.assessment()?.cells ?? []) {
      if (!seen.has(cell.certification_type_id)) {
        seen.set(cell.certification_type_id, { certificationTypeId: cell.certification_type_id, code: cell.certification_code });
      }
    }
    return [...seen.values()].sort((a, b) => a.code.localeCompare(b.code));
  });

  readonly rows = computed<MatrixRow[]>(() => {
    const byStop = new Map<number, MatrixRow>();
    for (const cell of this.assessment()?.cells ?? []) {
      let row = byStop.get(cell.stop_sequence);
      if (!row) {
        row = { stopSequence: cell.stop_sequence, companyName: cell.company_name, cellsByCertType: new Map() };
        byStop.set(cell.stop_sequence, row);
      }
      row.cellsByCertType.set(cell.certification_type_id, cell);
    }
    return [...byStop.values()].sort((a, b) => a.stopSequence - b.stopSequence);
  });

  constructor() {
    this.route.paramMap.subscribe((params) => {
      const idParam = params.get('laneId');
      if (idParam) {
        const id = Number(idParam);
        this.laneId.set(id);
        void this.loadReport(id);
      } else {
        this.laneId.set(null);
        void this.loadLaneList();
      }
    });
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

  openLane(id: number): void {
    void this.router.navigate(['compliance-report', id]);
  }

  cellFor(row: MatrixRow, column: MatrixColumn): ComplianceCell | undefined {
    return row.cellsByCertType.get(column.certificationTypeId);
  }
}
