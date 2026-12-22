import { defineConfig, devices } from '@playwright/test';

const PORT = '4173';
const prebuilt = process.env['WOM_E2E_PREBUILT'] === '1';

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
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'phone',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 360, height: 780 },
        isMobile: true,
        hasTouch: true,
      },
    },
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
