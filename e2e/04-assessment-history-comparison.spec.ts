import { test, expect } from '@playwright/test';
import { isBackendReachable, BACKEND_NOT_REACHABLE_MESSAGE } from './helpers';

// Блок 4, scenario 4: two snapshots taken back to back create two real
// history entries, and the comparison panel (Блок 2) opens automatically
// after the second one — no manual "now go compare" step needed.
test('two assessments in a row create two history entries and open a comparison', async ({ page }) => {
  test.skip(!(await isBackendReachable()), BACKEND_NOT_REACHABLE_MESSAGE);

  await page.goto('/compliance-report/3');
  await expect(page.locator('.compliance-matrix').first()).toBeVisible({ timeout: 15_000 });

  await page.getByRole('button', { name: /^Save snapshot$/ }).click();
  await expect(page.getByRole('button', { name: /^Save snapshot$/ })).toBeVisible({ timeout: 15_000 });

  await page.getByRole('button', { name: /^Save snapshot$/ }).click();
  // saveSnapshot() auto-loads the diff against the immediately-prior
  // snapshot once there is one to compare against.
  await expect(page.getByText('What changed since the previous assessment')).toBeVisible({ timeout: 15_000 });

  await page.getByRole('button', { name: /History \(\d+\)/ }).click();
  const historyCount = await page.locator('.snapshot-history-row').count();
  expect(historyCount).toBeGreaterThanOrEqual(2);
});
