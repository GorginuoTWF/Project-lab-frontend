import { Injectable } from '@angular/core';
import { TRANSPORT_MODE_RISK_MAP } from './demo-data';
import { LaneStop, LaneVariant, RiskTone, RouteRiskProfile, SiteCapabilityRiskFlag } from './models';
import { deriveSiteCapabilityRiskFlags, isControlledSubstanceText } from './site-attributes.util';

/**
 * Client-side OPERATIONAL risk scoring engine: derives a composite 1–10
 * risk score and 0–100 health score for a lane from its stops (transport
 * mode, checkpoint complexity, carrier reliability, route length, backup
 * availability). Pure/stateless — safe to call from any page or from the
 * workspace store.
 *
 * This is deliberately not touched or renamed beyond this doc comment —
 * it is one of two distinct, never-to-be-combined risk measures the
 * product now surfaces:
 *   - operational risk (here): route/logistics factors, entirely client-
 *     side, unrelated to certificates.
 *   - compliance risk (`compliance-risk.service.ts`): whether the
 *     companies along a lane actually hold the certifications a product
 *     requires, computed server-side from confirmation records. See
 *     `docs/COMPLIANCE_RISK.md` in the backend repo.
 * Never average or otherwise merge the two into a single score — they
 * answer different questions and a blended number would answer neither.
 */
