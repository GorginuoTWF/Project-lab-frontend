// Блок 4 (round 2): the written, whole-lane "Risk Analysis" report produced
// when Evaluate Compliance runs — see LaneRiskAnalysis's own doc comment in
// models.ts for why laneLevel (a single headline level) doesn't violate the
// "never blend operational and compliance" rule risk-explanation.service.ts
// establishes. This file only combines already-final RiskVerdict objects
// via worseLevel (a MAX over two ordinal levels) — it never sums or
// averages a score across domains, and every row below the headline still
// names its own domain explicitly.
//
// Pure, Angular-free, deterministic: the same LaneRiskAnalysisStopInput[]
// always produces the exact same LaneRiskAnalysis (rule 4.5 — no
// hand-written case-by-case text, no wording without a number and a stop
// reference).

import { ComplianceCell } from './compliance-risk.service';
import {
  LaneRiskAnalysis,
  LaneRiskAnalysisBlockerRow,
  LaneRiskAnalysisEtaRow,
  LaneRiskAnalysisException,
  LaneRiskAnalysisNotEvaluatedRow,
  LaneRiskAnalysisServiceLevelOutcome,
  LaneRiskAnalysisStopRow,
  NotEvaluatedItem,
  NotEvaluatedReason,
  RiskFactor,
  RiskVerdict,
  RiskVerdictLevel,
} from './models';
import { buildVerdictFromFactors, complianceCellFactor, worseLevel } from './risk-explanation.service';
import { CapabilityConflict } from './site-attributes.util';

export const RULES_VERSION = 'risk-analysis-rules-v1';

const NOT_EVALUATED_REASON_TEXT: Record<NotEvaluatedReason, string> = {
  company_not_linked: 'No company was linked to this stop before evaluation.',
  carrier_not_assigned: 'No carrier was assigned to this leg before evaluation.',
  lead_time_missing: "This stop's expected arrival could not be computed — a lead time is missing on an earlier leg.",
  no_data: 'This lane has not been evaluated yet.',
};

const NOT_EVALUATED_FORM_HINT: Record<NotEvaluatedReason, string> = {
  company_not_linked: 'Assign a Compliance Company for this stop.',
  carrier_not_assigned: 'Assign a carrier for this leg.',
  lead_time_missing: 'Fill in the Lead Time / Duration field on the leg before this stop.',
  no_data: 'Click Evaluate Compliance.',
};

const LEVEL_LABEL: Record<RiskVerdictLevel, string> = {
  blocked: 'Blocked',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  insufficient_data: 'Insufficient data',
};

export interface LaneRiskAnalysisStopInput {
  slotKey: string;
  code: string;
  name: string;
  companyLinked: boolean;
  leadTimeHoursToHere: number | null;
  capabilityConflict: CapabilityConflict | null;
  acceptedException: { reason: string; acceptedAt: string } | null;
  cells: ComplianceCell[];
}

function stopLabel(stop: LaneRiskAnalysisStopInput): string {
  return stop.code ? `${stop.name} (${stop.code})` : stop.name;
}

/** The operational (site-capability) factors for one stop — mirrors risk-explanation.service.ts's siteCapabilityFactors, but built from builder-draft data (a LogisticsLocation code + a temperature string) instead of a committed LaneStop, since the report runs before/without a commit. */
function operationalFactorsForStop(stop: LaneRiskAnalysisStopInput): RiskFactor[] {
  const conflict = stop.capabilityConflict;
  if (!conflict) return [];
  if (conflict.conflict && !stop.acceptedException) {
    return [{
      id: `site-capability:${stop.slotKey}`,
      label: 'Site-capability conflict',
      scope: 'stop',
      refId: stop.slotKey,
      observed: conflict.reason ?? '',
      expected: 'a site capability that covers the required handling',
      points: -40,
      severity: 'blocker',
      explanation: conflict.reason ?? '',
    }];
  }
  if (conflict.conflict && stop.acceptedException) {
    return [{
      id: `site-capability-accepted:${stop.slotKey}`,
      label: 'Site-capability conflict (accepted exception)',
      scope: 'stop',
      refId: stop.slotKey,
      observed: conflict.reason ?? '',
      expected: 'a site capability that covers the required handling',
      points: -10,
      severity: 'minor',
      explanation: `${conflict.reason} — accepted: ${stop.acceptedException.reason}`,
    }];
  }
  if (conflict.unverified) {
    return [{
      id: `site-capability-unverified:${stop.slotKey}`,
      label: 'Site capability unverified',
      scope: 'stop',
      refId: stop.slotKey,
      observed: 'unverified',
      expected: 'a linked, verifiable site',
      points: -15,
      severity: 'unknown',
      explanation: conflict.reason ?? '',
    }];
  }
  return [];
}

