import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import {
  clearAll,
  WHEELS_KEY,
  expect,
  openApp,
  optionItems,
  result,
  saveWheel,
  savedNames,
  storeWheels,
  test,
} from './fixtures';

const field = (page: Page) => page.getByLabel('Save this wheel as');
const status = (page: Page) => page.locator('#wom-wheel-name-status');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const spinButton = (page: Page) => page.locator('.spin-button');
const storedText = (page: Page) => page.evaluate((key) => localStorage.getItem(key), WHEELS_KEY);
const scrollY = (page: Page) => page.evaluate(() => window.scrollY);

test.describe('saved wheels', () => {
  test('saves, loads and deletes a wheel, and keeps it over a reload', async ({ page }) => {
    await openApp(page);
    await saveWheel(page, 'Chores');
    await expect(status(page)).toHaveText('Saved "Chores".');
    await expect(field(page)).toHaveValue('');
    await expect(field(page)).toBeFocused();

    await clearAll(page);
    await page.reload();
    await expect(savedNames(page)).toHaveText(['Chores']);
    await button(page, 'Load Chores').click();
    await expect(optionItems(page)).toHaveCount(6);
    await expect(status(page)).toHaveText('Loaded "Chores". You can undo this.');

    await button(page, 'Delete saved wheel Chores').click();
    await expect(page.locator('.saved-empty')).toHaveText('No saved wheels yet.');
    await page.reload();
    await expect(savedNames(page)).toHaveCount(0);
  });

  test('works by touch', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'needs a touch screen');
    await openApp(page);
    await field(page).fill('Chores');
    await button(page, 'Save').tap();
    await button(page, 'Clear all').tap();
    await expect(
      page.locator('wom-option-list').getByRole('button', { name: 'Undo' }),
    ).toBeFocused();
    await button(page, 'Load Chores').tap();
    await expect(optionItems(page)).toHaveCount(6);
    await button(page, 'Delete saved wheel Chores').tap();
    await expect(savedNames(page)).toHaveCount(0);
  });

  test('renames and moves a wheel by keyboard, and keeps it over a reload', async ({ page }) => {
    await openApp(page);
    await saveWheel(page, 'Chores');
    await saveWheel(page, 'Dinner');
    const edit = button(page, 'Edit saved wheel Dinner');
    await edit.focus();
    await page.keyboard.press('Enter');
    const name = page.getByLabel('New name for Dinner');
    await expect(name).toBeFocused();
    await page.keyboard.type('Supper');
    await page.keyboard.press('Enter');
    await expect(status(page)).toHaveText('Renamed "Dinner" to "Supper".');
    await expect(button(page, 'Edit saved wheel Supper')).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(page.getByLabel('New name for Supper')).toBeFocused();
    await button(page, 'Move up saved wheel Supper').click();
    await expect(status(page)).toHaveText('Moved "Supper" to position 1 of 2.');
    await expect(button(page, 'Move down saved wheel Supper')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(button(page, 'Edit saved wheel Supper')).toBeFocused();

    await page.reload();
    await expect(savedNames(page)).toHaveText(['Supper', 'Chores']);
  });

  test('works by keyboard alone', async ({ page }) => {
    await openApp(page);
    await saveWheel(page, 'Chores');
    await expect(savedNames(page)).toHaveCount(1);
    await page.keyboard.press('Tab'); // Save
    await page.keyboard.press('Tab'); // Load Chores
    await expect(button(page, 'Load Chores')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(button(page, 'Edit saved wheel Chores')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(button(page, 'Delete saved wheel Chores')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(button(page, 'Undo')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(button(page, 'Load Chores')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(spinButton(page)).toBeFocused();
  });

  test('leaves the current wheel as it was for someone with no saved wheels', async ({ page }) => {
    await openApp(page);
    await page.evaluate(() => {
      localStorage.setItem(
        'wheelofmisfortune:v1',
        JSON.stringify({ options: ['x', 'y'], eliminate: false, history: [], theme: 'system' }),
      );
    });
    await page.reload();
    await expect(optionItems(page)).toHaveCount(2);
    await expect(page.locator('.saved-empty')).toBeVisible();
    await saveWheel(page, 'XY');
    const current = await page.evaluate(() => localStorage.getItem('wheelofmisfortune:v1'));
    expect(JSON.parse(current ?? '')).toEqual({
      options: ['x', 'y'],
      eliminate: false,
      history: [],
      theme: 'system',
    });
  });

  test('keeps the wheels saved in two open tabs', async ({ page, context }) => {
    await openApp(page);
    const second = await context.newPage();
    await openApp(second);
    await saveWheel(page, 'From the first');
    await saveWheel(second, 'From the second');
    await page.reload();
    await expect(savedNames(page)).toHaveText(['From the first', 'From the second']);
  });

  test('does not replace a wheel from a stale tab while Enter is held', async ({ page }) => {
    await openApp(page);
    await storeWheels(page, [['Dinner', ['pizza']]]);
    const before = await storedText(page);
    await field(page).fill('dinner');
    await page.keyboard.down('Enter');
    await page.keyboard.down('Enter');
    await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await expect(status(page)).toHaveText(
      'A wheel with that name is already saved. Nothing was changed.',
    );
    expect(await storedText(page)).toBe(before);

    await expect(button(page, 'Replace')).toBeVisible();
    await field(page).press('Enter');
    await expect(status(page)).toHaveText('Replaced "dinner". You can undo this.');
  });

  test('does not spin while Enter is held on Load', async ({ page }) => {
    await openApp(page);
    await saveWheel(page, 'Chores');
    await button(page, 'Load Chores').focus();
    await page.keyboard.down('Enter');
    await expect(spinButton(page)).toBeFocused();
    await page.keyboard.down('Enter');
    await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await expect(spinButton(page)).toHaveText('Spin');
    await expect(spinButton(page)).toBeEnabled();
    await expect(page.locator('.history-item')).toHaveCount(0);
  });

  for (const how of ['click', 'keyboard'] as const) {
    test(`spins the loaded wheel on Space after a load by ${how}`, async ({ page }) => {
      await openApp(page);
      // As many options as the default wheel, so the page keeps its height and only focus could scroll it.
      const dinner = ['pizza', 'tacos', 'sushi', 'soup', 'salad', 'curry'];
      await storeWheels(page, [['Dinner', dinner]]);
      await page.reload();
      const load = button(page, 'Load Dinner');
      await load.scrollIntoViewIfNeeded();
      const before = await scrollY(page);
      if (how === 'click') await load.click();
      else await load.press('Enter');
      await expect(spinButton(page)).toBeFocused();
      expect(await scrollY(page)).toBe(before);
      await page.keyboard.press('Space');
      await expect(result(page)).toContainText(
        /Fate has chosen:\s*(pizza|tacos|sushi|soup|salad|curry)/,
      );
    });
  }

  test('keeps focus on Load for a wheel with one option', async ({ page }) => {
    await openApp(page);
    await storeWheels(page, [['Solo', ['pizza']]]);
    await page.reload();
    await button(page, 'Load Solo').click();
    await expect(optionItems(page)).toHaveCount(1);
    await expect(button(page, 'Load Solo')).toBeFocused();
  });

  test('restores a deleted wheel on a second Space, spinning nothing', async ({ page }) => {
    await openApp(page);
    await saveWheel(page, 'Chores');
    await button(page, 'Delete saved wheel Chores').focus();
    await page.keyboard.press('Space');
    await expect(button(page, 'Undo')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(savedNames(page)).toHaveText(['Chores']);
    await expect(button(page, 'Load Chores')).toBeFocused();
    await expect(page.locator('.history-item')).toHaveCount(0);
  });

  test('undoes a load over unsaved options, and a replace', async ({ page }) => {
    await openApp(page);
    await storeWheels(page, [['Dinner', ['pizza', 'tacos']]]);
    await page.reload();
    await button(page, 'Load Dinner').click();
    await button(page, 'Load Dinner').click();
    await button(page, 'Undo').click();
    await expect(optionItems(page)).toHaveCount(6);

    await saveWheel(page, 'Dinner');
    await button(page, 'Undo').click();
    await expect(status(page)).toHaveText('Restored "Dinner".');
    await button(page, 'Load Dinner').click();
    await expect(optionItems(page)).toHaveCount(2);
  });

  test('brings back what misfortune mode removed', async ({ page }) => {
    await openApp(page);
    const mode = page.getByLabel('Misfortune mode: remove the winner after each spin');
    await mode.check();
    await saveWheel(page, 'Chores');
    await spinButton(page).click();
    await expect(optionItems(page)).toHaveCount(5);
    await button(page, 'Load Chores').click();
    await expect(optionItems(page)).toHaveCount(6);
    await expect(mode).toBeChecked();
  });

  test('changes nothing during a spin', async ({ page }) => {
    await openApp(page);
    await saveWheel(page, 'Chores');
    await saveWheel(page, 'Spare');
    await button(page, 'Delete saved wheel Spare').click();
    const before = await storedText(page);
    // A real spin, so there is time to try.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await spinButton(page).click();
    await expect(button(page, 'Load Chores')).toBeDisabled();
    await expect(button(page, 'Delete saved wheel Chores')).toBeDisabled();
    await expect(button(page, 'Undo')).toBeDisabled();
    await saveWheel(page, 'Mid-spin');
    await expect(status(page)).toHaveText('Wait for the wheel to stop.');
    await expect(field(page)).toHaveValue('Mid-spin');
    expect(await storedText(page)).toBe(before);
  });

  test('refuses what it cannot save, with a message', async ({ page }) => {
    await openApp(page);
    await saveWheel(page, '\u200B');
    await expect(status(page)).toHaveText('Type a name first.');
    await saveWheel(page, 'x'.repeat(41));
    await expect(status(page)).toHaveText('A name can be 40 characters at most.');
    await expect(field(page)).toHaveValue('x'.repeat(41));

    await storeWheels(
      page,
      Array.from({ length: 10 }, (_, i) => [`W${String(i)}`, ['a']]),
    );
    await saveWheel(page, 'Eleventh');
    await expect(status(page)).toHaveText('You can keep 10 wheels at most. Delete one first.');
    await expect(savedNames(page)).toHaveCount(10);

    await clearAll(page);
    await saveWheel(page, 'Nothing');
    await expect(status(page)).toHaveText('Add an option to the wheel before saving it.');
  });

  test('keeps the name and the stored list when storage is full', async ({ page }) => {
    await openApp(page);
    await saveWheel(page, 'Chores');
    const before = await storedText(page);
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('full', 'QuotaExceededError');
      };
    });
    await saveWheel(page, 'More');
    await expect(status(page)).toHaveText(
      "Nothing was changed: this browser's storage is blocked or full.",
    );
    await expect(field(page)).toHaveValue('More');
    expect(await storedText(page)).toBe(before);
  });

  test('says so when storage cannot be read', async ({ page }) => {
    await page.addInitScript(() => {
      Storage.prototype.getItem = () => {
        throw new DOMException('blocked', 'SecurityError');
      };
    });
    await openApp(page);
    await expect(page.locator('.saved-empty')).toHaveText(
      "Saved wheels can't be read: this browser's storage is blocked.",
    );
  });

  test('saves once on a double-click, and never replaces a wheel from another tab', async ({
    page,
  }) => {
    await openApp(page);
    const field = page.getByLabel('Save this wheel as');
    const status = page.locator('#wom-wheel-name-status');
    await field.fill('Lunch');
    await page.locator('.saved-submit').dblclick();
    await expect(status).toHaveText('Saved "Lunch".');

    await storeWheels(page, [['Dinner', ['x', 'y']]]);
    await field.fill('dinner');
    await page.locator('.saved-submit').dblclick();
    await expect(status).toHaveText(
      'A wheel with that name is already saved. Nothing was changed.',
    );
    await expect(savedNames(page)).toHaveText(['Dinner']);
  });

  test('deletes one wheel on a double-click', async ({ page }) => {
    await openApp(page);
    await storeWheels(page, [
      ['A', ['x', 'y']],
      ['B', ['x', 'y']],
      ['C', ['x', 'y']],
    ]);
    await page.reload();
    const button = page.getByRole('button', { name: 'Delete saved wheel A' });
    await button.scrollIntoViewIfNeeded();
    const box = await button.boundingBox();
    expect(box).not.toBeNull();
    if (box === null) return;
    // By position, as a real mouse does: another row, or Undo, is under the pointer by the second click.
    await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2, { delay: 30 });
    await expect(savedNames(page)).toHaveText(['B', 'C']);
    await expect(page.getByRole('button', { name: 'Undo' })).toBeFocused();
    await page.keyboard.press('Space');
    await expect(savedNames(page)).toHaveText(['B', 'C', 'A']);
  });

  test('shows a hostile name as text', async ({ page }) => {
    const name = '<img src=x onerror=alert(1)>';
    await openApp(page);
    await saveWheel(page, name);
    await page.reload();
    await expect(savedNames(page)).toHaveText([name]);
    await expect(page.locator('.saved-list img')).toHaveCount(0);
  });

  test('keeps a name and options with an accent behind a bidi mark', async ({ page }) => {
    await openApp(page);
    await page.getByLabel('Add options').fill('Cafe\u200E\u0301');
    await page.getByLabel('Add options').press('Enter');
    await saveWheel(page, 'Cre\u2066\u0300me');
    await page.reload();
    await expect(optionItems(page)).toHaveCount(7);
    await expect(optionItems(page).last()).toContainText('Caf\u00e9');
    await expect(savedNames(page)).toHaveText(['Cr\u00e8me']);
  });
});

test.describe('saved wheels and misfortune mode', () => {
  test('saves the mode with a wheel, loads it by keyboard, and undoes it', async ({ page }) => {
    // Unbroken wide letters are the worst case for wrapping.
    const name = 'W'.repeat(40);
    const mode = page.getByLabel(/^Misfortune mode/);
    await openApp(page);
    await mode.check();
    await saveWheel(page, name);
    await expect(status(page)).toHaveText(`Saved "${name}", with misfortune mode on.`);
    await expect(page.locator('.saved-mode')).toHaveText('Misfortune mode on');
    await mode.uncheck();
    await page.reload();

    const load = button(page, `Load ${name}`);
    await expect(load).toHaveAccessibleDescription('Misfortune mode on');
    await load.focus();
    await page.keyboard.press('Enter');
    await expect(mode).toBeChecked();
    await expect(status(page)).toHaveText(
      `Loaded "${name}". Misfortune mode is now on. You can undo this.`,
    );
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .exclude('.slice-label')
      .analyze();
    expect(violations.map((violation) => violation.id)).toEqual([]);

    await button(page, 'Undo').focus();
    await page.keyboard.press('Enter');
    await expect(mode).not.toBeChecked();
    await expect(status(page)).toHaveText('Misfortune mode is off again.');
  });
});
