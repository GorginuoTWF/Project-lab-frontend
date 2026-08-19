import { test, expect } from '@playwright/test';
import { isBackendReachable, BACKEND_NOT_REACHABLE_MESSAGE } from './helpers';

// Блок 4, scenario 2: the seeded demo lane (migrations/0009_seed_demo_data.sql
// — lane #3 for the compliance-demo account) was originally built to show
// all five statuses at once. Round 2's Block 1 changed the assessment
// anchor to "now" plus cumulative lead time (docs/COMPLIANCE_RISK.md,
// Project-lab-backend), which made the fixed calendar expiry dates the
// original seed used drift out of sync over real time — round 4's audit
// caught this already happening (Beta had drifted from 'expired' to
// 'expiring_soon') and fixed it with migrations/0027_relativize_demo_dates.sql,
// which re-anchors those dates to now() so all five statuses hold
// indefinitely again (see that migration's own comment for the one
// exception — expiring_soon is inherently transient and will itself decay
// to expired again after ~30 days). Verified live after that fix
// (GET /api/lanes/3/risk-assessment) before writing this assertion.
test('compliance report matrix shows all five distinct statuses, and an unknown cell opens a real explanation', async ({ page }) => {
  test.skip(!(await isBackendReachable()), BACKEND_NOT_REACHABLE_MESSAGE);

  await page.goto('/compliance-report/3');

  await expect(page.locator('.compliance-matrix').first()).toBeVisible({ timeout: 15_000 });

  for (const status of ['valid', 'expired', 'unknown', 'not_held', 'expiring_soon']) {
    await expect(page.locator(`.matrix-cell-trigger .status-chip--${status}`).first()).toBeVisible();
  }

  await page.locator('.matrix-cell-trigger .status-chip--unknown').first().click();

  const panel = page.locator('.detail-panel');
  await expect(panel).toBeVisible();
  // Real content, not an empty overlay — the certification name/code the
  // clicked cell actually belongs to.
  await expect(panel.getByText(/GDP|Good Distribution Practice/).first()).toBeVisible();
});
