import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';

/** ADR 0008: inside a frame there is nothing to trick anyone into clicking. */
test('a framed app shows only its name and a link to open it in its own tab', async ({
  page,
  baseURL,
}) => {
  // Counts every use of storage, in the frame too.
  await page.addInitScript(() => {
    const counted = window as unknown as { storageUses: number };
    counted.storageUses = 0;
    for (const name of ['getItem', 'setItem', 'removeItem', 'clear', 'key'] as const) {
      const real = Reflect.get(Storage.prototype, name) as (
        this: Storage,
        ...args: unknown[]
      ) => unknown;
      Object.defineProperty(Storage.prototype, name, {
        value(this: Storage, ...args: unknown[]) {
          counted.storageUses += 1;
          return real.apply(this, args);
        },
      });
    }
  });
  await page.route('**/framer.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><html lang="en"><title>Another site</title><main aria-label="Host page"><h1>Another site</h1>
        <iframe title="Embedded wheel" src="${String(baseURL)}" width="340" height="600"></iframe></main></html>`,
    }),
  );
  await page.goto('./framer.html');
  const frame = page.frameLocator('iframe');

  await expect(frame.getByRole('heading', { name: 'Wheel of Misfortune' })).toBeVisible();
  await expect(frame.getByText("switched off inside another site's frame")).toBeVisible();
  const link = frame.getByRole('link', { name: 'Open Wheel of Misfortune in its own tab' });
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(frame.getByRole('button')).toHaveCount(0);
  await expect(frame.locator('svg, input, select')).toHaveCount(0);

  await link.focus();
  await page.keyboard.press('Shift+Tab');
  await frame.locator('h1').click();
  await page.keyboard.press(' ');
  await expect(frame.locator('.result')).toHaveCount(0);
  const uses = await frame
    .locator('body')
    .evaluate(() => (window as unknown as { storageUses: number }).storageUses);
  expect(uses).toBe(0);

  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  const [tab] = await Promise.all([page.waitForEvent('popup'), link.click()]);
  await expect(tab.getByRole('button', { name: 'Spin' })).toBeVisible();
});
