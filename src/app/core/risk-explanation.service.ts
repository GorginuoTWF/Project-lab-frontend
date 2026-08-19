// Блок 3: the ONE place that computes a RiskVerdict AND its explanation
// together (rule 3.2.4 — no screen/component is allowed to recompute the
// level itself; everything just renders whatever this returns). Pure,
// Angular-free logic (no HttpClient, no signals) so it's directly
// unit-testable and reusable from any page.
//
// Deliberately spans BOTH existing risk domains without merging their
// SCORES: site-capability conflicts (site-attributes.util.ts, already
// wired into risk-engine.service.ts's OPERATIONAL score — this file does
// not touch or duplicate that engine, it only reads deriveSiteCapability-
// RiskFlags' own output) and per-cert COMPLIANCE status
// (compliance-risk.service.ts's ComplianceCell, computed server-side).
// Each RiskVerdict this builds stays inside one domain — callers label
// which domain they're showing (see RiskExplanationComponent's
// `domainLabel` input) rather than this service inventing a blended
// number. See risk-engine.service.ts's own doc comment for why the two
// must never be averaged into one score.

import { ComplianceCell, ComplianceStatus } from './compliance-risk.service';
import {
  LaneStop,
  NotEvaluatedItem,
  RiskFactor,
  RiskSeverity,
  RiskVerdict,
  RiskVerdictLevel,
} from './models';
import { deriveSiteCapabilityRiskFlags } from './site-attributes.util';

const LEVEL_RANK: Record<RiskVerdictLevel, number> = {
  low: 1,
  medium: 2,
  high: 3,
  blocked: 4,
  insufficient_data: 0, // never compared against the others — it's its own branch, see buildVerdictFromFactors
};

// Exported for lane-risk-analysis.service.ts's whole-lane report: it needs
// to combine an already-computed operational lane level and an already-
// computed compliance lane level into one headline level for the written
// report. This is a MAX over two independently-final ordinal levels, not a
// blend of their scores/factors — see that file's own doc comment for why
// that stays consistent with the "never blend domains" rule this service's
// own header comment states.
export function worseLevel(a: RiskVerdictLevel, b: RiskVerdictLevel): RiskVerdictLevel {
  return LEVEL_RANK[a] >= LEVEL_RANK[b] ? a : b;
}

/** Arithmetic-only level from the summed points — capped at 'high', never 'blocked' on its own (rule 3.2.1: only an explicit capability conflict reaches 'blocked'). */
function arithmeticLevel(score: number): RiskVerdictLevel {
  if (score >= 80) return 'low';
  if (score >= 50) return 'medium';
  return 'high';
}

const COVERAGE_INSUFFICIENT_THRESHOLD = 0.6;

/**
 * Combines a set of already-built factors + coverage into the final
 * verdict level/score. Shared by both the per-stop and per-lane builders
 * below so the SAME rule set (blockers override arithmetic, unknown is
 * never "ok", low coverage means insufficient_data, not low) applies
 * identically at either scope.
 */
export function buildVerdictFromFactors(factors: RiskFactor[], notEvaluated: NotEvaluatedItem[], coverage: number): RiskVerdict {
  const score = Math.round(Math.max(0, Math.min(100, 100 + factors.reduce((sum, f) => sum + f.points, 0))));

  if (coverage < COVERAGE_INSUFFICIENT_THRESHOLD) {
    return { level: 'insufficient_data', score, coverage, factors, notEvaluated };
  }

  const hasCapabilityConflict = factors.some((f) => f.severity === 'blocker' && f.id.startsWith('site-capability:'));
  const hasCertBlocker = factors.some((f) => f.severity === 'blocker' && !f.id.startsWith('site-capability:'));
  const hasUnknown = factors.some((f) => f.severity === 'unknown');

  let level: RiskVerdictLevel = arithmeticLevel(score);
  if (hasUnknown) level = worseLevel(level, 'medium');
  if (hasCertBlocker) level = worseLevel(level, 'high');
  if (hasCapabilityConflict) level = 'blocked'; // rule 3.2.1: no sum of positives can lower this

  return { level, score, coverage, factors, notEvaluated };
}

function siteCapabilityFactors(stop: LaneStop, requiresControlledSubstanceHandling: boolean): RiskFactor[] {
  const flags = deriveSiteCapabilityRiskFlags([stop], { requiresControlledSubstanceHandling });
  return flags.map((flag) => ({
    id: `site-capability:${flag.kind}:${flag.stopId}`,
    label: flag.kind === 'cold_chain' ? 'Cold-chain capability conflict' : 'Controlled-substance capability conflict',
    scope: 'stop',
    refId: String(stop.id),
    observed: flag.storageType,
    expected: flag.kind === 'cold_chain' ? 'cold_chain_2_8' : 'controlled_substance_vault',
    points: -40,
    severity: 'blocker',
    explanation: flag.reason,
  }));
}

