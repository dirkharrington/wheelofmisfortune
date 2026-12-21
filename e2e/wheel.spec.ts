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

  test('animates the spin when motion is allowed', async ({ page }) => {
    await openApp(page, { reducedMotion: false });
    const spin = page.getByRole('button', { name: 'Spin' });
    await spin.click();
    await expect(page.getByRole('button', { name: 'Spinning…' })).toBeDisabled();
    await expect(result(page)).toContainText('Fate has chosen:', { timeout: 10_000 });
    await expect(spin).toBeEnabled();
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
