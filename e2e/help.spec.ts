import { expect, linkFragment, openApp, result, test } from './fixtures';

test.describe('shortcuts help', () => {
  test('opens on "?", holds the keyboard, and gives it back', async ({ page }) => {
    await openApp(page);
    await page.setViewportSize({ width: page.viewportSize()?.width ?? 1280, height: 600 });
    const help = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
    const close = help.getByRole('button', { name: 'Close' });
    await page.locator('body').press('?');
    await expect(close).toBeFocused();
    await expect(help.getByRole('row')).toHaveCount(15);
    // It opens at its start, however short the window is.
    await expect(help.getByRole('heading', { name: 'Keyboard shortcuts' })).toBeInViewport();
    await expect(help.getByText('Show these shortcuts')).toBeInViewport({ ratio: 1 });
    for (let i = 0; i < 3; i += 1) {
      await page.keyboard.press('Tab');
      await expect(close).toBeFocused();
    }
    await page.keyboard.press('/');
    await expect(close).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(help).toBeHidden();
    await expect(page.locator('.history-item')).toHaveCount(0);
    await page.keyboard.press('Space');
    await expect(result(page)).toContainText('Fate has chosen:');
  });

  test('opens by its button, which gets the focus back from Close', async ({ page }) => {
    await openApp(page);
    const button = page.getByRole('button', { name: 'Keyboard shortcuts' });
    await button.click();
    const help = page.getByRole('dialog');
    await expect(help).toBeVisible();
    // What is behind it can't be reached.
    const spin = page.locator('.spin-button');
    await spin.focus();
    await expect(spin).not.toBeFocused();
    await help.getByRole('button', { name: 'Close' }).click();
    await expect(help).toBeHidden();
    await expect(button).toBeFocused();
  });

  test('closes on Esc in the presenter view, which stays', async ({
    page,
    browserName,
    isMobile,
  }) => {
    await openApp(page);
    const full = page.evaluate(() =>
      new Promise((resolve) => {
        document.addEventListener('fullscreenchange', resolve, { once: true });
      }).then(() => null),
    );
    await page.getByRole('button', { name: 'Presenter view' }).click();
    // WebKit reports entering and leaving as one when they follow at a test's speed. iPhones have none (ADR 0009).
    if (browserName !== 'webkit' || !isMobile) await full;
    else full.catch(() => null);
    const spin = page.getByRole('button', { name: 'Spin', exact: true });
    await expect(spin).toBeFocused();
    await page.keyboard.press('?');
    const help = page.getByRole('dialog');
    await expect(help).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(help).toBeHidden();
    await expect(spin).toBeFocused();
    await expect(page.getByRole('button', { name: 'Leave presenter view' })).toBeVisible();
  });

  test("gives way to a link's question that arrives", async ({ page }) => {
    await openApp(page);
    await page.locator('body').press('?');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.goto(`./${linkFragment([{ label: 'ramen' }, { label: 'sushi' }])}`);
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(
      page.getByRole('heading', { name: 'Someone shared a wheel with you' }),
    ).toBeFocused();
    await expect(page.getByRole('button', { name: 'Keyboard shortcuts' })).toBeDisabled();
  });
});
