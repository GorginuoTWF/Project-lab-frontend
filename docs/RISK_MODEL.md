# Risk explainability model

Documents `risk-explanation.service.ts`/`risk-explanation` component (Блок 3) and
`lane-risk-analysis.service.ts`/the Risk Analysis panel (Блок 4, round 2 — see its own
section near the bottom of this file). This is a **frontend-only** document about a
**frontend-only** layer — it does not replace, restate, or override the backend's own
`docs/COMPLIANCE_RISK.md` (`Project-lab-backend` repo), which documents
`compliance/engine.go`'s server-side rules in full. This file cross-references that
document below rather than duplicating it; `Project-lab-backend/docs/COMPLIANCE_RISK.md`
itself was **not modified** by this branch — this branch's scope is `Project-lab-frontend`
only (see this repo's `CLAUDE.md` and the branch's own prompt), and editing another repo's
docs from here wasn't asked for or authorized. If the two ever need to be cross-linked from
the backend side too, that's a separate, explicit ask.

## What this actually is

`risk-explanation.service.ts` does not compute risk. It reads the outputs of two things
that already compute risk — `site-attributes.util.ts`'s `deriveSiteCapabilityRiskFlags`
(operational) and `compliance-risk.service.ts`'s `ComplianceCell[]` (compliance, computed
server-side by `compliance/engine.go`) — and turns them into one consistent shape
(`RiskVerdict`/`RiskFactor`/`NotEvaluatedItem`, in `models.ts`) so every screen can explain
a risk badge the same way instead of each screen inventing its own explanation UI.

## Factors, points, and severity

| Factor | Domain | Severity | Points | Source |
|---|---|---|---|---|
| Site-capability conflict (cold-chain or controlled-substance) | Operational | `blocker` | -40 | `deriveSiteCapabilityRiskFlags` |
| Operational alert (`stop.alertNote`, tone = negative) | Operational | `blocker` | -30 | `LaneStop.alertNote` |
| Operational alert (tone = warning) | Operational | `minor` | -10 | `LaneStop.alertNote` |
| Certificate `not_held` or `expired` | Compliance | `blocker` | -30 | `ComplianceCell.status` |
| Certificate `unknown` | Compliance | `unknown` | -15 | `ComplianceCell.status` |
| Certificate `expiring_soon` | Compliance | `minor` | -5 | `ComplianceCell.status` |
| Certificate `valid` | Compliance | `positive` | +5 | `ComplianceCell.status` |

`score` is `100 + sum(points)`, clamped to `[0, 100]`. It's shown in the explanation panel
for transparency, but **it is not what decides the level** — see below.

## Level thresholds

Arithmetic-only level (from `score` alone, before any override):

| score | arithmetic level |
|---|---|
| >= 80 | `low` |
| >= 50 | `medium` |
| < 50 | `high` |

Arithmetic alone can never reach `blocked` — see the priority rule below.

## Priority rule: blockers override arithmetic

Applied in this order, each one only ever pushing the level up (worse), never down:

1. **Coverage below 60%** (`coverage < 0.6`) short-circuits everything else: level is
   `insufficient_data`, full stop. A lane/stop nobody evaluated must never look "safe"
   just because nothing bad was found — nothing was looked at.
2. **Any `unknown`-severity factor** raises the level to at least `medium`.
3. **Any compliance blocker** (`not_held`/`expired`) raises the level to at least `high`.
4. **Any site-capability-conflict blocker** forces the level to `blocked`, unconditionally
   — no positive factor, however large, can lower it. This is the one case with no
   "at least" — a direct capability conflict (e.g. ambient storage for a cold-chain
   requirement) means the shipment plan is not physically possible as configured, which
   arithmetic has no business overruling.

This is why a lane with five `valid` certificates (+25 points, arithmetic says `low`) and
one `expired` certificate (-30 points) still reports `high`, not a blended "mostly fine":
see `risk-explanation.service.spec.ts`'s "adding one blocker... raises the level
regardless of the point sum" test.

## `unknown` vs `not_held` — why they're different severities

