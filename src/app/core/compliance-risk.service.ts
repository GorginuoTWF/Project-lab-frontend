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
  certification_name: string;
  issuing_body: string;
  status: ComplianceStatus;
  reason: string;
  issued_at: string | null;
  expires_at: string | null;
  evidence_source: string;
  assessed_against: string;
  approximate: boolean;

  // Detail-panel fields (see compliance-report.component.ts): all null/false
  // together exactly when status is 'unknown' — there is no
  // company_certifications row at all for this pair, so there is nothing
  // to look up or open.
  company_certification_id: number | null;
  reference_number: string | null;
  has_document: boolean;
  document_sha256: string | null;
  document_size_bytes: number | null;
  // Task 4 hardening: tells the detail panel WHY a held-with-a-document
  // record can still read as 'unknown' — it hasn't been signed off by an
  // auditor_qa/admin yet. See compliance/engine.go's document+verification
  // gate.
  verified: boolean;
  verified_at: string | null;
  // Blok 1 (round 3): "what would unblock this" — other companies in the
  // same city that hold this exact certification type valid/expiring_soon
  // right now (remediation.go). null = not applicable (this cell isn't
  // not_held/expired); [] = searched, found nobody; non-empty = real
  // candidates. See risk_assessment.go's own comment on why this field
  // deliberately isn't marked optional/omitempty on the Go side.
  remediation: RemediationCandidate[] | null;
}

// Blok 1 (round 3): a real alternative company for a not_held/expired cell
// — see remediation.go for the exact matching/ranking rules. storage_type
// is informational context, not a filter (no backend concept of "required
// handling regime" exists to filter against — see migrations/0024's own
// comment).
export interface RemediationCandidate {
  company_id: number;
  company_name: string;
  city: string;
  storage_type: string | null;
  rank_tier: 'valid_with_document' | 'expiring_soon';
  reason: string;
}

// One lane_legs row on its own (feature/carrier-compliance) — separate
// from ComplianceLegCell since a leg can have zero applicable
// requirements (e.g. no leg-scoped requirement matches its transport
// mode) and still needs to show up between its two stops with its
// carrier and mode.
// expected_duration_hours is nullable (Блок 1, round 2) — "not set" is
// distinguishable from an explicit 0 hours; a null here means every stop
// after this leg couldn't get a computed ETA either. This wire shape
// (risk_assessment.go's riskAssessmentLeg) no longer carries
// expected_arrival at all — the backend computes it, it doesn't store it.
export interface ComplianceLeg {
  sequence: number;
  from_stop_sequence: number;
  to_stop_sequence: number;
  carrier_company_id: number | null;
  carrier_company_name: string | null;
  transport_mode: string;
  expected_duration_hours: number | null;
}

// Mirrors ComplianceCell for a (leg x requirement) pair.
export interface ComplianceLegCell {
  leg_sequence: number;
  carrier_company_id: number | null;
  carrier_company_name: string | null;
  certification_type_id: number;
  certification_code: string;
  certification_name: string;
  issuing_body: string;
  status: ComplianceStatus;
  reason: string;
  expires_at: string | null;
  evidence_source: string;
  assessed_against: string;
  approximate: boolean;

  company_certification_id: number | null;
  reference_number: string | null;
  has_document: boolean;
  document_sha256: string | null;
  document_size_bytes: number | null;
  // Task 4 hardening: tells the detail panel WHY a held-with-a-document
  // record can still read as 'unknown' — it hasn't been signed off by an
  // auditor_qa/admin yet. See compliance/engine.go's document+verification
  // gate.
  verified: boolean;
  verified_at: string | null;
  // See ComplianceCell.remediation's own doc comment — same rule, keyed on
  // the leg's carrier company instead of a stop's company.
  remediation: RemediationCandidate[] | null;
}

