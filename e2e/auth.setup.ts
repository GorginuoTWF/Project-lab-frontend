import { test as setup } from '@playwright/test';
import { loginAsDemoUser } from './helpers';

// Logs in ONCE and saves the resulting localStorage (aviso-portal-token/
// aviso-portal-user) so every scenario reuses it instead of hitting the
// real login endpoint on its own — the backend rate-limits repeated login
// attempts (Etap 6, Project-lab-backend), which four independent fresh
// logins in one run tripped during development of this suite. Standard
// Playwright "reuse signed-in state" pattern.
const authFile = 'e2e/.auth/user.json';

setup('authenticate as the demo user once', async ({ page }) => {
  await loginAsDemoUser(page);
  await page.context().storageState({ path: authFile });
});
