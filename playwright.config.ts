import { defineConfig, devices } from '@playwright/test';

const PORT = '4173';
const prebuilt = process.env['WOM_E2E_PREBUILT'] === '1';

const ANIMATION = '**/animation.spec.ts';

const desktop = { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } };
const phone = {
  ...devices['Desktop Chrome'],
  viewport: { width: 360, height: 780 },
  isMobile: true,
  hasTouch: true,
};

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  // CI runners have 4 cores and run nothing else during the tests; Playwright's default would use 2.
  ...(process.env['CI'] ? { workers: '100%' } : {}),
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/wheelofmisfortune/`,
    // Recording every test costs a fifth of the run. CI records the retry of a failed test; here, add `--trace on`.
    trace: 'on-first-retry',
    // Playwright's default too, but the app follows it: the tests expect English texts.
    locale: 'en-US',
  },
  // Projects start in this order. The animation tests wait for a real 5 s spin, so they go first and overlap with
  // everything else. `--project='desktop*'` runs one screen size, animation included.
  projects: [
    { name: 'desktop-animation', use: desktop, testMatch: ANIMATION },
    { name: 'phone-animation', use: phone, testMatch: ANIMATION },
    { name: 'desktop', use: desktop, testIgnore: ANIMATION },
    { name: 'phone', use: phone, testIgnore: ANIMATION },
  ],
  webServer: {
    command: prebuilt
      ? `node scripts/serve-dist.mjs ${PORT}`
      : `npm run build && node scripts/serve-dist.mjs ${PORT}`,
    url: `http://localhost:${PORT}/wheelofmisfortune/`,
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
});
