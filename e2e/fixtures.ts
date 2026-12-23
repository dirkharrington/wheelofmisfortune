import { test as base, expect, type Page } from '@playwright/test';

/**
 * Every test fails on a CSP or Trusted Types violation, a failed service worker registration or an uncaught page error
 * (ADR 0002). Each test starts on a fresh page with empty storage (Playwright gives every test its own browser context).
 */
export const test = base.extend<{ guard: undefined }>({
  guard: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('console', (message) => {
        if (/Content Security Policy|Refused to|requires 'Trusted|NG05604/i.test(message.text()))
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

export const WHEELS_KEY = 'wheelofmisfortune:wheels:v2';

/** Writes the saved wheels straight to storage, as another tab would. */
export async function storeWheels(page: Page, wheels: [string, string[]][]): Promise<void> {
  const value = JSON.stringify({
    wheels: wheels.map(([name, labels]) => ({
      name,
      options: labels.map((label) => ({ label })),
    })),
  });
  await page.evaluate(
    ([key, text]) => {
      localStorage.setItem(key, text);
    },
    [WHEELS_KEY, value] as const,
  );
}

export async function saveWheel(page: Page, name: string): Promise<void> {
  const field = page.getByLabel('Save this wheel as');
  await field.fill(name);
  await field.press('Enter');
}

export function savedNames(page: Page) {
  return page.locator('.saved-name');
}

/** Clears the options and waits for focus to reach Undo, so what is typed next doesn't race it. */
export async function clearAll(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(page.locator('wom-option-list').getByRole('button', { name: 'Undo' })).toBeFocused();
}

/** A link's `#` part as someone else could write it: nothing is checked. */
export function linkFragment(options: object[], extra: object = {}): string {
  const file = { format: 'wheelofmisfortune', version: 1, wheels: [{ options }], ...extra };
  return `#wheel=${Buffer.from(JSON.stringify(file)).toString('base64url')}`;
}