const COMPLIANCE_SEVERITY: Record<ComplianceStatus, RiskSeverity> = {
  valid: 'positive',
  expiring_soon: 'minor',
  not_held: 'blocker',
  expired: 'blocker',
  unknown: 'unknown',
};

const COMPLIANCE_POINTS: Record<ComplianceStatus, number> = {
  valid: 5,
  expiring_soon: -5,
  not_held: -30,
  expired: -30,
  unknown: -15,
};

export function complianceCellFactor(cell: ComplianceCell, scope: 'stop' | 'leg', refId: string): RiskFactor {
  return {
    id: `compliance:${cell.certification_type_id}:${scope}:${refId}`,
    label: cell.certification_name || cell.certification_code,
    scope,
    refId,
    observed: cell.status,
    expected: 'valid',
    points: COMPLIANCE_POINTS[cell.status],
    severity: COMPLIANCE_SEVERITY[cell.status],
    // The backend (compliance/engine.go) already produces a specific,
    // factual reason string for every cell — reused verbatim rather than
    // re-derived, so the explanation can never drift from the actual
    // server-side rule that set this status.
    explanation: cell.reason,
  };
}

export interface StopComplianceInput {
  // false when the whole lane has never been evaluated (no
  // complianceLaneId yet) — distinct from a company simply not being
  // linked on an evaluated lane.
  laneEvaluated: boolean;
  loading: boolean;
  error: string | null;
  companyLinked: boolean;
  cells: ComplianceCell[];
}

function complianceNotEvaluated(stopId: number, compliance: StopComplianceInput): { factors: RiskFactor[]; notEvaluated: NotEvaluatedItem[]; coverage: number } {
  if (!compliance.laneEvaluated || compliance.loading || compliance.error) {
    return { factors: [], notEvaluated: [{ scope: 'stop', refId: String(stopId), reason: 'no_data' }], coverage: 0 };
  }
  if (!compliance.companyLinked) {
    return { factors: [], notEvaluated: [{ scope: 'stop', refId: String(stopId), reason: 'company_not_linked' }], coverage: 0 };
  }
  return { factors: compliance.cells.map((c) => complianceCellFactor(c, 'stop', String(stopId))), notEvaluated: [], coverage: 1 };
}

/** Operational verdict for ONE stop — site-capability conflicts only (this stop's own risk-relevant attributes; risk-engine.service.ts's route-shape/reliability factors are lane-level and out of scope for a single-stop explanation). */
export function buildStopOperationalVerdict(stop: LaneStop, requiresControlledSubstanceHandling: boolean): RiskVerdict {
  const factors = siteCapabilityFactors(stop, requiresControlledSubstanceHandling);
  if (stop.alertNote) {
    factors.push({
      id: `operational-alert:${stop.id}`,
      label: 'Operational alert',
      scope: 'stop',
      refId: String(stop.id),
      observed: stop.alertNote,
      expected: 'no active alert',
      points: stop.riskTone === 'negative' ? -30 : -10,
      severity: stop.riskTone === 'negative' ? 'blocker' : 'minor',
      explanation: stop.alertNote,
    });
  }
  // A stop's own site attributes are always "known" (deterministic demo
  // attributes, not fetched — see site-attributes.util.ts) — there is no
  // "not evaluated" state in this domain, so coverage is always complete.
  return buildVerdictFromFactors(factors, [], 1);
}

/** Compliance verdict for ONE stop, from its already-resolved cert cells. */
export function buildStopComplianceVerdict(stop: LaneStop, compliance: StopComplianceInput): RiskVerdict {
  const { factors, notEvaluated, coverage } = complianceNotEvaluated(stop.id, compliance);
  return buildVerdictFromFactors(factors, notEvaluated, coverage);
}

/**
 * Compliance verdict for a WHOLE lane — merges every stop's own verdict
 * rather than re-deriving anything, so a lane-level badge (map score chip,
 * analysis page) can never disagree with what each stop's own card shows
 * for the same underlying data. Coverage = fraction of stops that were
 * actually evaluated (see rule 3.2.3 — this is what "evaluated 2 of 5
 * stops" means).
 */
export function buildLaneComplianceVerdict(stops: readonly LaneStop[], complianceByStopId: ReadonlyMap<number, StopComplianceInput>): RiskVerdict {
  if (stops.length === 0) {
    return { level: 'insufficient_data', score: 100, coverage: 0, factors: [], notEvaluated: [] };
  }

  const perStop = stops.map((stop) => {
    const compliance = complianceByStopId.get(stop.id) ?? { laneEvaluated: false, loading: false, error: null, companyLinked: false, cells: [] };
    return complianceNotEvaluated(stop.id, compliance);
  });

  const factors = perStop.flatMap((r) => r.factors);
  const notEvaluated = perStop.flatMap((r) => r.notEvaluated);
  const coverage = perStop.filter((r) => r.coverage === 1).length / stops.length;

  return buildVerdictFromFactors(factors, notEvaluated, coverage);
}
