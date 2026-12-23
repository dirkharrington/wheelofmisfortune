import { expect, openApp, optionItems, result, test } from './fixtures';

const DEFAULTS = [
  'Do the dishes',
  'Take out the trash',
  'Fold the laundry',
  'Walk the dog',
  'Clean the bathroom',
  'Buy the snacks',
];

test.describe('wheel', () => {
  test('shows the default wheel', async ({ page }) => {
    await openApp(page);
    await expect(optionItems(page)).toHaveCount(DEFAULTS.length);
    await expect(page.locator('wom-wheel path.slice')).toHaveCount(DEFAULTS.length);
    await expect(page.getByRole('button', { name: 'Spin' })).toBeEnabled();
  });

  test('adds several options from the bar', async ({ page }) => {
    await openApp(page);
    const input = page.getByLabel('Add options');
    await input.fill('pizza, tacos');
    await expect(page.locator('#wom-option-status')).toHaveText('Press Enter to add pizza, tacos.');
    await input.press('Enter');
    await expect(page.locator('#wom-option-status')).toHaveText('Added 2 options.');
    await expect(input).toHaveValue('');
    await expect(optionItems(page)).toHaveCount(DEFAULTS.length + 2);
  });

  test('explains why an option is refused', async ({ page }) => {
    await openApp(page);
    const input = page.getByLabel('Add options');
    await input.fill('do the DISHES');
    await expect(page.locator('#wom-option-status')).toHaveText(
      'That option is already on the wheel.',
    );
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await input.press('Escape');
    await expect(input).toHaveValue('');
  });

  test('spins and announces a winner from the wheel', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Spin' }).click();
    await expect(result(page)).toContainText('Fate has chosen:');
    const winner = (await page.locator('.result-label').textContent())?.trim() ?? '';
    expect(DEFAULTS).toContain(winner);
    await expect(page.locator('.history-item')).toHaveCount(1);
    await expect(page.locator('.history-label').first()).toHaveText(winner);
  });

  test('spins on Space and focuses the bar on "/"', async ({ page }) => {
    await openApp(page);
    await page.locator('.brand-title').click();
    await page.keyboard.press('Space');
    await expect(result(page)).toContainText('Fate has chosen:');
    await page.keyboard.press('/');
    await expect(page.getByLabel('Add options')).toBeFocused();
  });

  test('removes the winner in misfortune mode', async ({ page }) => {
    await openApp(page);
    await page.getByLabel('Misfortune mode: remove the winner after each spin').check();
    await page.getByRole('button', { name: 'Spin' }).click();
    await expect(result(page)).toContainText('Fate has chosen:');
    await expect(optionItems(page)).toHaveCount(DEFAULTS.length - 1);
  });

  test('removes options one by one and clears them all', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Remove Do the dishes' }).click();
    await expect(optionItems(page)).toHaveCount(DEFAULTS.length - 1);
    await page.getByRole('button', { name: 'Clear all' }).click();
    await expect(optionItems(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Spin' })).toBeDisabled();
    await expect(result(page)).toHaveText('Add at least two options to spin.');
  });

  for (const [name, index] of [
    ['first', 0],
    ['last', DEFAULTS.length - 1],
  ] as const) {
    test(`removes one option on a double-click on the ${name} one`, async ({ page }) => {
      await openApp(page);
      const button = optionItems(page).nth(index).getByRole('button');
      await button.scrollIntoViewIfNeeded();
      const box = await button.boundingBox();
      expect(box).not.toBeNull();
      if (box === null) return;
      // By position, as a real mouse does: something else is under the pointer by the second click.
      await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2, { delay: 30 });
      await expect(optionItems(page)).toHaveCount(DEFAULTS.length - 1);
      await page.keyboard.press('Space');
      await expect(result(page)).toContainText('Fate has chosen:');
      await expect(optionItems(page)).toHaveCount(DEFAULTS.length - 1);
    });
  }

  test('never switches misfortune mode on by a double-click on an option', async ({ page }) => {
    await openApp(page);
    const box = page.getByLabel('Misfortune mode: remove the winner after each spin');
    // Removing a row shortens the page. At its end everything then moves down, and the box can land under the pointer.
    for (let up = 0; up <= 40; up += 8) {
      await page.evaluate(() => {
        const state = { options: ['a', 'b'], eliminate: false, history: [], theme: 'system' };
        localStorage.setItem('wheelofmisfortune:v1', JSON.stringify(state));
      });
      await page.reload();
      await page.evaluate((y) => {
        window.scrollTo(0, document.documentElement.scrollHeight - window.innerHeight - y);
      }, up);
      const button = await optionItems(page).first().getByRole('button').boundingBox();
      expect(button).not.toBeNull();
      if (button === null) return;
      // The pause lets the page move between the clicks, as it does for a person.
      await page.mouse.dblclick(button.x + button.width / 2, button.y + button.height / 2, {
        delay: 60,
      });
      await expect(optionItems(page)).toHaveCount(1);
      await expect(box).not.toBeChecked();
    }
  });

  test('spins once on a double-click, and removes one option in misfortune mode', async ({
    page,
  }) => {
    await openApp(page);
    const box = page.getByLabel('Misfortune mode: remove the winner after each spin');
    await box.dblclick();
    await expect(box).toBeChecked();
    await page.getByRole('button', { name: 'Spin' }).dblclick();
    await expect(result(page)).toContainText('Fate has chosen:');
    await expect(optionItems(page)).toHaveCount(DEFAULTS.length - 1);
    await expect(page.locator('.history-item')).toHaveCount(1);
  });

  test('adds once on a double-click on Add', async ({ page }) => {
    await openApp(page);
    await page.getByLabel('Add options').fill('pizza');
    await page.getByRole('button', { name: 'Add', exact: true }).dblclick();
    await expect(page.locator('#wom-option-status')).toHaveText('Added pizza.');
  });

  test('remembers options, mode and theme after a reload', async ({ page }) => {
    await openApp(page);
    await page.getByLabel('Add options').fill('pizza');
    await page.getByLabel('Add options').press('Enter');
    await page.getByLabel('Misfortune mode: remove the winner after each spin').check();
    await page.getByLabel('Theme').selectOption('dark');
    await page.reload();
    await expect(optionItems(page)).toHaveCount(DEFAULTS.length + 1);
    await expect(
      page.getByLabel('Misfortune mode: remove the winner after each spin'),
    ).toBeChecked();
    await expect(page.locator('wom-root')).toHaveAttribute('data-theme', 'dark');
  });

  test('follows the system colour scheme', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await openApp(page);
    await expect(page.locator('wom-root')).toHaveAttribute('data-theme', 'dark');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('wom-root')).toHaveAttribute('data-theme', 'light');
  });
});