`not_held` means the compliance engine looked and found no matching
`company_certifications` row at all — a definite, confirmed gap. `unknown` means a record
exists but isn't yet trustworthy as evidence (see `compliance/engine.go`'s
document-and-verification gate, `Project-lab-backend/docs/COMPLIANCE_RISK.md`) — a
self-declared certificate with no attached document, or a document nobody with
`auditor_qa`/`admin` has signed off on yet. Both are real risk, but they are not the same
kind of gap: `not_held` says "this will not pass," `unknown` says "this might pass, we
can't tell yet." Collapsing them to one severity would erase that distinction for exactly
the audience (compliance reviewers) who most need it. This is also why `unknown` is
**always** included as its own factor and **always** raises the level to at least
`medium` — the alternative (silently treating unconfirmed as fine) is the specific bug
this whole branch exists to fix: a stop card showing `RISK LOW` next to a real, unresolved
question.

## Where the operational model ends and compliance begins

- **Operational** (`buildStopOperationalVerdict`): does this stop's *site* physically
  support what this shipment needs — cold-chain capacity, controlled-substance storage.
  Entirely deterministic/local data (`site-attributes.util.ts`; see its own doc comment on
  why these are demo-quality stand-ins, not real site records). Always fully "evaluated"
  (`coverage` is always `1`) — there is no missing-data state in this domain, since the
  attributes are always computable.
- **Compliance** (`buildStopComplianceVerdict` / `buildLaneComplianceVerdict`): does the
  company actually holding this stop/leg hold the certifications the product requires, and
  are they still valid. Computed server-side (`compliance/engine.go`), fetched via
  `compliance-risk.service.ts`. Can genuinely be "not evaluated" (no company linked, lane
  never sent through Evaluate Compliance, or the fetch is still loading/errored) — this is
  where `coverage` and `NotEvaluatedItem` actually do work.
- **`risk-engine.service.ts`** (a third, older thing): the LANE-level composite
  operational score (`riskScore`/`healthScore`/`riskClass`) used for lane cards/badges
  elsewhere. This branch does not touch it, extend it, or feed its output into
  `RiskVerdict` — it already has its own doc comment explaining why operational and
  compliance risk must never be averaged into one number, and that rule applies here too.
  `buildStopOperationalVerdict` reads the *same underlying* `deriveSiteCapabilityRiskFlags`
  data `risk-engine.service.ts` already folds into its lane score, but the two computations
  stay independent — a verdict built by this file is not guaranteed to move in lockstep
  with `risk-engine.service.ts`'s own number, by design.

## Rule for showing both models on one screen

