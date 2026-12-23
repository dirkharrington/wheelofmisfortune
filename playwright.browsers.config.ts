import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

/** The same tests in Firefox and WebKit (Safari's engine). browsers.yml runs them weekly; pull requests use Chromium. */
export default defineConfig({
  ...base,
  // A browser that can't load the app at all fails every test; ten are enough to show it.
  maxFailures: 10,
  projects: [
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'webkit-phone',
      use: { ...devices['iPhone 13'], viewport: { width: 360, height: 780 } },
    },
  ],
});
