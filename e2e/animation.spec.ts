import { expect, openApp, result, test } from './fixtures';

// The slowest test: it waits for a real spin. Files run in name order, so here it starts early and overlaps with the
// others instead of running alone at the end.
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