@Injectable({ providedIn: 'root' })
export class RiskEngineService {
  computeRiskProfile(lane: LaneVariant, backupCount: number): RouteRiskProfile {
    const stops = lane.stops;
    if (!stops.length) {
      return {
        riskScore: 1, healthScore: 91, riskClass: 'Low Risk', tone: 'positive',
        modeRisk: 0, complexityRisk: 0, reliabilityRisk: 0, lengthRisk: 0, backupFactor: -1.5,
        avgReliability: 100, backupCount, siteCapabilityRisk: 0, siteCapabilityFlags: [],
      };
    }

    // Factor 1 — Transport mode risk (average across all stops)
    let totalModeRisk = 0;
    stops.forEach((stop) => {
      const typeLower = (stop.type ?? '').toLowerCase();
      let modeRisk = 4.5;
      for (const [keyword, risk] of TRANSPORT_MODE_RISK_MAP) {
        if (typeLower.includes(keyword)) { modeRisk = risk; break; }
      }
      totalModeRisk += modeRisk;
    });
    const modeRisk = totalModeRisk / stops.length;

    // Factor 2 — Checkpoint complexity (intermediate stops only)
    const checkpoints = Math.max(0, stops.length - 2);
    const complexityRisk = Math.min(3, checkpoints);

    // Factor 3 — Carrier reliability. There is no manual reliability input
    // anymore (feature/carrier-compliance, Stage 1: a hand-typed percentage
    // with no source was the same category of decorative field as the
    // already-removed Performance Score) — every stop's reliability is
    // inferred from its risk tone.
    const reliabilities = stops.map((stop) => {
      if (stop.riskTone === 'negative') return 68;
      if (stop.riskTone === 'warning') return 82;
      return 95;
    });
    const avgReliability = reliabilities.reduce((a, b) => a + b, 0) / reliabilities.length;
    const reliabilityRisk = avgReliability >= 95 ? 0.5 : avgReliability >= 85 ? 2.5 : 5.0;

    // Factor 4 — Route length proxy (stop count × mode class)
    const hasLongHaul = stops.some((s) => {
      const t = (s.type ?? '').toLowerCase();
      return t.includes('air') || t.includes('sea') || t.includes('ocean') || t.includes('ship');
    });
    const lengthRisk = hasLongHaul
      ? Math.min(2.5, 0.5 + stops.length * 0.4)
      : Math.min(1.5, stops.length * 0.2);

    // Factor 5 — Backup availability (negative value = reduces risk)
    const backupFactor = backupCount >= 2 ? -1.5 : backupCount === 1 ? -0.7 : 1.5;

    // Factor 6 — Site capability mismatch (Task 6, feature/ui-fixes-and-
    // route-estimate): a cold-chain stop whose site storage isn't
    // cold_chain_2_8, or (independently) every stop on a controlled-
    // substance lane whose site isn't a controlled_substance_vault. Storage
    // type itself is a deterministic, demo-quality stand-in (see
    // site-attributes.util.ts's own doc comment on why — neither
    // `companies` nor `products` has a real column for this in the
    // backend), but this factor's EFFECT on riskScore/healthScore below is
    // real, not decorative: a lane with one of these mismatches scores and
    // reads measurably worse than an otherwise-identical lane without one.
    const requiresControlledSubstanceHandling =
      isControlledSubstanceText(lane.title) || isControlledSubstanceText(lane.label) || isControlledSubstanceText(lane.summary);
    const siteCapabilityFlags: SiteCapabilityRiskFlag[] = deriveSiteCapabilityRiskFlags(stops, { requiresControlledSubstanceHandling });
    const siteCapabilityRisk = Math.min(3, siteCapabilityFlags.length * 1.2);

    // Weighted composite (normalized 1–10)
    const rawScore = modeRisk * 0.30 + complexityRisk * 0.80 + reliabilityRisk * 0.25 + lengthRisk * 0.35 + backupFactor + siteCapabilityRisk;
    const riskScore = Math.round(Math.min(10, Math.max(1, rawScore)) * 10) / 10;

    // Health score 0–100
    const criticals = stops.filter((s) => s.riskTone === 'negative').length;
    const warnings = stops.filter((s) => s.riskTone === 'warning').length;
    const certIssues = stops.filter(
      (s) => s.complianceStatus.toLowerCase().includes('expired') || s.complianceStatus.toLowerCase().includes('pending'),
    ).length;
    const stopCost = stops.length * 0.5;
    const riskPenalty = (riskScore - 1) * 5;
    const reliabilityAdjust = (avgReliability - 93) * 0.25;
    const backupBonus = Math.min(3.0, backupCount * 1.5);
    const healthRaw = 97 - riskPenalty - stopCost - criticals * 10 - warnings * 4 - certIssues * 3 + reliabilityAdjust + backupBonus - siteCapabilityFlags.length * 4;
    // Hard cap at 96 — a score of 100 should be practically impossible.
    const healthScore = Math.round(Math.min(96, Math.max(0, healthRaw)));

    const riskClass = riskScore <= 3 ? 'Low Risk' : riskScore <= 6 ? 'Medium Risk' : riskScore <= 8 ? 'High Risk' : 'Critical Risk';
    const tone: RiskTone = riskScore <= 3 ? 'positive' : riskScore <= 6 ? 'warning' : 'negative';

    return {
      riskScore, healthScore, riskClass, tone,
      modeRisk: Math.round(modeRisk * 10) / 10,
      complexityRisk,
      reliabilityRisk: Math.round(reliabilityRisk * 10) / 10,
      lengthRisk: Math.round(lengthRisk * 10) / 10,
      backupFactor,
      avgReliability: Math.round(avgReliability * 10) / 10,
      backupCount,
      siteCapabilityRisk: Math.round(siteCapabilityRisk * 10) / 10,
      siteCapabilityFlags,
    };
  }

  deriveLegReliability(stop: LaneStop | null): string {
    if (!stop) return '95%';
    if (stop.riskTone === 'negative') return '71%';
    if (stop.riskTone === 'warning') return '84%';
    const values = ['97%', '95%', '98%', '96%'];
    return values[stop.id % values.length] ?? '95%';
  }

  deriveLegRiskScore(stop: LaneStop | null): number {
    if (!stop) return 2;
    if (stop.riskTone === 'negative') return stop.alertNote ? 8 : 7;
    if (stop.riskTone === 'warning') return stop.alertNote ? 6 : 5;
    return 2;
  }
}
