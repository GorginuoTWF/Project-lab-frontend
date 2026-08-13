import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

/**
 * COMPLIANCE risk — a distinct measure from the existing operational risk
 * in `risk-engine.service.ts` (route/transport factors, purely client-
 * side). This one answers "does every company on this lane actually hold
 * the certifications the product requires, and are they still valid when
 * the shipment gets there" — computed server-side from real confirmation
 * records, not inferred from route shape. Never merge the two into one
 * number; see the doc comment atop RiskEngineService.
 *
 * This talks to a completely separate backend domain (Postgres
 * `lanes`/`lane_stops`/`company_certifications`, ids are numbers) from
 * the frontend's own localStorage `LaneVariant` model
 * (`lane-workspace.store.ts`, ids are strings like "main"/"custom-...").
 * The two are not the same "lane" and are not linked.
 */

export type ComplianceStatus = 'valid' | 'expiring_soon' | 'expired' | 'not_held' | 'unknown';

export interface ComplianceCell {
  stop_sequence: number;
  company_id: number;
  company_name: string;
  certification_type_id: number;
  certification_code: string;
  status: ComplianceStatus;
  reason: string;
  expires_at: string | null;
  evidence_source: string;
  assessed_against: string;
  approximate: boolean;
}

export interface ComplianceSummary {
  count_by_status: Partial<Record<ComplianceStatus, number>>;
  worst_stop_sequence: number | null;
  worst_status: ComplianceStatus;
  unknown_count: number;
  total_cells: number;
}

export interface ComplianceAssessment {
  lane_id: number;
  product_id: number | null;
  expiring_soon_window_days: number;
  cells: ComplianceCell[];
  summary: ComplianceSummary;
}

// Shared across every place a compliance status gets rendered (the report
// matrix, the lane builder's readout, the lane-stop indicators) so the
// wording and iconography can't drift between them.
export const COMPLIANCE_STATUS_LABEL: Record<ComplianceStatus, string> = {
  valid: 'Valid',
  expiring_soon: 'Expiring soon',
  expired: 'Expired',
  not_held: 'Not held',
  unknown: 'Unknown',
};

// Never color alone — unknown vs expired must read as different even
// without color.
export const COMPLIANCE_STATUS_ICON: Record<ComplianceStatus, string> = {
  valid: '✓',
  expiring_soon: '⏱',
  expired: '✕',
  not_held: '⊘',
  unknown: '?',
};

@Injectable({ providedIn: 'root' })
export class ComplianceRiskService {
  private readonly http = inject(HttpClient);

  getLaneRiskAssessment(laneId: number, windowDays?: number): Promise<ComplianceAssessment> {
    const query = windowDays !== undefined ? `?window_days=${windowDays}` : '';
    return firstValueFrom(
      this.http.get<ComplianceAssessment>(`${environment.apiUrl}/api/lanes/${laneId}/risk-assessment${query}`),
    );
  }
}
