import type { Page } from '@playwright/test';
import {
  expect,
  openApp,
  optionItems,
  savedNames,
  saveWheel,
  storeResults,
  test,
} from './fixtures';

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

const keys = (page: Page) => page.evaluate(() => Object.keys(localStorage).sort());

const NEW_KEYS = [
  'wheelofmisfortune:settings:v1',
  'wheelofmisfortune:v2',
  'wheelofmisfortune:wheels:v2',
];

async function expectOldData(page: Page): Promise<void> {
  await expect(labels(page)).toHaveText(['dishes x2', 'trash', 'laundry']);
  await expect(page.getByLabel(/^Misfortune mode/)).toBeChecked();
  await expect(page.locator('.history-label')).toHaveText(['trash']);
  await expect(savedNames(page)).toHaveText(['Chores']);
  await expect(page.locator('wom-root')).toHaveAttribute('data-theme', 'dark');
}

test.describe('upgrade from the earlier storage', () => {
  test('copies the old data on the first start and removes it on the second', async ({ page }) => {
    await openUpgraded(page);
    await expectOldData(page);
    expect(await keys(page)).toEqual([...Object.keys(OLD), ...NEW_KEYS].sort());
    await page.reload();
    await expectOldData(page);
    expect(await keys(page)).toEqual(NEW_KEYS);
  });

  test('keeps the new data when an old tab writes in between', async ({ page }) => {
    await openUpgraded(page);
    await page.getByRole('button', { name: 'Remove laundry' }).click();
    // Focus moves to Undo a moment later, and would take the Enter meant for the name field.
    await expect(
      page.locator('wom-option-list').getByRole('button', { name: 'Undo' }),
    ).toBeFocused();
    await saveWheel(page, 'Today');
    await page.getByLabel('Theme').selectOption('light');

    const state =
      '{"options":[{"label":"dishes x2"},{"label":"trash"}],"eliminate":true,' +
      '"history":[{"label":"trash","atMs":1700000000000}]}';
    const wheels =
      '{"wheels":[{"name":"Chores","options":[{"label":"mop"},{"label":"sweep x3"}]},' +
      '{"name":"Today","options":[{"label":"dishes x2"},{"label":"trash"}],"eliminate":true}]}';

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
    expect(await keys(page)).toEqual(NEW_KEYS);
    expect(await stored(page, 'wheelofmisfortune:v2')).toBe(state);
    expect(await stored(page, 'wheelofmisfortune:wheels:v2')).toBe(wheels);
    expect(await stored(page, 'wheelofmisfortune:settings:v1')).toBe('{"theme":"light"}');
  });

  test('keeps an old list that the sample options may have replaced', async ({ page }) => {
    await openApp(page);
    const old = OLD['wheelofmisfortune:v1'];
    await store(page, {
      'wheelofmisfortune:v1': old,
      'wheelofmisfortune:v2': '{"options":[{"label":"Walk the dog"}]}',
      'wheelofmisfortune:settings:v1': '{}',
    });
    await page.reload();
    await expect(labels(page)).toHaveText(['Walk the dog']);
    expect(await stored(page, 'wheelofmisfortune:v1')).toBe(old);
  });
});

test.describe('results beside an older version', () => {
  /** The history an older version leaves after one more spin: it reads and writes 10 at most. */
  async function spinInOlder(page: Page): Promise<void> {
    await page.evaluate(() => {
      const state = JSON.parse(localStorage.getItem('wheelofmisfortune:v2') ?? '') as {
        history: object[];
      };
      const entry = { label: 'older', atMs: 1_700_000_060_000 };
      state.history = [entry, ...state.history].slice(0, 10);
      localStorage.setItem('wheelofmisfortune:v2', JSON.stringify(state));
    });
  }

  test('keeps all 100 after a spin there', async ({ page }) => {
    await openApp(page);
    await storeResults(page, ['a', 'b']);
    await spinInOlder(page);
    await page.reload();
    await expect(page.locator('.panel-count').last()).toHaveText('100 / 100');
    await page.getByRole('button', { name: 'Show all results' }).click();
    await expect(page.locator('.history-item')).toHaveCount(100);
    await expect(page.locator('.history-label').first()).toHaveText('older');
  });

  test('keeps none after a Clear there, and removes the key', async ({ page }) => {
    await openApp(page);
    await storeResults(page, ['a', 'b']);
    await page.evaluate(() => {
      localStorage.setItem('wheelofmisfortune:v2', '{"options":[{"label":"a"}],"history":[]}');
    });
    await page.reload();
    await expect(page.locator('.history-empty')).toHaveText('No spins yet.');
    expect(await stored(page, 'wheelofmisfortune:results:v1')).toBeNull();
  });
});
