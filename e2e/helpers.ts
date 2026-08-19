import { Page } from '@playwright/test';

// Блок 4 item 2: check the backend is actually reachable before a scenario
// tries to use it — a clear skip message beats a cascade of unrelated-
// looking timeouts when :8080 just isn't running.
export async function isBackendReachable(): Promise<boolean> {
  try {
    // /api/lanes with no Authorization header returns 401, not a network
    // error — that 401 IS the "the server is up" signal, we don't need
    // (or want) to authenticate for this check.
    const res = await fetch('http://localhost:8080/api/lanes', { method: 'GET' });
    return res.status === 401 || res.ok;
  } catch {
    return false;
  }
}

export const BACKEND_NOT_REACHABLE_MESSAGE =
  'Backend not reachable on http://localhost:8080 — start it first (see Project-lab-backend, `go run .`).';

// The real seed account every scenario logs in as — see
// Project-lab-backend/migrations/0009_seed_demo_data.sql.
export const DEMO_EMAIL = 'compliance-demo@example.com';
export const DEMO_PASSWORD = 'compliance-demo-2026';

/** Logs in through the real form — this app's auth calls the real Go backend, not a fake/local check (see auth.component.html's own on-screen note). */
export async function loginAsDemoUser(page: Page): Promise<void> {
  await page.goto('/auth');
  // authMode() defaults to 'create' (sign-up) — verified against the
  // component, not assumed — so the form starts on "Sign up for an
  // account" and has to be switched to login mode first.
  await page.getByRole('button', { name: 'Already have an account? Login' }).click();
  await page.getByLabel('Email address').fill(DEMO_EMAIL);
  await page.getByLabel('Password').fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Login to Portal' }).click();
  await page.waitForURL(/\/lane-builder/, { timeout: 15_000 });
}
