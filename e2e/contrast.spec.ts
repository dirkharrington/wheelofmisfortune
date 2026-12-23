import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, openApp, result, scanCode, showCode, test } from './fixtures';

/** What a system colour comes to on this page. */
function systemColor(page: Page, name: string): Promise<string> {
  return page.evaluate((value) => {
    const probe = document.body.appendChild(document.createElement('span'));
    probe.style.color = value;
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, name);
}

const style = (page: Page, selector: string, property: string, pseudo?: string) =>
  page
    .locator(selector)
    .evaluateAll(
      (elements, [name, part]) =>
        elements.map((element) => getComputedStyle(element, part).getPropertyValue(name)),
      [property, pseudo] as const,
    );

/** Each row's number and label, and each slice's, in order. */
async function ties(page: Page) {
  const rows = await page.locator('.option-list .option').evaluateAll((items) =>
    items.map((item) => {
      const swatch = item.querySelector('.swatch') ?? item;
      const number = getComputedStyle(swatch, '::before').content.replaceAll('"', '');
      return `${number}. ${String(item.querySelector('.option-label')?.textContent)}`;
    }),
  );
  const slices = await page
    .locator('wom-wheel .slice-label')
    .evaluateAll((labels) => labels.map((label) => label.textContent.replace(/\s+/g, ' ').trim()));
  return { rows, slices };
}

test.describe('forced colours', () => {
  test.skip(({ browserName }) => browserName === 'webkit', 'WebKit has no forced colours.');
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    await openApp(page);
  });

  test('draws every slice with a visible border and a number that its row shows too', async ({
    page,
  }) => {
    const canvas = await systemColor(page, 'Canvas');
    const ink = await systemColor(page, 'CanvasText');
    expect(canvas).not.toBe(ink);
    const wheel = 'wom-wheel path.slice';
    expect(new Set(await style(page, wheel, 'fill'))).toEqual(new Set([canvas]));
    expect(new Set(await style(page, wheel, 'stroke'))).toEqual(new Set([ink]));
    expect(new Set(await style(page, '.slice-label', 'fill'))).toEqual(new Set([ink]));
    expect(await style(page, '.wheel-pointer', 'fill')).toEqual([ink]);
    expect(new Set(await style(page, '.option-list .swatch', 'border-top-color'))).toEqual(
      new Set([ink]),
    );
    expect(new Set(await style(page, '.slice-number', 'display'))).toEqual(new Set(['inline']));

    const rows = await ties(page);
    expect(rows.rows[0]).toBe('1. Do the dishes');
    expect(rows.rows).toHaveLength(6);
    const titles = await page.locator('wom-wheel .slice title').allTextContents();
    expect(rows.rows).toEqual(titles.map((title, i) => `${String(i + 1)}. ${title}`));
    expect(rows.slices.map((label) => label.split('. ')[0])).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
    ]);

    // The numbered labels stay between the hub and the rim.
    const labels = await page.locator('.slice-label').evaluateAll((elements) =>
      elements.map((element) => {
        const text = element as SVGTextElement;
        const radius = Math.hypot(Number(text.getAttribute('x')), Number(text.getAttribute('y')));
        const half = text.getBBox().width / 2;
        return { inner: radius - half, outer: radius + half };
      }),
    );
    for (const { inner, outer } of labels) {
      expect(inner).toBeGreaterThanOrEqual(9);
      expect(outer).toBeLessThanOrEqual(96);
    }
  });

  test('keeps paused, disabled, checked and focused states visible', async ({ page }) => {
    const gray = await systemColor(page, 'GrayText');
    await page.getByRole('button', { name: 'Edit Do the dishes' }).click();
    await page.getByRole('button', { name: 'Pause Do the dishes' }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    const paused = '.option.is-paused .swatch';
    await expect(page.locator(paused)).not.toHaveAttribute('data-number');
    expect(await style(page, paused, 'border-top-style')).toEqual(['solid']);
    await expect(page.locator('.option.is-paused')).toContainText('Paused');
    // The rows after it take the numbers of the slices that are left.
    expect((await ties(page)).rows[1]).toBe('1. Take out the trash');

    // By keyboard: after a click, Firefox shows no ring for focus that a script gives.
    await page.getByLabel('Spin length').focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Spin length')).toBeFocused();
    expect(await style(page, '.spin-length select', 'outline-style')).toEqual(['solid']);

    // Off until sound is on.
    expect(await style(page, '.volume select', 'color')).toEqual([gray]);

    const toggle = page.getByRole('checkbox', { name: 'Confetti' });
    const before = await toggle.screenshot();
    await toggle.check();
    expect((await toggle.screenshot()).equals(before)).toBe(false);
  });

  test('keeps confetti and the presenter view usable', async ({ page }) => {
    const ink = await systemColor(page, 'CanvasText');
    await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'no-preference' });
    await page.getByLabel('Spin length').selectOption('none');
    await page.getByRole('checkbox', { name: 'Confetti' }).check();
    await page.getByRole('button', { name: 'Spin', exact: true }).click();
    await expect(page.locator('.confetti-piece').first()).toBeAttached();
    expect(new Set(await style(page, '.confetti-piece', 'background-color'))).toEqual(
      new Set([ink]),
    );
    await page.getByRole('button', { name: 'Presenter view' }).click();
    await expect(page.getByRole('button', { name: 'Leave presenter view' })).toBeInViewport();
    await expect(result(page)).toContainText('Fate has chosen:');
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`passes axe, ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, forcedColors: 'active' });
      await page.reload();
      await expect(page.locator('.app')).toHaveAttribute('data-theme', colorScheme);
      const { violations } = await new AxeBuilder({ page }).exclude('.slice-label').analyze();
      expect(violations.map((violation) => violation.id)).toEqual([]);
    });
  }
});

test.describe('more contrast', () => {
  test('numbers the slices and the rows, and hides the numbers otherwise', async ({ page }) => {
    await openApp(page);
    await expect(page.locator('.slice-number').first()).toBeHidden();
    expect(await style(page, '.option-list .swatch', 'content', '::before')).not.toContain('"1"');
    await page.emulateMedia({ contrast: 'more' });
    expect((await ties(page)).rows[0]).toBe('1. Do the dishes');
    expect(new Set(await style(page, '.slice-number', 'display'))).toEqual(new Set(['inline']));
    const { violations } = await new AxeBuilder({ page }).exclude('.slice-label').analyze();
    expect(violations.map((violation) => violation.id)).toEqual([]);
  });
});

test.describe('QR code', () => {
  // A test each: WebKit takes several seconds for one scan on a CI runner.
  for (const theme of ['light', 'dark']) {
    for (const palette of ['classic', 'ocean', 'forest']) {
      test(`scans after a change to ${palette} ${theme}`, async ({ page }) => {
        await openApp(page);
        const link = await showCode(page);
        await page.getByLabel('Theme').selectOption(theme);
        await page.getByLabel('Colours').selectOption(palette);
        await expect(page.locator('.app')).toHaveAttribute('data-theme', theme);
        await expect(page.locator('.app')).toHaveAttribute('data-palette', palette);
        expect(await scanCode(page)).toBe(link);
      });
    }
  }

  test('scans with more contrast', async ({ page }) => {
    await page.emulateMedia({ contrast: 'more', colorScheme: 'dark' });
    await openApp(page);
    const link = await showCode(page);
    expect(await scanCode(page)).toBe(link);
  });

  test('scans in forced colours', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'WebKit has no forced colours.');
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ forcedColors: 'active', colorScheme });
      await openApp(page);
      const link = await showCode(page);
      expect(await scanCode(page), colorScheme).toBe(link);
    }
  });
});
