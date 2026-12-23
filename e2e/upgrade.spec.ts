import type { Page } from '@playwright/test';
import { expect, openApp, optionItems, savedNames, saveWheel, test } from './fixtures';

/** What the release before this one left on the device (ADR 0006). */
const OLD = {
  'wheelofmisfortune:v1': JSON.stringify({
    options: ['dishes x2', 'trash', 'laundry'],
    eliminate: true,
    history: [{ label: 'trash', atMs: 1_700_000_000_000 }],
    theme: 'dark',
  }),
  'wheelofmisfortune:wheels:v1': JSON.stringify({
    wheels: [{ name: 'Chores', options: [{ label: 'mop' }, { label: 'sweep x3' }] }],
  }),
};

const labels = (page: Page) => page.locator('.option-label');

async function store(page: Page, items: Record<string, string>): Promise<void> {
  await page.evaluate((entries) => {
    for (const [key, value] of entries) localStorage.setItem(key, value);
  }, Object.entries(items));
}

async function stored(page: Page, key: string): Promise<string | null> {
  return page.evaluate((name) => localStorage.getItem(name), key);
}

async function openUpgraded(page: Page): Promise<void> {
  await openApp(page);
  await store(page, OLD);
  await page.reload();
}

test.describe('upgrade from the earlier storage', () => {
  test('shows the old data, and writes nothing on start', async ({ page }) => {
    await openUpgraded(page);
    await expect(labels(page)).toHaveText(['dishes x2', 'trash', 'laundry']);
    await expect(page.getByLabel(/^Misfortune mode/)).toBeChecked();
    await expect(page.locator('.history-label')).toHaveText(['trash']);
    await expect(savedNames(page)).toHaveText(['Chores']);
    await expect(page.locator('wom-root')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate(() => Object.keys(localStorage).sort())).toEqual(
      Object.keys(OLD).sort(),
    );
  });

  test('keeps the new data when an old tab writes afterwards', async ({ page }) => {
    await openUpgraded(page);
    await page.getByRole('button', { name: 'Remove laundry' }).click();
    await saveWheel(page, 'Today');
    await page.getByLabel('Theme').selectOption('light');

    expect(await stored(page, 'wheelofmisfortune:v2')).toBe(
      '{"options":[{"label":"dishes x2"},{"label":"trash"}],"eliminate":true,' +
        '"history":[{"label":"trash","atMs":1700000000000}]}',
    );
    expect(await stored(page, 'wheelofmisfortune:wheels:v2')).toBe(
      '{"wheels":[{"name":"Chores","options":[{"label":"mop"},{"label":"sweep x3"}]},' +
        '{"name":"Today","options":[{"label":"dishes x2"},{"label":"trash"}]}]}',
    );
    expect(await stored(page, 'wheelofmisfortune:settings:v1')).toBe('{"theme":"light"}');
    for (const [key, value] of Object.entries(OLD)) expect(await stored(page, key)).toBe(value);

    // A tab still running the earlier release saves its own state.
    await store(page, {
      'wheelofmisfortune:v1': JSON.stringify({
        options: ['old tab'],
        eliminate: false,
        history: [],
        theme: 'dark',
      }),
      'wheelofmisfortune:wheels:v1': JSON.stringify({ wheels: [] }),
    });
    await page.reload();
    await expect(labels(page)).toHaveText(['dishes x2', 'trash']);
    await expect(savedNames(page)).toHaveText(['Chores', 'Today']);
    await expect(page.locator('wom-root')).toHaveAttribute('data-theme', 'light');
    await expect(optionItems(page)).toHaveCount(2);
  });
});
