import { defineConfig, devices } from '@playwright/test';

/**
 * Блок 4 (round 3): the first time this project's UI has ever been driven
 * by a browser instead of relying on green ng build/ng test alone — a
 * build proves the code compiles, not that a button does anything.
 *
 * webServer starts `ng serve` itself, so `npm run e2e` is a single command
 * — no separate "remember to start the dev server first" step. The
 * backend on :8080 is NOT started here (see e2e/global-setup.ts): tests
 * check for it themselves and skip with a clear message if it's not up,
 * rather than a cascade of unrelated-looking failures.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false, // scenarios share backend state (companies/lanes) — parallel runs would race each other
  retries: 0,
  reporter: [['html', { open: 'never', outputFolder: 'playwright-report' }], ['list']],
  use: {
    baseURL: 'http://localhost:4200',
    trace: 'retain-on-failure',
    screenshot: 'on',
  },
  outputDir: 'e2e/screenshots',
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth/user.json' },
      dependencies: ['setup'],
    },
  ],
  webServer: {
    command: 'npx ng serve',
    url: 'http://localhost:4200',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
