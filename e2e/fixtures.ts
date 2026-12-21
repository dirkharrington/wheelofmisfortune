import { test as base, expect, type Page } from '@playwright/test';

/**
 * Every test fails on a CSP violation or an uncaught page error (ADR 0002). Each test starts on a fresh page with
 * empty storage (Playwright gives every test its own browser context).
 */
export const test = base.extend<{ guard: undefined }>({
  guard: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('console', (message) => {
        if (/Content Security Policy|Refused to/i.test(message.text()))
          problems.push(message.text());
      });
      page.on('pageerror', (error) => problems.push(error.message));
      await use(undefined);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** Opens the app with reduced motion, so spins finish at once. */
export async function openApp(
  page: Page,
  options: { reducedMotion?: boolean } = {},
): Promise<void> {
  await page.emulateMedia({
    reducedMotion: options.reducedMotion === false ? 'no-preference' : 'reduce',
  });
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1, name: 'Wheel of Misfortune' })).toBeVisible();
}

export function optionItems(page: Page) {
  return page.locator('.option-list .option:not(.option-empty)');
}

export function result(page: Page) {
  return page.locator('.result');
}