export interface ComplianceSummary {
  count_by_status: Partial<Record<ComplianceStatus, number>>;
  worst_stop_sequence: number | null;
  worst_leg_sequence: number | null;
  worst_entity_type: 'stop' | 'leg' | '';
  worst_status: ComplianceStatus;
  unknown_count: number;
  total_cells: number;
  // True when the lane's product has zero product_requirements rows —
  // "certificates not required" (feature/product-catalog), a real third
  // outcome distinct from both a clean pass and an evidence gap. Also
  // true when no product is selected at all — callers should check
  // product_id first.
  no_requirements: boolean;
}

export interface ComplianceAssessment {
  lane_id: number;
  product_id: number | null;
  expiring_soon_window_days: number;
  cells: ComplianceCell[];
  legs: ComplianceLeg[];
  leg_cells: ComplianceLegCell[];
  summary: ComplianceSummary;
}

// A frozen snapshot of a lane's compliance assessment (Этап 2,
// lane_assessments.go). overall_status mirrors the live summary's
// worst_status, with one addition: an all-unknown lane reports
// "unknown" here instead of "valid" (the live engine's WorstStatus never
// lets unknown compete to be worst — see lane_assessments.go's
// overallStatusFromSummary doc comment for why that would be misleading
// to freeze onto a snapshot label).
export interface LaneAssessmentSummary {
  id: number;
  lane_id: number;
  requested_by: number | null;
  created_at: string;
  overall_status: string;
  // Blok 2 (round 3): which version of the scoring rules this snapshot was
  // computed under, and what fraction of its cells resolved to something
  // other than 'unknown'. Existing pre-round-3 rows read back as
  // rules_version: 'unversioned' — an honest placeholder, not a
  // retroactively recomputed value (see the backend's own migration
  // comment). No numeric "score" field: nothing on the backend computes
  // one — see docs/RISK_MODEL.md's own note on this.
  rules_version: string;
  coverage: number;
}

// GET /api/assessments/{id} — the summary fields plus the full frozen
// payload, in the exact shape ComplianceAssessment already has (it's the
// same riskAssessmentResponse JSON, just captured at created_at and never
// updated afterward).
export interface LaneAssessmentDetail extends LaneAssessmentSummary {
  payload: ComplianceAssessment;
}

// GET /api/assessments/{id}/diff?against={otherId} (Blok 2, round 3) — see
// assessment_diff.go for the exact comparison rules.
export interface AssessmentDiffCellSnapshot {
  company_id: number;
  company_name: string;
  status: ComplianceStatus;
  expires_at: string | null;
  document_sha256: string | null;
}

export interface AssessmentDiffEntry {
  scope: 'stop' | 'leg';
  stop_sequence: number | null;
  leg_sequence: number | null;
  certification_type_id: number;
  certification_code: string;
  changed: Array<'status' | 'expires_at' | 'document_sha256' | 'company' | 'presence'>;
  before: AssessmentDiffCellSnapshot | null;
  after: AssessmentDiffCellSnapshot | null;
}

export interface AssessmentDiff {
  from_assessment_id: number;
  to_assessment_id: number;
  from_created_at: string;
  to_created_at: string;
  from_rules_version: string;
  to_rules_version: string;
  rules_version_mismatch: boolean;
  entries: AssessmentDiffEntry[];
}

// GET /api/company-certifications/{id}/document/integrity (Этап 3).
export interface DocumentIntegrityResult {
  status: 'verified' | 'mismatch' | 'missing';
  expected_sha256: string | null;
  actual_sha256: string | null;
  size_bytes: number | null;
  checked_at: string;
}

// GET /api/expiring?days=N (Этап 4) — one entry per held+verified
// certification, currently valid, expiring within the window. Portfolio-
// wide (every company touched by any of the caller's own lanes), not
// scoped to one lane — see expiring.go.
export interface ExpiringCertification {
  company_id: number;
  company_name: string;
  certification_type_id: number;
  certification_code: string;
  certification_name: string;
  issuing_body: string;
  expires_at: string;
  reference_number: string;
  reason: string;
  // Блок 3 (round 3): the caller's own lanes this company touches — never
  // another user's, same ownership boundary the endpoint itself enforces.
  affected_lane_ids: number[];
  // Round 4, Блок 2: which array this entry is ALSO in, restated on the
  // entry itself — lets the merged certificate-directory page render one
  // flat, filterable table instead of needing positional bucket knowledge.
  status: 'expiring_soon' | 'expired';
  has_document: boolean;
}