function complianceFactorsAndCoverage(stop: LaneRiskAnalysisStopInput): { factors: RiskFactor[]; notEvaluated: NotEvaluatedItem[]; coverage: number } {
  if (!stop.companyLinked) {
    return { factors: [], notEvaluated: [{ scope: 'stop', refId: stop.slotKey, reason: 'company_not_linked' }], coverage: 0 };
  }
  return { factors: stop.cells.map((c) => complianceCellFactor(c, 'stop', stop.slotKey)), notEvaluated: [], coverage: 1 };
}

/** Which factors on an already-built verdict explain why its level is what it is — the same priority order buildVerdictFromFactors itself applies (site-capability blocker -> blocked, other blocker -> high, unknown -> medium), re-read from the finished verdict rather than recomputed. 'low' and arithmetic-only levels have no single deciding factor — the sentence for those states that plainly instead of naming one. */
function decidingFactors(verdict: RiskVerdict): RiskFactor[] {
  if (verdict.level === 'blocked') return verdict.factors.filter((f) => f.severity === 'blocker' && f.id.startsWith('site-capability:'));
  if (verdict.level === 'high') return verdict.factors.filter((f) => f.severity === 'blocker' && !f.id.startsWith('site-capability:'));
  if (verdict.level === 'medium') return verdict.factors.filter((f) => f.severity === 'unknown');
  return [];
}

function parseServiceLevelHours(serviceLevel: string): number | null {
  const match = serviceLevel.match(/(\d+)/);
  return match ? parseInt(match[1], 10) : null;
}

function buildEtaRowsAndServiceLevel(
  stops: readonly LaneRiskAnalysisStopInput[],
  serviceLevel: string,
): { etaRows: LaneRiskAnalysisEtaRow[]; serviceLevelOutcome: LaneRiskAnalysisServiceLevelOutcome; overageFactor: RiskFactor | null } {
  let cumulativeHours: number | null = 0;
  const etaRows: LaneRiskAnalysisEtaRow[] = stops.map((stop, i) => {
    if (i > 0 && cumulativeHours !== null) {
      const legHours = stop.leadTimeHoursToHere;
      cumulativeHours = legHours === null || legHours <= 0 ? null : cumulativeHours + legHours;
    }
    return {
      stopLabel: stopLabel(stop),
      etaHoursFromAssessment: cumulativeHours,
      etaLabel: cumulativeHours === null ? 'Not computed — a lead time is missing on an earlier leg' : `+${cumulativeHours.toFixed(1)}h from assessment`,
    };
  });

  const totalLeadTimeHours = etaRows.length ? etaRows[etaRows.length - 1].etaHoursFromAssessment : null;
  const serviceLevelHours = parseServiceLevelHours(serviceLevel);
  const withinServiceLevel = totalLeadTimeHours !== null && serviceLevelHours !== null ? totalLeadTimeHours <= serviceLevelHours : null;
  const overageHours = withinServiceLevel === false ? Number((totalLeadTimeHours! - serviceLevelHours!).toFixed(1)) : null;

  const overageFactor: RiskFactor | null = overageHours !== null ? {
    id: 'service-level-overage',
    label: 'Service level overage',
    scope: 'lane',
    refId: null,
    observed: `${totalLeadTimeHours!.toFixed(1)}h total lead time`,
    expected: `within ${serviceLevel} (${serviceLevelHours}h)`,
    points: -20,
    severity: 'major',
    explanation: `Summed lead time (${totalLeadTimeHours!.toFixed(1)}h) exceeds the selected Service Level (${serviceLevel}) by ${overageHours.toFixed(1)}h.`,
  } : null;

  return {
    etaRows,
    serviceLevelOutcome: { serviceLevel, serviceLevelHours, totalLeadTimeHours, withinServiceLevel, overageHours },
    overageFactor,
  };
}

