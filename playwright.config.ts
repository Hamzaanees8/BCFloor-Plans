import path from 'path';
import dotenv from 'dotenv';
import { defineConfig, devices } from '@playwright/test';

dotenv.config({ path: path.resolve(__dirname, 'e2e/.env.e2e') });

/**
 * Playwright E2E configuration for BCF Booking, Calendar, Travel & Breaks UI Suite.
 *
 * Install once:
 *   npm install -D @playwright/test dotenv
 *   npx playwright install chromium
 *
 * Run all tests:
 *   npx playwright test
 *
 * View HTML report:
 *   npx playwright show-report
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false, // Keep sequential by default to avoid DB slot contention
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  timeout: 120_000,
  expect: {
    timeout: 20_000,
  },
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    [
      './e2e/reporters/executiveReporter.ts',
      {
        outputFile: 'e2e-reports/client-summary.html',
        title: 'BCF Booking & Scheduling — QA Verification Report',
        subtitle:
          'Plain-English verification summary with visual proof for business & client teams',
      },
    ],
  ],
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'on',
    timezoneId: 'America/Vancouver',
    viewport: { width: 1440, height: 900 },
    launchOptions: {
      slowMo: Number(process.env.E2E_SLOW_MO || 200),
    },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