// Блок 3 (round 3): a required certification with no record on file at
// all, or an explicit not_held — a real gap, distinct from "expiring",
// across every one of the caller's own lanes right now. See expiring.go's
// unknownOrNotHeldEntry.
export interface UnknownOrNotHeldCertification {
  lane_id: number;
  stop_sequence: number | null;
  leg_sequence: number | null;
  company_name: string;
  certification_code: string;
  status: 'unknown' | 'not_held';
  reason: string;
}

// GET /api/expiring?days=N's full response shape (Блок 3, round 3) — was a
// flat ExpiringCertification[] before this round; a deliberate contract
// change, since the flat shape had no way to carry expired certs or the
// unknown/not_held section at all. See listExpiringCertifications's own
// comment for why the old, narrower shape is still exposed separately.
export interface ExpiringOverview {
  expiring_soon: ExpiringCertification[];
  expired: ExpiringCertification[];
  unknown_or_not_held: UnknownOrNotHeldCertification[];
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

export interface BackendCompany {
  id: number;
  name: string;
  country: string;
  role: 'manufacturer' | 'warehouse' | 'carrier' | 'distributor';
}

// One product_requirements row (feature/product-catalog) — which
// certification is required, and whether it's checked at the stop, the
// leg, or both. transport_mode, when non-empty, further restricts a
// leg-scoped requirement to legs of that exact mode.
export interface BackendProductRequirement {
  certification_type_id: number;
  applies_to: 'stop' | 'leg' | 'both';
  transport_mode: string;
}

export interface BackendProduct {
  id: number;
  name: string;
  // Derived convenience view of requirements (every required
  // certification_type_id, regardless of scope) — kept for callers that
  // only need "which certs", not where they apply.
  required_certification_type_ids: number[];
  requirements: BackendProductRequirement[];
}

export interface BackendCertificationType {
  id: number;
  code: string;
  name: string;
  issuing_body: string;
}

// Mirrors company_certifications.go's CompanyCertification JSON shape.
export interface BackendCompanyCertification {
  id: number;
  company_id: number;
  certification_type_id: number;
  status: 'held' | 'not_held';
  issued_at: string | null;
  expires_at: string | null;
  reference_number: string;
  evidence_source: string;
  recorded_by: number | null;
  recorded_at: string;
  document_mime_type: string | null;
  document_size_bytes: number | null;
  document_sha256: string | null;
  document_uploaded_by: number | null;
  document_uploaded_at: string | null;
  has_document: boolean;
  verified_by: number | null;
  verified_at: string | null;
}

// planned_departure_date is nullable (Блок 1, round 2: the UI no longer
// collects a departure date — the compliance engine computes its own
// assessment anchor server-side). Kept on the wire rather than dropped;
// simply never populated by this app going forward.
export interface BackendLane {
  id: number;
  owner_id: number;
  product_id: number | null;
  planned_departure_date: string | null;
}

export interface BackendLaneStop {
  id: number;
  lane_id: number;
  sequence: number;
  company_id: number;
  expected_arrival: string | null;
}

// The transport connecting two consecutive stops (feature/carrier-
// compliance) — from/to are lane_stops.sequence values, not ids, matching
// how every other part of this API refers to a stop.
export interface BackendLaneLeg {
  id: number;
  lane_id: number;
  sequence: number;
  from_stop_sequence: number;
  to_stop_sequence: number;
  carrier_company_id: number | null;
  transport_mode: string;
  // Nullable (Блок 1, round 2 — migrations/0023_nullable_dates_and_
  // duration.sql): "not set" must be distinguishable from an explicit 0
  // hours, since a leg with no lead time entered makes every stop after
  // it unable to get a computed ETA (see compliance/engine.go's
  // computeStopETAs in the backend repo).
  expected_duration_hours: number | null;
  expected_arrival: string | null;
}

@Injectable({ providedIn: 'root' })
export class ComplianceRiskService {
  private readonly http = inject(HttpClient);

