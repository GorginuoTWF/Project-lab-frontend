# Project-lab-frontend

An Angular 21 supply-chain risk portal ("4VISO Risk Intelligence Portal"). It began as an
Angular CLI tutorial (see `MISTAKES_FIXED.md` for that history) and grew into two genuinely
different things sharing one app shell:

- **A real, backend-connected compliance domain** — `compliance-report` (certificate directory
  + per-lane compliance matrix, merged with the former standalone "What's Expiring" screen in
  round 4) talks to `Project-lab-backend`'s Postgres-backed API (`core/compliance-risk.service.ts`)
  for real company certifications, expiry tracking, and frozen assessment snapshots.
- **A self-contained lane-planning prototype** — `lane-builder`, `lane-editor`, `all-lanes`,
  `analysis`, `lane-overview` keep their entire state in the browser's `localStorage`
  (`core/lane-workspace.store.ts`) and compute their own **operational** risk client-side
  (`core/risk-engine.service.ts` — route/transport factors). This is a separate measure from
  the backend's **compliance** risk and the two are deliberately never merged into one number
  (see `docs/RISK_MODEL.md`).

This split is a documented, deliberate scope decision (`Project-lab-backend/docs/NEXT_STEPS.md`
has the full plan for porting the rest to the real backend, never executed), not an accident.

## Stack

Angular 21 (standalone components, signals, `ChangeDetectionStrategy.OnPush` throughout), RxJS,
no UI component library — every control is hand-built against `src/styles.css`'s shared design
tokens. **Vitest** for unit tests, **Playwright** for e2e. No state-management library — page
state lives in small, focused services/stores under `core/` (`session.store.ts`,
`lane-workspace.store.ts`, `compliance-risk.service.ts`, `risk-engine.service.ts`,
`risk-explanation.service.ts`).

## Pages

| Route | Backed by |
|---|---|
| `/auth` | Real backend login/register (`session.store.ts` → `core/auth.service.ts` → `POST /api/login`/`/register`) |
| `/compliance-report`, `/compliance-report/:laneId` | Real backend — certificate directory (window-filterable: all/expired/0-30/31-60/61-90 days) + per-lane stop×cert compliance matrix, snapshot history, diffing, CSV export, document upload/verification |
| `/lane-builder`, `/lane-editor`, `/all-lanes`, `/analysis`, `/lane-overview` | `localStorage` prototype — route planning, client-side operational risk scoring, an interactive SVG world map |
| `/expiring` | Redirects to `/compliance-report` (merged in round 4 — see that page's window filter) |

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

Блок 4 (round 3): the first time this UI has been driven by a real browser
instead of relying on green `ng build`/`ng test` alone — a build proves the
code compiles, not that a button does anything.

**What needs to be running first:**
- The backend, on `:8080` — from `Project-lab-backend`, `go run .`. The
  suite checks for it itself (`e2e/helpers.ts`'s `isBackendReachable`) and
  skips every scenario with a clear message if it isn't up, rather than a
  cascade of unrelated-looking timeouts.
- The frontend dev server is started automatically by Playwright itself
  (`playwright.config.ts`'s `webServer`) — no separate `ng serve` step.

**Run it:**

```bash
npm run e2e
```

The suite logs in once (`e2e/auth.setup.ts`) and reuses that session across
all four scenarios — the backend rate-limits repeated login attempts
(`Project-lab-backend/rate_limit.go`), which four independent fresh logins
in one run genuinely tripped during development of this suite.

**Scenarios** (`e2e/0N-*.spec.ts`):
1. A route with a real, unresolved compliance blocker at its destination
   shows a genuine "what would unblock this" candidate after Evaluate
   Compliance (Блок 1).
2. The compliance report matrix renders real, distinct certificate
   statuses, and clicking a cell opens an explanation panel with actual
   content, not an empty overlay.
3. The certificate directory (compliance-report; the former standalone
   "What's Expiring" screen was merged into it in round 4) shows real
   seeded certifications in their correct expiry windows, the window
   filter narrows the table correctly, the old `/expiring` URL redirects
   here, and the sidebar's "What's Expiring" link opens it pre-filtered.
4. Saving two assessment snapshots in a row creates two history entries
   and opens a "what changed" comparison (Блок 2).

**Screenshots:** every test captures one on completion (pass or fail) into
`e2e/screenshots/` — gitignored, regenerated every run. One clean passing
set is deliberately committed at `e2e/screenshots-reference/` for the
report. Trace files for any failure are captured too
(`npx playwright show-trace <path>` to inspect one).

**A verified premise correction, not a guess:** the task description this
suite was built from assumed a couple of things about the running app that
turned out not to hold — checked live, not asserted from the task's own
wording. Where a scenario's assertions differ from the literal task text
(e.g. which certificate falls in which expiry window today, or that
Evaluate Compliance never literally produces the word "BLOCKED" — that
belongs to a different, disconnected risk domain, see
`docs/RISK_MODEL.md`), the spec file's own comments explain what was found
and why the assertion was written the way it was.

## What's implemented

- The full compliance-report domain: certificate directory with window filtering, per-lane
  compliance matrix with a click-through explanation panel, assessment snapshot history +
  rules-version-aware diffing, CSV export, document upload/download/integrity check,
  auditor verification, remediation suggestions for a blocked stop/leg.
- The lane-planning prototype: route builder with an interactive world map, operational risk
  scoring with a full factor breakdown (`shared/risk-explanation/`), a written whole-lane risk
  analysis report, global search across lanes/stops.
- Real JWT-backed auth calling the real Go backend (not a fake/local check).
- A Playwright e2e suite (see below) and a Vitest unit suite covering the pure utility/service
  layer (`core/*.util.ts`, `core/*.service.ts`).

## What's deliberately not implemented

- **No backend persistence for the lane-planning prototype pages** — `lane-builder`,
  `lane-editor`, `all-lanes`, `analysis`, `lane-overview` stay `localStorage`-only. See
  `Project-lab-backend/docs/NEXT_STEPS.md` for the schema/endpoint/effort plan, never executed.
- **Operational risk and compliance risk are never combined into one score** — a deliberate
  domain-modeling decision (`docs/RISK_MODEL.md`), not a missing feature.
- **`docs/UI_AUDIT_2026-08-17.md` / `docs/UI_AUDIT_2026-08-19.md`** are dated point-in-time
  audit snapshots, not living documents — check `Project-lab-backend/docs/PROJECT_AUDIT.md`
  (round 4, the latest) for current known gaps and dead code.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
