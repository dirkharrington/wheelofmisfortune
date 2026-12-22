import { expect, openApp, result, test } from './fixtures';

// The slowest test: it waits for a real spin. playwright.config.ts starts it before all the others.
test.describe('wheel animation', () => {
  test('animates the spin when motion is allowed', async ({ page }) => {
    await openApp(page, { reducedMotion: false });
    const spin = page.getByRole('button', { name: 'Spin' });
    await spin.click();
    await expect(page.getByRole('button', { name: 'Spinning…' })).toBeDisabled();
    await expect(result(page)).toContainText('Fate has chosen:', { timeout: 10_000 });
    await expect(spin).toBeEnabled();
  });
});