  getLaneRiskAssessment(laneId: number, windowDays?: number): Promise<ComplianceAssessment> {
    const query = windowDays !== undefined ? `?window_days=${windowDays}` : '';
    return firstValueFrom(
      this.http.get<ComplianceAssessment>(`${environment.apiUrl}/api/lanes/${laneId}/risk-assessment${query}`),
    );
  }

  // ── Assessment history / snapshots (Этап 2) ─────────────────────────────
  // GET .../risk-assessment above is read-only and never persists
  // anything — freezing a snapshot is this explicit, separate POST.

  createLaneAssessment(laneId: number, windowDays?: number): Promise<LaneAssessmentSummary> {
    const query = windowDays !== undefined ? `?window_days=${windowDays}` : '';
    return firstValueFrom(
      this.http.post<LaneAssessmentSummary>(`${environment.apiUrl}/api/lanes/${laneId}/assessments${query}`, {}),
    );
  }

  listLaneAssessments(laneId: number): Promise<LaneAssessmentSummary[]> {
    return firstValueFrom(
      this.http.get<LaneAssessmentSummary[]>(`${environment.apiUrl}/api/lanes/${laneId}/assessments`),
    );
  }

  getAssessment(id: number): Promise<LaneAssessmentDetail> {
    return firstValueFrom(this.http.get<LaneAssessmentDetail>(`${environment.apiUrl}/api/assessments/${id}`));
  }

  // Blok 2 (round 3): "what changed since the previous assessment" — id and
  // against may be given in either chronological order, the backend always
  // returns from/to ordered oldest-to-newest.
  getAssessmentDiff(id: number, against: number): Promise<AssessmentDiff> {
    return firstValueFrom(
      this.http.get<AssessmentDiff>(`${environment.apiUrl}/api/assessments/${id}/diff?against=${against}`),
    );
  }

  // Portfolio-wide, not lane-scoped — see ExpiringCertification's doc comment.
  getExpiringOverview(days?: number): Promise<ExpiringOverview> {
    const query = days !== undefined ? `?days=${days}` : '';
    return firstValueFrom(this.http.get<ExpiringOverview>(`${environment.apiUrl}/api/expiring${query}`));
  }

  // Kept for the lane-overview sidebar widget, which only ever needed the
  // expiring_soon count/list — extracts that one array from the fuller
  // ExpiringOverview response rather than making every existing caller of
  // this method learn the new three-section shape.
  listExpiringCertifications(days?: number): Promise<ExpiringCertification[]> {
    return this.getExpiringOverview(days).then((overview) => overview.expiring_soon);
  }

  // ── CSV export (Этап 5) ─────────────────────────────────────────────────
  // Fetched as a blob (same reason as getCertificationDocumentUrl — the
  // download needs the auth header a plain <a href> can't carry); the
  // caller triggers the actual save via an anchor click.
  downloadRiskAssessmentCSV(laneId: number): Promise<Blob> {
    return firstValueFrom(
      this.http.get(`${environment.apiUrl}/api/lanes/${laneId}/risk-assessment/export?format=csv`, { responseType: 'blob' }),
    );
  }

  downloadAssessmentCSV(id: number): Promise<Blob> {
    return firstValueFrom(
      this.http.get(`${environment.apiUrl}/api/assessments/${id}/export?format=csv`, { responseType: 'blob' }),
    );
  }

  listCompanies(): Promise<BackendCompany[]> {
    return firstValueFrom(this.http.get<BackendCompany[]>(`${environment.apiUrl}/api/companies`));
  }

