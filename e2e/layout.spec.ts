import { expect, openApp, test } from './fixtures';

test.describe('layout', () => {
  test('never scrolls sideways', async ({ page }) => {
    await openApp(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('puts the wheel beside the panels on desktop and above them on phones', async ({
    page,
  }, testInfo) => {
    await openApp(page);
    const wheel = await page.locator('wom-wheel').boundingBox();
    const panel = await page.locator('.panel').first().boundingBox();
    expect(wheel).not.toBeNull();
    expect(panel).not.toBeNull();
    if (wheel === null || panel === null) return;
    if (testInfo.project.name === 'desktop') {
      expect(panel.x).toBeGreaterThan(wheel.x + wheel.width - 1);
    } else {
      expect(panel.y).toBeGreaterThan(wheel.y + wheel.height - 1);
    }
  });

  test('gives every control a 44 px target', async ({ page }) => {
    await openApp(page);
    const targets = page.locator(
      'button:visible, select:visible, input[type="text"]:visible, label.toggle',
    );
    const count = await targets.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i += 1) {
      const box = await targets.nth(i).boundingBox();
      expect(box, `target ${String(i)}`).not.toBeNull();
      expect(box?.height ?? 0, `target ${String(i)} height`).toBeGreaterThanOrEqual(43.5);
      expect(box?.width ?? 0, `target ${String(i)} width`).toBeGreaterThanOrEqual(43.5);
    }
  });
});
