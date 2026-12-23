import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, openApp, savedNames, storeWheels, test } from './fixtures';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const fileStatus = (page: Page) => page.locator('.file-status');

/** Presses the button by keyboard and hands the picker that opens these bytes. */
async function choose(page: Page, name: string, content: string): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Import from a file').focus();
  await page.keyboard.press('Enter');
  await (
    await chooser
  ).setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(content) });
}

async function expectNoAxeViolations(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .exclude('.slice-label')
    .analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
}

test.describe('wheel files', () => {
  test('saves every wheel to a file and opens it again, by keyboard, under the real policy', async ({
    page,
  }) => {
    await openApp(page);
    await storeWheels(page, [
      ['Dinner', ['pizza', 'sushi']],
      ['Chores', ['dishes', 'bins']],
    ]);
    await page.reload();

    const download = page.waitForEvent('download');
    await button(page, 'Export wheels').focus();
    await page.keyboard.press('Enter');
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('wheels.json');
    const text = await readFile(await saved.path(), 'utf8');
    expect(JSON.parse(text)).toMatchObject({ format: 'wheelofmisfortune', version: 1 });
    await expect(fileStatus(page)).toContainText('Saving 2 wheels to "wheels.json".');
    await expect(button(page, 'Export wheels')).toBeFocused();

    await button(page, 'Delete saved wheel Dinner').click();
    await expect(savedNames(page)).toHaveText(['Chores']);

    await choose(page, 'wheels.json', text);
    const title = page.getByRole('heading', { name: 'Import these wheels?' });
    await expect(title).toBeFocused();
    await expect(page.locator('.import-preview')).toContainText('Add "Dinner"');
    await expect(page.locator('.import-preview')).toContainText('"Chores" is already saved');
    await expect(savedNames(page)).toHaveText(['Chores']);
    await expectNoAxeViolations(page);
    await page.keyboard.press('Tab');
    await expect(button(page, 'Import')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(savedNames(page)).toHaveText(['Chores', 'Dinner']);
    await expect(button(page, 'Undo')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(savedNames(page)).toHaveText(['Chores']);
    await expect(button(page, 'Import from a file')).toBeFocused();

    // The same file again.
    await choose(page, 'wheels.json', text);
    await expect(title).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(button(page, 'Import from a file')).toBeFocused();
    await expect(fileStatus(page)).toHaveText('Nothing was imported.');
  });

  test('refuses a file that breaks a rule and one that is too big, changing nothing', async ({
    page,
  }) => {
    await openApp(page);
    const hostile = JSON.stringify({
      format: 'wheelofmisfortune',
      version: 1,
      wheels: [{ name: 'Trap', options: [{ label: 'piz\u200Bza' }] }],
    });
    await choose(page, 'trap.json', hostile);
    await expect(fileStatus(page)).toContainText('A wheel in it breaks a rule');
    await expect(page.locator('.import-preview')).toHaveCount(0);
    await expectNoAxeViolations(page);

    await choose(page, 'huge.json', ' '.repeat(131_073));
    await expect(fileStatus(page)).toContainText('Too big to be a wheel.');
    await expect(savedNames(page)).toHaveCount(0);
  });

  test('fits a preview of ten wheels with the longest names and labels', async ({ page }) => {
    await openApp(page);
    const wheels = Array.from({ length: 10 }, (_, i) => ({
      name: `${String(i)}${'W'.repeat(39)}`,
      options: [{ label: 'W'.repeat(40), weight: 10, paused: true }],
    }));
    await choose(
      page,
      'wheels.json',
      JSON.stringify({ format: 'wheelofmisfortune', version: 1, wheels }),
    );
    await expect(page.locator('.import-name')).toHaveCount(10);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    for (const name of ['Import', 'Cancel', 'Export wheels', 'Import from a file']) {
      const box = await button(page, name).boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
  });
});
