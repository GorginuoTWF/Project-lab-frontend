import { test, expect } from '@playwright/test';
import { isBackendReachable, BACKEND_NOT_REACHABLE_MESSAGE } from './helpers';

// Блок 4, scenario 1: build a route whose destination company has a real,
// unresolved compliance blocker, run Evaluate Compliance, and confirm the
// explanation is visible AND names a real suggested replacement (Blok 1).
//
// A note on what this scenario does NOT test, verified against the actual
// code rather than assumed from the task's own wording: the task describes
// "wait for a BLOCKED verdict". This app has two entirely separate notions
// of risk (see Project-lab-frontend/docs/RISK_MODEL.md) — an OPERATIONAL
// "blocked" verdict (a site-capability conflict, computed 100% client-side
// from a synthetic hash, shown on lane-overview's stop cards) and
// COMPLIANCE status (not_held/expired/unknown/valid/expiring_soon,
// computed server-side, shown by Evaluate Compliance here in the builder).
// Evaluate Compliance never produces the literal word "BLOCKED" — that
// belongs to the other, disconnected domain. This scenario instead proves
// the real thing Evaluate Compliance DOES produce: a genuine not_held
// blocker with a visible reason, and — this round's own new feature — a
// real "what would unblock this" panel naming an actual, valid alternative
// company (migrations/0025's seeded Brussels pair).
test('blocked stop shows a real remediation candidate after Evaluate Compliance', async ({ page }) => {
  test.skip(!(await isBackendReachable()), BACKEND_NOT_REACHABLE_MESSAGE);

  await page.goto('/lane-builder');

  // The builder opens on a mode-selection step (Create New Lane Group / Add
  // Route to Existing Lane) — the actual form only renders once one is
  // picked. Found live; not documented in the task's own scenario wording.
  await page.getByRole('button', { name: /Create New Lane Group/ }).click();

  await page.getByLabel(/Lane Label/).fill('E2E Blocked Stop Scenario');
  await page.getByLabel(/^Product/).selectOption({ label: 'Cold-chain vaccine batch (demo)' });

  // Origin: Toronto.
  const originInput = page.locator('input[placeholder="Search city or airport..."]').first();
  await originInput.fill('Toronto');
  await page.getByRole('button', { name: /Toronto, Canada/ }).click();

  // Destination: Brussels.
  const destInput = page.locator('input[placeholder="Search city or airport..."]').nth(1);
  await destInput.fill('Brussels');
  await page.getByRole('button', { name: /Brussels, Belgium/ }).click();

  // Temperature Control defaults to "2C - 8C (Cold Chain)" — found live that
  // this trips the OPERATIONAL site-capability guard added at the end of
  // round 2 for Brussels (its synthetic capability hashes to 'ambient',
  // which doesn't cover cold-chain), blocking Evaluate Compliance entirely
  // with "Resolve or accept the site-capability conflict at Brussels".
  // That guard is real and correct — but it's a DIFFERENT feature from the
  // one this scenario tests (Blok 1's compliance remediation). Switching to
  // Ambient avoids that conflict so the compliance-domain blocker below can
  // actually be evaluated.
  await page.getByLabel('Temperature Control').selectOption({ label: '15C - 25C (Ambient)' });

  // Assign real Compliance Companies to both stops (Alpha already holds a
  // valid GDP record — see migrations/0009 — so it never becomes a second,
  // distracting blocker of its own).
  await page.getByLabel('Compliance Company').first().selectOption({ label: 'Alpha Pharma Manufacturing (manufacturer)' });
  await page.getByLabel('Compliance Company').last().selectOption({ label: 'Brussels Bonded Storage Ltd (warehouse)' });

  // Without a lead time on the leg, the destination's ETA can't be
  // computed at all (round 2's Block 1) and the cell reads "unknown", not
  // "not_held" — found live while writing this scenario. A real duration
  // is required for the actual not_held compliance gap to surface.
  await page.getByLabel(/Expected Duration \(Hours\)/).fill('12');

  await page.getByRole('button', { name: 'Evaluate Compliance' }).click();

  // The compliance status readout resolves once the backend responds.
  await expect(page.getByText(/Doesn't comply/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/Brussels Bonded Storage Ltd/).last()).toBeVisible();

  // Blok 1's own new feature: a real "what would unblock this" candidate,
  // never a placeholder — the exact company migration 0025 seeded to be a
  // genuinely valid replacement (same city, holds GDP, verified, documented).
  await expect(page.getByText('What would unblock this:')).toBeVisible();
  await expect(page.locator('.remediation-block').getByText(/Brussels Cold Chain Partners/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Use this company' })).toBeVisible();
});
