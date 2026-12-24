import type { Page } from '@playwright/test';
import {
  LONG_RESULTS,
  clearAll,
  expect,
  openApp,
  savedNames,
  storeResults,
  storeWheels,
  test,
} from './fixtures';

async function sidewaysOverflow(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

async function expectTargets(page: Page): Promise<void> {
  const targets = page.locator(
    'button:visible, select:visible, input[type="text"]:visible, label.toggle:visible, label.effect-toggle:visible',
  );
  const count = await targets.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i += 1) {
    const box = await targets.nth(i).boundingBox();
    expect(box, `target ${String(i)}`).not.toBeNull();
    expect(box?.height ?? 0, `target ${String(i)} height`).toBeGreaterThanOrEqual(43.5);
    expect(box?.width ?? 0, `target ${String(i)} width`).toBeGreaterThanOrEqual(43.5);
  }
}

test.describe('layout', () => {
  test('never scrolls sideways', async ({ page }) => {
    await openApp(page);
    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
  });

  test('puts the wheel beside the panels on desktop and above them on phones', async ({
    page,
    isMobile,
  }) => {
    await openApp(page);
    const wheel = await page.locator('wom-wheel').boundingBox();
    const stage = await page.locator('.stage').boundingBox();
    const panel = await page.locator('.panel').first().boundingBox();
    expect(wheel).not.toBeNull();
    expect(stage).not.toBeNull();
    expect(panel).not.toBeNull();
    if (wheel === null || stage === null || panel === null) return;
    if (!isMobile) {
      expect(panel.x).toBeGreaterThan(wheel.x + wheel.width - 1);
    } else {
      // The whole stage, down to its last button.
      expect(panel.y).toBeGreaterThanOrEqual(stage.y + stage.height);
    }
  });

  test('gives every control a 44 px target', async ({ page }) => {
    await openApp(page);
    await expectTargets(page);
  });

  test('keeps Skip a 44 px target in the place of the hint', async ({ page }) => {
    await openApp(page, { reducedMotion: false });
    await page.getByLabel('Spin length').selectOption('long');
    const top = async () => (await page.locator('.result').boundingBox())?.y;
    await page.locator('.spin-button').scrollIntoViewIfNeeded();
    const before = await top();
    await page.locator('.spin-button').click();
    await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
    expect(await top()).toBe(before);
    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    await expectTargets(page);
  });

  test('shows the presenter view large, without scrolling sideways', async ({ page, isMobile }) => {
    await openApp(page);
    await clearAll(page);
    const bar = page.getByLabel('Add options');
    await bar.fill(`${'W'.repeat(40)}, ${'M'.repeat(40)}`);
    await bar.press('Enter');
    await page.getByRole('button', { name: 'Presenter view' }).click();
    await page.getByRole('button', { name: 'Spin', exact: true }).click();
    const label = page.locator('.result-label');
    await expect(label).toBeVisible();
    await expect(page.locator('.side')).toBeHidden();

    const size = await label.evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
    expect(size).toBeGreaterThanOrEqual(isMobile ? 32 : 60);
    const wheel = await page.locator('wom-wheel').boundingBox();
    expect(wheel?.width ?? 0).toBeGreaterThanOrEqual(isMobile ? 300 : 650);
    if (!isMobile) {
      // Wheel and result are on the screen together.
      const result = await page.locator('.result').boundingBox();
      expect((result?.y ?? 0) + (result?.height ?? 0)).toBeLessThanOrEqual(800);
      expect((wheel?.y ?? 0) + (wheel?.height ?? 0)).toBeLessThanOrEqual(800);
    }
    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    await expectTargets(page);
  });

  test('shows the result without scrolling on a desktop window', async ({ page, isMobile }) => {
    test.skip(isMobile, 'a phone scrolls');
    await openApp(page);
    await page.getByRole('button', { name: 'Spin', exact: true }).click();
    await expect(page.locator('.result-label')).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('fits ten saved wheels with the longest names', async ({ page }) => {
    await openApp(page);
    // Unbroken wide letters are the worst case for wrapping.
    const names = Array.from({ length: 10 }, (_, i) => `${String(i)}${'W'.repeat(39)}`);
    await storeWheels(
      page,
      names.map((name) => [name, ['a', 'b']]),
    );
    await page.reload();
    await expect(savedNames(page)).toHaveCount(10);
    // With Undo and a long message showing.
    await page.getByRole('button', { name: `Load ${names[0] ?? ''}` }).click();
    await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();

    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    await expectTargets(page);

    await page.getByRole('button', { name: `Edit saved wheel ${names[1] ?? ''}` }).click();
    await expect(page.getByLabel(`New name for ${names[1] ?? ''}`)).toBeFocused();
    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    await expectTargets(page);
  });

  test('fits 100 results with the longest names, shown in part and in full', async ({ page }) => {
    await openApp(page);
    await storeResults(page, LONG_RESULTS);
    await page.reload();
    // The two options of the stored wheel are short, so only the results are long.
    await expect(page.locator('.history-item')).toHaveCount(10);
    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    await expectTargets(page);

    await page.getByRole('button', { name: 'Show all results' }).click();
    await expect(page.locator('.history-item')).toHaveCount(100);
    await expect(page.locator('.count-item')).toHaveCount(12);
    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    await expectTargets(page);
  });

  test('fits the Undo rows, with targets of 44 px', async ({ page }) => {
    await openApp(page);
    const input = page.getByLabel('Add options');
    await input.fill('W'.repeat(40));
    await input.press('Enter');
    await page.getByRole('button', { name: 'Spin' }).click();
    // The added option wins about one spin in seven; put it in the result for certain.
    await expect(page.locator('.result-label')).toBeVisible();
    await page.locator('.result-label').evaluate((label) => {
      label.textContent = 'W'.repeat(40);
    });
    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    await page.getByRole('button', { name: 'Clear history' }).click();
    await page.getByRole('button', { name: `Remove ${'W'.repeat(40)}` }).click();
    await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(2);

    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    await expectTargets(page);
  });

  test('keeps every label between the hub and the rim', async ({ page }) => {
    await openApp(page);
    const measure = () =>
      page.locator('wom-wheel text.slice-label').evaluateAll((labels) =>
        labels.map((label) => {
          const text = label as SVGTextElement;
          const radius = Math.hypot(Number(text.getAttribute('x')), Number(text.getAttribute('y')));
          const half = text.getBBox().width / 2;
          return { inner: radius - half, outer: radius + half };
        }),
      );
    const expectFit = async (count: number) => {
      await expect(page.locator('wom-wheel text.slice-label')).toHaveCount(count);
      for (const { inner, outer } of await measure()) {
        expect(outer).toBeLessThanOrEqual(96);
        expect(inner).toBeGreaterThanOrEqual(9);
      }
    };
    await expectFit(6);

    // The widest letters, capitals, CJK and emoji, all long enough to be shortened.
    const wide = ['W', 'M', '@', 'O', '\u6d17', '\u{1F355}'].map((char) => char.repeat(18));
    const input = page.getByLabel('Add options');
    await input.fill(wide.join(','));
    await input.press('Enter');
    await expectFit(12);

    // Digraphs, ligatures, spacing vowel signs and other rare wide characters.
    const rare = [
      '\u0152',
      '\u042e',
      '\u01c4',
      '\u06dd',
      '\ufdfd',
      '\u0bcc',
      '\u0ccb',
      '\u{1242b}',
      '\u0b95\u0bbe',
    ].map((char) => char.repeat(18));
    await clearAll(page);
    await input.fill(rare.join(','));
    await input.press('Enter');
    await expectFit(rare.length);
  });

  test('keeps a lone label level and clear of the hub and the rim', async ({ page }) => {
    await openApp(page);
    const input = page.getByLabel('Add options');
    const expectClear = async () => {
      await expect(page.locator('wom-wheel text.slice-label')).toHaveCount(1);
      const label = await page.locator('wom-wheel text.slice-label').boundingBox();
      const hub = await page.locator('wom-wheel .wheel-hub').boundingBox();
      const drawing = await page.locator('wom-wheel svg.wheel').boundingBox();
      if (label === null || hub === null || drawing === null) throw new Error('nothing drawn');
      expect(label.width).toBeGreaterThan(label.height);
      expect(label.y).toBeGreaterThan(hub.y + hub.height);
      const centreX = hub.x + hub.width / 2;
      const centreY = hub.y + hub.height / 2;
      const farX = Math.max(centreX - label.x, label.x + label.width - centreX);
      const corner = Math.hypot(farX, label.y + label.height - centreY);
      // The drawing is 200 units wide and the rim's radius is 96. The slice's own box grows when the wheel turns.
      expect(corner).toBeLessThanOrEqual((drawing.width / 200) * 96);
    };

    await clearAll(page);
    await input.fill('W'.repeat(18));
    await input.press('Enter');
    await expectClear();

    // The last option left by misfortune mode, on a wheel that has turned.
    await input.fill('Take out the trash');
    await input.press('Enter');
    await page.locator('label.toggle').click();
    await page.getByRole('button', { name: 'Spin' }).click();
    await expectClear();
  });

  test('keeps labels on their slices with one x10 among 24', async ({ page }) => {
    await openApp(page);
    await clearAll(page);
    // Short enough for all 24 to fit the bar at once.
    const names = Array.from({ length: 23 }, (_, i) => `${String(i)} ${'W'.repeat(11)}`);
    const input = page.getByLabel('Add options');
    await input.fill(['Take out the trash x10', ...names].join(','));
    await input.press('Enter');
    await expect(page.locator('wom-wheel path.slice')).toHaveCount(24);
    // The thin slices are 10.9 degrees: smaller labels, but still labels.
    const labels = page.locator('wom-wheel text.slice-label');
    await expect(labels).toHaveCount(24);
    const radii = await labels.evaluateAll((elements) =>
      elements.map((element) => {
        const text = element as SVGTextElement;
        const radius = Math.hypot(Number(text.getAttribute('x')), Number(text.getAttribute('y')));
        const half = text.getBBox().width / 2;
        return { inner: radius - half, outer: radius + half };
      }),
    );
    for (const { inner, outer } of radii) {
      expect(outer).toBeLessThanOrEqual(96);
      expect(inner).toBeGreaterThanOrEqual(9);
    }
    await expect(page.locator('.option').first().locator('.option-weight')).toContainText(
      '\u00d710',
    );
    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    await expectTargets(page);
  });

  test('fits a 40-character weighted row, at rest and open for editing', async ({ page }) => {
    await openApp(page);
    const label = 'W'.repeat(40);
    const input = page.getByLabel('Add options');
    await input.fill(`${label} x10`);
    await input.press('Enter');
    const row = page.locator('.option').last();
    await expect(row.getByRole('button')).toHaveCount(2);
    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    await expectTargets(page);

    await page.getByRole('button', { name: `Edit ${label}` }).click();
    await expect(page.getByRole('textbox', { name: `Edit ${label}` })).toBeFocused();
    await expect(page.getByRole('button', { name: `Move up ${label}` })).toBeVisible();
    expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
    await expectTargets(page);
  });
});