Never render operational and compliance risk under one unlabeled badge. Every place this
branch shows a `RiskVerdict`, the caller passes an explicit `domainLabel` ("Operational
risk" or "Compliance risk") into `risk-explanation`'s header — see
`lane-overview.component.ts`'s `openOperationalExplanation`/`openComplianceExplanation`.
If a future screen wants to show both at once for the same stop, the pattern is two
separate badges/buttons opening two separate verdicts (as lane-overview's stop card
already does — "Operational risk" chip and the Certifications section's own "?" button),
not one composite badge. Nothing in this codebase currently merges them into a single
displayed value, and this document is the place that rule should be checked against if
that's ever proposed.

## Known gaps (see docs/UI_AUDIT_2026-08-17.md for the full audit)

- `analysis` and `compliance-report` pages still do not call into `risk-explanation`
  (round 4 audit: reconfirmed by grep, zero matches in either page). `lane-editor`'s
  stop card DOES call it (`buildStopOperationalVerdict`, wired since this section was
  first written) alongside `lane-overview` — the "only lane-overview" framing below is
  stale and corrected here. The model and component are ready; wiring `analysis` and
  `compliance-report` is unstarted work, not a design limitation.
- `buildLaneComplianceVerdict` exists and is tested but isn't yet called from anywhere in
  the UI — `lane-overview` only builds STOP-level verdicts today. A lane-level badge
  (e.g. on the map header, alongside the Score chip) would use it directly.
- Coverage for a compliance verdict is per-stop binary (evaluated or not) — it doesn't
  weight by how many certificates were required at that stop. A stop with 1 of 5 required
  certs `unknown` counts the same as a stop with 5 of 5 `unknown` for coverage purposes
  (though both still individually surface every unknown cert as its own factor).
- **`unverified_site` is not yet a `NotEvaluatedItem` reason; `company_not_linked` now
  is (round 4 audit correction — this bullet previously claimed neither was wired).**
  `complianceNotEvaluated` (`risk-explanation.service.ts`) already returns
  `{ notEvaluated: [{ scope: 'stop', refId, reason: 'company_not_linked' }], coverage: 0 }`
  when `!compliance.companyLinked`, and `buildStopComplianceVerdict` calls it directly —
  covered by `risk-explanation.service.spec.ts`. `unverified_site` is genuinely still
  unwired: no `NotEvaluatedReason` for it exists anywhere in `models.ts`.
  `lane-builder.component.html`'s custom-site fallback input shows an inline "Unverified
  site — excluded from evaluation coverage until linked to a real company" hint at entry
  time, and `checkTemperatureCapabilityConflict` (`site-attributes.util.ts`) already
  refuses to claim compatibility for an `unspecified` site capability — but neither of
  those facts is threaded through to `buildStopComplianceVerdict`/
  `buildStopOperationalVerdict` as an actual `NotEvaluatedItem` with `coverage` reduced;
  a stop with a free-text/unverified site can still show a normal-looking `RiskVerdict`
  with full coverage today. Doing this properly needs `LaneStop`/`ComplianceCell` to carry
  whether the site behind them is catalog-linked or free-text, which isn't part of either
  wire shape yet — that's backend-adjacent plumbing (a `company_id IS NULL` /
  `unverified_site` flag on the assessed stop), not something `risk-explanation.service.ts`
  can infer from data it's never given. Left as a known, disclosed gap rather than
  quietly claimed as done; the UI-level warning at entry time is real and shipped, the
  formal coverage/NotEvaluatedItem wiring is not.

## The written Risk Analysis report (Блок 4, round 2)

`lane-risk-analysis.service.ts`'s `buildLaneRiskAnalysis` produces one `LaneRiskAnalysis` —
a whole-lane, whole-route write-up shown in a panel on `Evaluate Compliance` click
(lane-builder) and exportable as Markdown. It deliberately does two things this file's own
Блок 3 section says never to do casually — reconciled here explicitly, not glossed over:

- **It produces ONE `laneLevel` spanning both domains.** This is `worseLevel(operational,
  compliance)` — a MAX over two ALREADY-FINAL, independently-computed ordinal levels (each
  still built the normal way, via `buildVerdictFromFactors`, one call per domain). It never
  sums or averages a score across domains, and every row underneath (`blockers`,
  `stopRows`) still names its own domain (`'Operational' | 'Compliance'`) explicitly. The
  rule this file states elsewhere — no *displayed chip* may blend the two — is unchanged;
  this is a written synthesis document answering "what's the bottom line for this lane",
  a different kind of artifact with a different job.
- **Origin/destination sites now get a capability-conflict check they never had before.**
  Found while wiring the report: `checkpointCapabilityConflict` (Блок 2) only ever covered
  checkpoints; origin/destination sites use the same shared Temperature Control field but
  had no conflict check at all. Since this round's own grounding screenshot has its
  conflict on the DESTINATION stop ("dhl office, Brussels"), the report couldn't be correct
  without `originSiteCapabilityConflict`/`destSiteCapabilityConflict`
  (`lane-builder.component.ts`) plus their own accepted-exception UI — a real, disclosed
  Block 2 completion, not scope creep.

**Determinism** (rule 4.5): `buildLaneRiskAnalysis` is a pure function — same
`LaneRiskAnalysisStopInput[]` + service level + accepted exceptions + timestamp always
produces the identical report object (`lane-risk-analysis.service.spec.ts`'s own
determinism test asserts this directly with `toEqual`). No branch of the generator
hand-writes a sentence for a specific scenario; `decidingSummary` is assembled from
whichever factors actually won the priority rule, for whatever stops actually triggered
them.

**Persistence — "saved together with the assessment so it can be compared to a previous
one".** Deliberately NOT built as separate stored text. The report is a pure function of
the `ComplianceAssessment` that was just fetched — regenerating it later from that same
snapshot (`lane_assessments`, already persisted server-side per assessment) always
reproduces the identical report, by the determinism property above. Storing a redundant
text copy would only risk drifting out of sync with a future `RULES_VERSION` bump. **What
this does NOT yet cover, disclosed rather than silently assumed away:** the operational
half of the report (site-capability conflicts, accepted exceptions) is built from the
lane-builder's own DRAFT state (`builderOriginLoc`, `checkpointCapabilityConflict`, etc.),
which is local-only and never sent to the backend — so re-opening a PAST snapshot from
`compliance-report.component.ts` could only ever regenerate the COMPLIANCE half of the
report, not the operational half. Wiring the Risk Analysis panel into
`compliance-report.component.ts`'s snapshot viewer is unstarted work, left as a known gap
for the same reason the CSV/PDF export gaps were disclosed in earlier rounds rather than
quietly claimed complete.
