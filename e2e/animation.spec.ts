import type { Page } from '@playwright/test';
import { clearAll, expect, openApp, result, test } from './fixtures';

/** The rotor's angle on screen, and whether a transition is moving it. */
function rotor(page: Page) {
  return page.locator('.wheel-rotor').evaluate((element) => ({
    transform: getComputedStyle(element).transform,
    moving: element.getAnimations().length > 0,
  }));
}

/** The label of the slice under the pointer, asked of the drawing itself. */
function underPointer(page: Page) {
  return page.locator('wom-wheel svg.wheel').evaluate((drawing) => {
    drawing.scrollIntoView({ block: 'center' });
    const box = drawing.getBoundingClientRect();
    // The drawing is 200 units wide, and this is 60 above its centre, just inside the pointer's tip.
    const hit = document.elementFromPoint(
      box.x + box.width / 2,
      box.y + box.height / 2 - (60 / 200) * box.width,
    );
    return hit?.querySelector('title')?.textContent ?? null;
  });
}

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

  test('skips to the winner already drawn, and animates the next spin again', async ({ page }) => {
    await openApp(page, { reducedMotion: false });
    await page.getByLabel('Spin length').selectOption('long');
    const spin = page.getByRole('button', { name: 'Spin', exact: true });
    const skip = page.getByRole('button', { name: 'Skip' });
    await expect(skip).toBeHidden();

    await spin.click();
    await expect.poll(async () => (await rotor(page)).moving).toBe(true);
    await skip.click();
    // Well inside the 8 seconds the spin would have taken.
    await expect(result(page)).toContainText('Fate has chosen:', { timeout: 1000 });
    await expect(spin).toBeFocused();
    await expect(skip).toBeHidden();
    const stopped = await rotor(page);
    expect(stopped.moving).toBe(false);
    const winner = (await page.locator('.result-label').textContent()) ?? '';
    expect(await underPointer(page)).toBe(winner);
    await page.waitForTimeout(500);
    expect((await rotor(page)).transform).toBe(stopped.transform);
    await expect(page.locator('.history-item')).toHaveCount(1);

    await spin.click();
    await expect.poll(async () => (await rotor(page)).moving).toBe(true);
    await skip.press('Enter');
    await expect(spin).toBeFocused();
    await expect(page.locator('.history-item')).toHaveCount(2);
  });

  test('is not skipped by a double-click or a held key', async ({ page }) => {
    await openApp(page, { reducedMotion: false });
    await page.getByLabel('Spin length').selectOption('short');
    const spin = page.locator('.spin-button');
    const controls = page.getByRole('group', { name: 'Spin controls' });

    await spin.dblclick();
    await expect(controls).toBeFocused();
    await expect(spin).toHaveText('Spinning…');
    await expect(spin).toHaveText('Spin', { timeout: 10_000 });
    await expect(spin).toBeFocused();

    await page.keyboard.down('Enter');
    await expect(controls).toBeFocused();
    await page.keyboard.down('Enter');
    await page.keyboard.down('Enter');
    await page.keyboard.up('Enter');
    await expect(spin).toHaveText('Spinning…');
    await expect(spin).toHaveText('Spin', { timeout: 10_000 });
    await expect(page.locator('.history-item')).toHaveCount(2);
  });

  test('spins no second time for a Space held until the wheel has stopped', async ({ page }) => {
    await openApp(page, { reducedMotion: false });
    await page.getByLabel('Spin length').selectOption('short');
    const spin = page.locator('.spin-button');
    await spin.click();
    await expect(page.getByRole('group', { name: 'Spin controls' })).toBeFocused();
    await page.keyboard.down('Space');
    await expect(spin).toBeFocused({ timeout: 10_000 });
    // A held key repeats, and the repeats go to whatever has focus by now.
    await page.keyboard.down('Space');
    await page.keyboard.up('Space');
    // Time for a spin that shouldn't happen to show itself: it would take the focus back off Spin.
    await page.waitForTimeout(300);
    await expect(spin).toBeFocused();
    await expect(page.locator('.history-item')).toHaveCount(1);
    // A press that begins on the button still works.
    await page.keyboard.press('Space');
    await expect(page.locator('.history-item')).toHaveCount(2, { timeout: 10_000 });
  });

  test('removes the skipped winner once in misfortune mode, keeping focus off the page', async ({
    page,
  }) => {
    await openApp(page, { reducedMotion: false });
    await clearAll(page);
    const bar = page.getByLabel('Add options');
    await bar.fill('ramen, sushi');
    await bar.press('Enter');
    await page.locator('label.toggle').click();
    await page.locator('.spin-button').click();
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect(result(page)).toContainText('Fate has chosen:', { timeout: 1000 });
    await expect(page.locator('.option-list .option:not(.option-empty)')).toHaveCount(1);
    await expect(page.locator('.history-item')).toHaveCount(1);
    await expect(page.getByRole('group', { name: 'Spin controls' })).toBeFocused();
  });
});
