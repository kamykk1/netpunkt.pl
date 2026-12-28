import { defineConfig, devices } from '@playwright/test';

/**
 * Proste testy E2E — wymagają działającego frontendu (vite preview).
 * W CI: npm run build && npm run test:e2e
 */
const hasTestAccount = Boolean(process.env.E2E_TEST_EMAIL?.trim() && process.env.E2E_TEST_PASSWORD);
const chromiumProject = {
  name: 'chromium',
  testIgnore: /auth\.setup\.js/,
  use: { ...devices['Desktop Chrome'] },
};
if (hasTestAccount) {
  chromiumProject.dependencies = ['setup'];
  chromiumProject.use.storageState = 'playwright/.auth/user.json';
}

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: !process.env.E2E_SERIAL,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.E2E_SERIAL || process.env.CI ? 1 : undefined,
  reporter: [['list']],
  timeout: process.env.E2E_SERIAL ? 180_000 : 60_000,
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:4173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: hasTestAccount
    ? [
        { name: 'setup', testMatch: /auth\.setup\.js/ },
        chromiumProject,
      ]
    : [chromiumProject],
  webServer: process.env.PLAYWRIGHT_SKIP_SERVER
    ? undefined
    : {
        command: 'npm run preview -- --host 127.0.0.1 --port 4173',
        url: 'http://127.0.0.1:4173',
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});