import { test, expect } from '@playwright/test';
import { isBackendReachable, BACKEND_NOT_REACHABLE_MESSAGE } from './helpers';

// Блок 4, scenario 3: the expiring-certifications screen (Блок 3, round 3)
// was merged into compliance-report's certificate directory (round 4,
// Блок 2) — the standalone /expiring route now redirects here, and the
// window grouping (expired/0-30/31-60/61-90) became a filter instead of
// the whole page. This test now covers both: the redirect, and the real
// seeded certificates landing in their correct windows.
//
// Seed data: migrations/0009/0010's GDP-BETA-001 and GDP-EPSILON-001 used
// to drift out of their intended windows as real time passed (see round 4's
// docs/PROJECT_AUDIT.md finding #1). migrations/0027_relativize_demo_dates.sql
// fixed this — Beta is now permanently `expires_at = now() - 30 days`
// (always in the "Expired" window, never drifts back), and Epsilon is
// `now() + 52 days` at the moment that migration ran (stays in
// "expiring_soon" for roughly 30 days after that, then itself becomes
// "Expired" — a real, expected transition documented in that migration's
// own comment, not a bug). Beta's window is asserted directly; Epsilon is
// only asserted to appear somewhere on the page, the same honest
// "confirmed present, not pinned to an exact window" approach the original
// version of this test used for the same reason.
test('old /expiring URL redirects into the merged certificate directory', async ({ page }) => {
  test.skip(!(await isBackendReachable()), BACKEND_NOT_REACHABLE_MESSAGE);

  await page.goto('/expiring');
  await expect(page).toHaveURL(/\/compliance-report$/);
});

test('certificate directory shows real seeded certifications, filterable by window', async ({ page }) => {
  test.skip(!(await isBackendReachable()), BACKEND_NOT_REACHABLE_MESSAGE);

  await page.goto('/compliance-report');

  await expect(page.getByRole('heading', { name: 'Compliance Reports' })).toBeVisible();

  // Default view ("All") shows every window's section on one page — Beta
  // (permanently expired since migration 0027) must be in the Expired
  // section specifically, not merely present somewhere.
  const expiredWindow = page.locator('.expiring-window', { hasText: 'Expired' });
  await expect(expiredWindow.getByText('Beta Cold Warehouse')).toBeVisible({ timeout: 15_000 });

  // Epsilon must appear SOMEWHERE on the page (not silently dropped) —
  // whichever window its real expiry date actually falls into today.
  await expect(page.getByText('Epsilon Cross-Dock Hub')).toBeVisible();

  // The window filter narrows the table down to one section without
  // losing the tab control itself or the Unknown/Not Held section, which
  // is not part of any window bucket.
  await page.getByRole('tab', { name: /^Expired/ }).click();
  await expect(expiredWindow.getByText('Beta Cold Warehouse')).toBeVisible();
  await expect(page.getByText('Unknown / Not Held')).toBeVisible();
});

test('sidebar "What\'s Expiring" link opens the certificate directory pre-filtered to 0-30 days', async ({ page }) => {
  test.skip(!(await isBackendReachable()), BACKEND_NOT_REACHABLE_MESSAGE);

  await page.goto('/compliance-report');
  await page.getByRole('link', { name: /What's Expiring/ }).click();

  await expect(page).toHaveURL(/\/compliance-report\?window=0-30$/);
  await expect(page.getByRole('tab', { name: /^0-30 days/, exact: false })).toHaveAttribute('aria-selected', 'true');
});
