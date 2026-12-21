import { expect, openApp, test } from './fixtures';

test.describe('offline', () => {
  test('works offline once loaded', async ({ page, context }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'desktop',
      'One project is enough for the service worker check.',
    );
    await openApp(page);
    // ngsw registers once the app is stable, installs after prefetching every file, then activates.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

    await context.setOffline(true);
    await page.reload();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Wheel of Misfortune' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Spin' }).click();
    await expect(page.locator('.result')).toContainText('Fate has chosen:');
    await context.setOffline(false);
  });
});