  listProducts(): Promise<BackendProduct[]> {
    return firstValueFrom(this.http.get<BackendProduct[]>(`${environment.apiUrl}/api/products`));
  }

  listCertificationTypes(): Promise<BackendCertificationType[]> {
    return firstValueFrom(this.http.get<BackendCertificationType[]>(`${environment.apiUrl}/api/certification-types`));
  }

  // ── Sending a UI-built route to the backend for evaluation ─────────────
  // See lane-builder.component.ts#evaluateCompliance: the first call creates
  // a backend lane and remembers its id; subsequent calls (after the user
  // tweaks something and re-evaluates) reuse that same lane id and replace
  // its stops, rather than spawning a new backend lane every time.

  // plannedDepartureDate is no longer collected by the UI (Блок 1, round
  // 2) — omitted here rather than sent as an empty/placeholder value.
  createLane(input: { productId: number | null }): Promise<BackendLane> {
    return firstValueFrom(
      this.http.post<BackendLane>(`${environment.apiUrl}/api/lanes`, {
        product_id: input.productId,
      }),
    );
  }

  updateLane(laneId: number, input: { productId: number | null }): Promise<BackendLane> {
    return firstValueFrom(
      this.http.put<BackendLane>(`${environment.apiUrl}/api/lanes/${laneId}`, {
        product_id: input.productId,
      }),
    );
  }

  listLaneStops(laneId: number): Promise<BackendLaneStop[]> {
    return firstValueFrom(this.http.get<BackendLaneStop[]>(`${environment.apiUrl}/api/lanes/${laneId}/stops`));
  }

  createLaneStop(laneId: number, input: { sequence: number; companyId: number; expectedArrival: string | null }): Promise<BackendLaneStop> {
    return firstValueFrom(
      this.http.post<BackendLaneStop>(`${environment.apiUrl}/api/lanes/${laneId}/stops`, {
        sequence: input.sequence,
        company_id: input.companyId,
        expected_arrival: input.expectedArrival,
      }),
    );
  }

