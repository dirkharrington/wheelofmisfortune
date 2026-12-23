import type { Page } from '@playwright/test';
import { expect, linkFragment, openApp, result, test } from './fixtures';

const fullScreen = (page: Page) => page.evaluate(() => document.fullscreenElement !== null);

/** iPhones don't offer full screen to a page (ADR 0009); the view works without it there. */
const isPhoneSafari = (browserName: string, isMobile: boolean) =>
  browserName === 'webkit' && isMobile;

test.describe('presenter view', () => {
  test('goes full screen, spins on Space, and leaves on Esc', async ({
    page,
    browserName,
    isMobile,
  }) => {
    await openApp(page);
    const bar = page.getByLabel('Add options');
    await bar.fill('half typed');
    const present = page.getByRole('button', { name: 'Presenter view' });
    await present.click();
    const spin = page.getByRole('button', { name: 'Spin', exact: true });
    await expect(spin).toBeFocused();
    if (!isPhoneSafari(browserName, isMobile)) {
      await expect.poll(() => fullScreen(page)).toBe(true);
    }
    await expect(bar).toBeHidden();
    await expect(page.getByRole('heading', { level: 2, name: /^Options/ })).toHaveCount(0);
    await page.keyboard.press('/');
    // Nothing hidden is reachable by Tab either.
    for (let i = 0; i < 6; i += 1) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => document.activeElement?.closest('[hidden]') ?? null)).toBe(
        null,
      );
    }
    await spin.focus();
    await page.keyboard.press('Space');
    await expect(result(page)).toContainText('Fate has chosen:');

    await page.keyboard.press('Escape');
    await expect(present).toBeFocused();
    await expect.poll(() => fullScreen(page)).toBe(false);
    await expect(bar).toHaveValue('half typed');
  });

  test('leaves when the browser leaves full screen, and by its button', async ({
    page,
    browserName,
    isMobile,
  }) => {
    test.skip(isPhoneSafari(browserName, isMobile), 'No full screen on iPhones.');
    await openApp(page);
    const present = page.getByRole('button', { name: 'Presenter view' });
    await present.click();
    await expect.poll(() => fullScreen(page)).toBe(true);
    await page.evaluate(() => document.exitFullscreen());
    await expect(present).toBeFocused();
    await expect(page.getByLabel('Add options')).toBeVisible();

    await present.click();
    await expect.poll(() => fullScreen(page)).toBe(true);
    await page.getByRole('button', { name: 'Leave presenter view' }).click();
    await expect(present).toBeFocused();
    await expect.poll(() => fullScreen(page)).toBe(false);
  });

  test('works when full screen is refused', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(Element.prototype, 'requestFullscreen', {
        value: () => Promise.reject(new TypeError('refused')),
      });
    });
    await openApp(page);
    await page.getByRole('button', { name: 'Presenter view' }).click();
    await expect(page.getByLabel('Add options')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByLabel('Add options')).toBeVisible();
  });

  test('shows a shared link that arrives, taking nothing until it is answered', async ({
    page,
  }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Presenter view' }).click();
    await page.goto(`./${linkFragment([{ label: 'ramen' }, { label: 'sushi' }])}`);
    await expect(
      page.getByRole('heading', { name: 'Someone shared a wheel with you' }),
    ).toBeFocused();
    await expect(page.locator('wom-wheel path.slice')).toHaveCount(6);
    await page.getByRole('button', { name: 'Use this wheel' }).click();
    await expect(page.locator('wom-wheel path.slice')).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeFocused();
  });
});