export function buildLaneRiskAnalysis(
  stops: readonly LaneRiskAnalysisStopInput[],
  serviceLevel: string,
  acceptedExceptions: readonly LaneRiskAnalysisException[],
  generatedAt: Date,
): LaneRiskAnalysis {
  const perStop = stops.map((stop) => {
    const operationalFactors = operationalFactorsForStop(stop);
    const compliance = complianceFactorsAndCoverage(stop);
    const operationalVerdict = buildVerdictFromFactors(operationalFactors, [], 1);
    const complianceVerdict = buildVerdictFromFactors(compliance.factors, compliance.notEvaluated, compliance.coverage);
    return { stop, operationalFactors, operationalVerdict, complianceVerdict, complianceCoverage: compliance.coverage };
  });

  const { etaRows, serviceLevelOutcome, overageFactor } = buildEtaRowsAndServiceLevel(stops, serviceLevel);

  const allOperationalFactors = perStop.flatMap((r) => r.operationalFactors);
  if (overageFactor) allOperationalFactors.push(overageFactor);
  const laneOperationalVerdict = buildVerdictFromFactors(allOperationalFactors, [], 1);

  const allComplianceFactors = perStop.flatMap((r) => r.complianceVerdict.factors);
  const allComplianceNotEvaluated = perStop.flatMap((r) => r.complianceVerdict.notEvaluated);
  const complianceCoverage = stops.length ? perStop.filter((r) => r.complianceCoverage === 1).length / stops.length : 0;
  const laneComplianceVerdict = buildVerdictFromFactors(allComplianceFactors, allComplianceNotEvaluated, complianceCoverage);

  const laneLevel = worseLevel(laneOperationalVerdict.level, laneComplianceVerdict.level);
  const decidingDomainVerdict = laneOperationalVerdict.level === laneLevel ? laneOperationalVerdict : laneComplianceVerdict;
  const decidingDomainLabel = laneOperationalVerdict.level === laneLevel ? 'Operational' : 'Compliance';
  const decidingSummary = buildDecidingSummary(laneLevel, decidingDomainLabel, decidingDomainVerdict, stops);

  const stopRows: LaneRiskAnalysisStopRow[] = perStop.map(({ stop, operationalVerdict, complianceVerdict, complianceCoverage: cov }) => ({
    slotKey: stop.slotKey,
    code: stop.code,
    name: stop.name,
    operationalLevel: operationalVerdict.level,
    complianceLevel: complianceVerdict.level,
    keyFactor: keyFactorFor(operationalVerdict, complianceVerdict),
    complianceCoverage: stop.companyLinked ? cov : null,
  }));

  const blockers: LaneRiskAnalysisBlockerRow[] = [
    ...perStop.flatMap((r) => r.operationalFactors.filter((f) => f.severity === 'blocker').map((f) => toBlockerRow('Operational', r.stop, f))),
    ...perStop.flatMap((r) => r.complianceVerdict.factors.filter((f) => f.severity === 'blocker').map((f) => toBlockerRow('Compliance', r.stop, f))),
  ];

  const notEvaluated: LaneRiskAnalysisNotEvaluatedRow[] = perStop.flatMap((r) =>
    r.complianceVerdict.notEvaluated.map((item) => ({
      stopLabel: stopLabel(r.stop),
      reason: item.reason,
      reasonText: NOT_EVALUATED_REASON_TEXT[item.reason],
      formFieldHint: NOT_EVALUATED_FORM_HINT[item.reason],
    })),
  );

  return {
    generatedAt: generatedAt.toISOString(),
    rulesVersion: RULES_VERSION,
    laneLevel,
    decidingSummary,
    stopRows,
    blockers,
    notEvaluated,
    acceptedExceptions: [...acceptedExceptions],
    etaRows,
    serviceLevelOutcome,
  };
}

function toBlockerRow(domain: 'Operational' | 'Compliance', stop: LaneRiskAnalysisStopInput, factor: RiskFactor): LaneRiskAnalysisBlockerRow {
  return { domain, stopLabel: stopLabel(stop), label: factor.label, explanation: factor.explanation, points: factor.points };
}

function keyFactorFor(operational: RiskVerdict, compliance: RiskVerdict): string {
  const opBlocker = operational.factors.find((f) => f.severity === 'blocker');
  if (opBlocker) return opBlocker.explanation;
  const compBlocker = compliance.factors.find((f) => f.severity === 'blocker');
  if (compBlocker) return compBlocker.explanation;
  const compUnknown = compliance.factors.find((f) => f.severity === 'unknown');
  if (compUnknown) return compUnknown.explanation;
  if (compliance.notEvaluated.length) return NOT_EVALUATED_REASON_TEXT[compliance.notEvaluated[0].reason];
  const positiveCount = compliance.factors.filter((f) => f.severity === 'positive').length;
  if (positiveCount > 0) return `${positiveCount} certification${positiveCount === 1 ? '' : 's'} valid, no blockers or unknowns.`;
  return 'No risk-relevant factors.';
}

