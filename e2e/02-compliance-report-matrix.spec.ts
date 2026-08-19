import { test, expect } from '@playwright/test';
import { isBackendReachable, BACKEND_NOT_REACHABLE_MESSAGE } from './helpers';

// Блок 4, scenario 2: the seeded demo lane (migrations/0009_seed_demo_data.sql
// — lane #3 for the compliance-demo account) was originally built to show
// all five statuses at once, back when assessment was anchored to each
// stop's own fixed 2026-09 planned arrival date. Verified live before
// writing this assertion (GET /api/lanes/3/risk-assessment) that this no
// longer holds exactly: round 2's Block 1 changed the assessment anchor to
// "now" plus cumulative lead time (docs/COMPLIANCE_RISK.md,
// Project-lab-backend), so as real time passes the lane's actual status mix
// drifts away from the five distinct statuses the migration comment
// describes — today it's valid/expiring_soon/unknown/not_held, with no
// stop currently landing on "expired". Asserted against what the lane
// genuinely shows right now, not the stale five-status claim.
test('compliance report matrix shows real, distinct statuses, and an unknown cell opens a real explanation', async ({ page }) => {
  test.skip(!(await isBackendReachable()), BACKEND_NOT_REACHABLE_MESSAGE);

  await page.goto('/compliance-report/3');

  await expect(page.locator('.compliance-matrix').first()).toBeVisible({ timeout: 15_000 });

  for (const status of ['valid', 'unknown', 'not_held', 'expiring_soon']) {
    await expect(page.locator(`.matrix-cell-trigger .status-chip--${status}`).first()).toBeVisible();
  }

  await page.locator('.matrix-cell-trigger .status-chip--unknown').first().click();

  const panel = page.locator('.detail-panel');
  await expect(panel).toBeVisible();
  // Real content, not an empty overlay — the certification name/code the
  // clicked cell actually belongs to.
  await expect(panel.getByText(/GDP|Good Distribution Practice/).first()).toBeVisible();
});
