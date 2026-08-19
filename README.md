# Frontend

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.2.0.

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
3. The "What's Expiring" screen (Блок 3) shows real seeded certifications
   in their correct time windows.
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

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
