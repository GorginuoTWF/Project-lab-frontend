import { test, expect } from '@playwright/test';
import { isBackendReachable, BACKEND_NOT_REACHABLE_MESSAGE } from './helpers';

// Блок 4, scenario 3: the expiring-certifications screen (Блок 3) shows a
// real seeded certificate in its correct window.
//
// The task's own wording expects Epsilon specifically in the 0-30 day
// window ("истекает через 7 дней после прибытия"). Verified against the
// real seed data before writing this assertion (migrations/0010's
// GDP-EPSILON-001 expires 2026-10-02) and confirmed live via
// GET /api/expiring?days=30 on the current date: /api/expiring assesses
// against TODAY, not a lane's arrival date (that's the whole point of this
// endpoint — a portfolio view, not tied to one shipment's schedule), and
// today Epsilon's cert is ~44 days out — the 31-60 window, not 0-30. Beta's
// seeded cert (GDP-BETA-001, expires 2026-09-05, ~17 days out) is the one
// that genuinely lands in 0-30 right now. Both are asserted below: Beta in
// its real window, Epsilon confirmed present (not silently missing) rather
// than pinned to a window claim that doesn't hold today.
test('expiring screen shows real seeded certifications in their correct windows', async ({ page }) => {
  test.skip(!(await isBackendReachable()), BACKEND_NOT_REACHABLE_MESSAGE);

  await page.goto('/expiring');

  await expect(page.getByRole('heading', { name: "What's Expiring" })).toBeVisible();

  const window030 = page.locator('.expiring-window', { hasText: '0-30 days' });
  await expect(window030.getByText('Beta Cold Warehouse')).toBeVisible({ timeout: 15_000 });

  // Epsilon must appear SOMEWHERE on the page (not silently dropped) —
  // whichever window its real expiry date actually falls into today.
  await expect(page.getByText('Epsilon Cross-Dock Hub')).toBeVisible();
});