function buildDecidingSummary(
  laneLevel: RiskVerdictLevel,
  domainLabel: 'Operational' | 'Compliance',
  domainVerdict: RiskVerdict,
  stops: readonly LaneRiskAnalysisStopInput[],
): string {
  if (laneLevel === 'insufficient_data') {
    const evaluated = stops.filter((s) => s.companyLinked).length;
    const pct = stops.length ? Math.round((evaluated / stops.length) * 100) : 0;
    const missing = stops.filter((s) => !s.companyLinked).map((s) => stopLabel(s));
    return `Insufficient data — coverage ${pct}% (${evaluated} of ${stops.length} stops evaluated). Not evaluated: ${missing.join(', ') || 'none named'}.`;
  }
  const deciding = decidingFactors(domainVerdict);
  if (deciding.length === 0) {
    return `${LEVEL_LABEL[laneLevel]} — no ${domainLabel.toLowerCase()} blockers or unknowns decided this level; score ${domainVerdict.score}/100.`;
  }
  const byStop = new Map<string, RiskFactor[]>();
  for (const f of deciding) {
    const key = f.refId ?? 'lane';
    byStop.set(key, [...(byStop.get(key) ?? []), f]);
  }
  const stopByKey = new Map(stops.map((s) => [s.slotKey, s]));
  const parts = Array.from(byStop.entries()).map(([key, factors]) => {
    const label = key === 'lane' ? 'the lane as a whole' : stopByKey.has(key) ? stopLabel(stopByKey.get(key)!) : key;
    return `${label}: ${factors.map((f) => `${f.explanation} (${f.points} pts)`).join('; ')}`;
  });
  return `${LEVEL_LABEL[laneLevel]} — determined by ${domainLabel} risk at ${parts.join(' | ')}.`;
}

export function renderLaneRiskAnalysisMarkdown(analysis: LaneRiskAnalysis, laneLabel: string): string {
  const lines: string[] = [];
  lines.push(`# Risk Analysis — ${laneLabel}`);
  lines.push('');
  lines.push(`Generated: ${analysis.generatedAt}`);
  lines.push(`Rules version: ${analysis.rulesVersion}`);
  lines.push('');
  lines.push(`## Lane verdict: ${LEVEL_LABEL[analysis.laneLevel]}`);
  lines.push('');
  lines.push(analysis.decidingSummary);
  lines.push('');
  lines.push('## Per-stop summary');
  lines.push('');
  lines.push('| Stop | Operational | Compliance | Coverage | Key factor |');
  lines.push('|---|---|---|---|---|');
  for (const row of analysis.stopRows) {
    const coverage = row.complianceCoverage === null ? 'n/a' : `${Math.round(row.complianceCoverage * 100)}%`;
    lines.push(`| ${row.code ? `${row.code} · ${row.name}` : row.name} | ${LEVEL_LABEL[row.operationalLevel]} | ${LEVEL_LABEL[row.complianceLevel]} | ${coverage} | ${row.keyFactor} |`);
  }
  lines.push('');
  lines.push('## What makes the verdict what it is');
  lines.push('');
  if (analysis.blockers.length === 0) {
    lines.push('No blockers.');
  } else {
    for (const b of analysis.blockers) {
      lines.push(`- **${b.domain}** — ${b.stopLabel}: ${b.explanation} (${b.points} pts)`);
    }
  }
  lines.push('');
  lines.push('## What was not evaluated');
  lines.push('');
  if (analysis.notEvaluated.length === 0) {
    lines.push('Every stop was evaluated.');
  } else {
    for (const n of analysis.notEvaluated) {
      lines.push(`- ${n.stopLabel}: ${n.reasonText} — ${n.formFieldHint}`);
    }
  }
  lines.push('');
  lines.push('## Accepted exceptions');
  lines.push('');
  if (analysis.acceptedExceptions.length === 0) {
    lines.push('None.');
  } else {
    for (const e of analysis.acceptedExceptions) {
      lines.push(`- ${e.stopLabel}: ${e.reason} (accepted ${e.acceptedAt})`);
    }
  }
  lines.push('');
  lines.push('## Estimated arrival per stop');
  lines.push('');
  lines.push('| Stop | ETA |');
  lines.push('|---|---|');
  for (const eta of analysis.etaRows) {
    lines.push(`| ${eta.stopLabel} | ${eta.etaLabel} |`);
  }
  lines.push('');
  const slo = analysis.serviceLevelOutcome;
  lines.push('## Service level outcome');
  lines.push('');
  lines.push(`Service level: ${slo.serviceLevel}`);
  if (slo.totalLeadTimeHours === null) {
    lines.push('Total lead time: not computable (a lead time is missing on an earlier leg).');
  } else {
    lines.push(`Total lead time: ${slo.totalLeadTimeHours.toFixed(1)}h`);
    lines.push(slo.withinServiceLevel ? 'Within service level.' : `Exceeds service level by ${slo.overageHours?.toFixed(1)}h.`);
  }
  return lines.join('\n');
}
