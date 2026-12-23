import AxeBuilder from '@axe-core/playwright';
import { expect, openApp, result, test } from './fixtures';

const PALETTES = [
  ['classic', 'Classic'],
  ['ocean', 'Ocean'],
  ['forest', 'Forest'],
] as const;

test.describe('colour themes', () => {
  for (const theme of ['light', 'dark'] as const) {
    for (const [value, name] of PALETTES) {
      test(`${name}, ${theme}, is drawn, kept over a reload and passes axe`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: theme });
        await openApp(page);
        await page.getByLabel('Colours').selectOption(name);
        await page.reload();
        const app = page.locator('.app');
        await expect(app).toHaveAttribute('data-palette', value);
        await expect(app).toHaveAttribute('data-theme', theme);
        await expect(page.getByLabel('Colours')).toHaveValue(value);
        // Every slice takes its colour from the chosen theme's token.
        const slices = await page.locator('wom-wheel path.slice').evaluateAll((paths) =>
          paths.map((path) => {
            const probe = document.createElement('span');
            path.closest('.app')?.append(probe);
            probe.style.color = `var(--wom-slice-${path.getAttribute('data-color') ?? ''})`;
            const token = getComputedStyle(probe).color;
            probe.remove();
            return [getComputedStyle(path).fill, token];
          }),
        );
        expect(slices).toHaveLength(6);
        for (const [fill, token] of slices) expect(fill).toBe(token);
        // A result, an error and a focused field, so that those colours are on the page.
        await page.getByRole('button', { name: 'Spin', exact: true }).click();
        await expect(result(page)).toContainText('Fate has chosen:');
        const bar = page.getByLabel('Add options');
        await bar.fill('Walk the dog');
        await bar.press('Enter');
        await expect(bar).toHaveAttribute('aria-invalid', 'true');
        const { violations } = await new AxeBuilder({ page }).exclude('.slice-label').analyze();
        expect(violations.map((violation) => violation.id)).toEqual([]);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
        ).toBeLessThanOrEqual(0);
      });
    }
  }

  test('keeps the top bar controls at 44 px and on one line at 360 px', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'About the narrow screen.');
    await openApp(page);
    const boxes = [];
    for (const control of [
      page.getByLabel('Theme'),
      page.getByLabel('Colours'),
      page.getByRole('button', { name: 'Keyboard shortcuts' }),
    ]) {
      const box = await control.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
      expect(box?.width).toBeGreaterThanOrEqual(44);
      boxes.push(Math.round((box?.y ?? 0) + (box?.height ?? 0)));
    }
    expect(new Set(boxes).size).toBe(1);
  });
});
