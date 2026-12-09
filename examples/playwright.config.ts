import { defineConfig, devices } from '@playwright/test';

const BASE_URL = process.env['EXAMPLES_E2E_BASE_URL'] ?? 'http://localhost:4200';
const PORT = new URL(BASE_URL).port || '4200';

export default defineConfig({
  testDir: './e2e',
  testMatch: /.*\.e2e-spec\.ts$/,

  // Ephemeral test artifacts (traces, failure screenshots) — gitignored.
  outputDir: '../.tmp/test-results',

  // Story tests touch shared overlay roots; keep serial within a file locally.
  // The CI shards pass --fully-parallel to split by test and run two workers,
  // each its own browser, so no two tests ever share a page.
  fullyParallel: false,

  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  // The retry stays as a flake diagnostic, but a pass on retry still fails the
  // job: otherwise an intermittent console-guard hit would go green as flaky.
  failOnFlakyTests: !!process.env['CI'],
  workers: process.env['CI'] ? 2 : undefined,

  reporter: [
    ['list'],
    ['html', { outputFolder: '../.tmp/playwright-report', open: 'never' }],
  ],

  expect: {
    // Visual baselines live next to the spec and are committed.
    // A small tolerance keeps anti-aliasing noise from breaking the suite.
    toHaveScreenshot: {
      // 5% tolerance absorbs sub-pixel anti-aliasing flake observed when
      // running the full 335-test suite sequentially.
      maxDiffPixelRatio: 0.05,
      animations: 'disabled',
      caret: 'hide',
    },
  },

  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    actionTimeout: 10_000,
    navigationTimeout: 30_000,
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  webServer: {
    // `start:examples` pins 4200; serve on the base URL's port instead, so a
    // run against another port never takes over a server the user started.
    command: `npm run prestart:examples && npx ng serve examples --port ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
    cwd: '..',
  },
});