  deleteLaneStop(laneId: number, stopId: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${environment.apiUrl}/api/lanes/${laneId}/stops/${stopId}`));
  }

  // ── Lane legs (feature/carrier-compliance) — same list/create/delete
  // shape as lane stops above, since legs are re-sent in full on every
  // "Evaluate Compliance" the same way stops already are.

  listLaneLegs(laneId: number): Promise<BackendLaneLeg[]> {
    return firstValueFrom(this.http.get<BackendLaneLeg[]>(`${environment.apiUrl}/api/lanes/${laneId}/legs`));
  }

  createLaneLeg(
    laneId: number,
    input: {
      sequence: number;
      fromStopSequence: number;
      toStopSequence: number;
      carrierCompanyId: number | null;
      transportMode: string;
      expectedDurationHours: number | null;
      expectedArrival: string | null;
    },
  ): Promise<BackendLaneLeg> {
    return firstValueFrom(
      this.http.post<BackendLaneLeg>(`${environment.apiUrl}/api/lanes/${laneId}/legs`, {
        sequence: input.sequence,
        from_stop_sequence: input.fromStopSequence,
        to_stop_sequence: input.toStopSequence,
        carrier_company_id: input.carrierCompanyId,
        transport_mode: input.transportMode,
        expected_duration_hours: input.expectedDurationHours,
        expected_arrival: input.expectedArrival,
      }),
    );
  }

  deleteLaneLeg(laneId: number, legId: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${environment.apiUrl}/api/lanes/${laneId}/legs/${legId}`));
  }

  // ── Certificate evidence documents (Stage 3) ────────────────────────────
  // GET .../document requires the same bearer token as everything else
  // (authInterceptor attaches it), so a plain <a href> can't be used
  // directly — the browser's top-level navigation wouldn't carry the
  // header. Fetching as a blob and handing the caller an object URL is
  // the standard workaround; the caller (compliance-report.component.ts)
  // is responsible for revoking it once the viewer tab/window is done
  // with it.
  async getCertificationDocumentUrl(companyCertificationId: number): Promise<string> {
    const blob = await firstValueFrom(
      this.http.get(`${environment.apiUrl}/api/company-certifications/${companyCertificationId}/document`, {
        responseType: 'blob',
      }),
    );
    return URL.createObjectURL(blob);
  }

  // Re-hashes the file on disk server-side and compares it against the
  // checksum recorded at upload time (Этап 3) — the SHA-256 has been
  // sitting in the DB since Stage 3 but was never re-checked until now.
  // Deliberately a separate call the caller triggers on demand, not run
  // automatically alongside the document fetch above — see the "Check
  // integrity" button in compliance-report.component.ts.
  checkDocumentIntegrity(companyCertificationId: number): Promise<DocumentIntegrityResult> {
    return firstValueFrom(
      this.http.get<DocumentIntegrityResult>(
        `${environment.apiUrl}/api/company-certifications/${companyCertificationId}/document/integrity`,
      ),
    );
  }

  // ── Attaching evidence from a report gap (feature/product-catalog,
  // Stage 5) — createCompanyCertification/updateCompanyCertification set
  // the record's own fields (status/dates/reference number); the record
  // must exist before uploadCertificationDocument can attach a file to
  // it, so the "unknown" case (no row at all) creates one first while the
  // "expired" case (row already exists) updates the existing one instead
  // of creating a duplicate.

  createCompanyCertification(input: {
    companyId: number;
    certificationTypeId: number;
    status: 'held' | 'not_held';
    issuedAt: string | null;
    expiresAt: string | null;
    referenceNumber: string;
    evidenceSource: string;
  }): Promise<BackendCompanyCertification> {
    return firstValueFrom(
      this.http.post<BackendCompanyCertification>(`${environment.apiUrl}/api/company-certifications`, {
        company_id: input.companyId,
        certification_type_id: input.certificationTypeId,
        status: input.status,
        issued_at: input.issuedAt,
        expires_at: input.expiresAt,
        reference_number: input.referenceNumber,
        evidence_source: input.evidenceSource,
      }),
    );
  }

  updateCompanyCertification(
    id: number,
    input: {
      companyId: number;
      certificationTypeId: number;
      status: 'held' | 'not_held';
      issuedAt: string | null;
      expiresAt: string | null;
      referenceNumber: string;
      evidenceSource: string;
    },
  ): Promise<BackendCompanyCertification> {
    return firstValueFrom(
      this.http.put<BackendCompanyCertification>(`${environment.apiUrl}/api/company-certifications/${id}`, {
        company_id: input.companyId,
        certification_type_id: input.certificationTypeId,
        status: input.status,
        issued_at: input.issuedAt,
        expires_at: input.expiresAt,
        reference_number: input.referenceNumber,
        evidence_source: input.evidenceSource,
      }),
    );
  }

  // Multipart upload — the file's signature, size, and checksum are all
  // verified/computed server-side (certificate_documents.go); this call
  // just carries the bytes over.
  uploadCertificationDocument(id: number, file: File): Promise<BackendCompanyCertification> {
    const formData = new FormData();
    formData.append('file', file);
    return firstValueFrom(
      this.http.post<BackendCompanyCertification>(`${environment.apiUrl}/api/company-certifications/${id}/document`, formData),
    );
  }

  // Task 4 hardening — role-gated server-side (auditor_qa/admin only) and
  // itself refuses to run unless a document is already attached. Stamps
  // verified_by/verified_at from the caller's own session; there is no
  // request body because there is nothing for the client to supply — see
  // verifyCompanyCertification in company_certifications.go.
  verifyCompanyCertification(id: number): Promise<BackendCompanyCertification> {
    return firstValueFrom(
      this.http.post<BackendCompanyCertification>(`${environment.apiUrl}/api/company-certifications/${id}/verify`, {}),
    );
  }
}
