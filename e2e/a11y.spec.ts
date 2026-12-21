import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, openApp, result, test } from './fixtures';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectNoViolations(page: Page): Promise<void> {
  // axe measures SVG <text> against the page background, not the slice it sits on, so the slice labels fail in the
  // light theme only. They are aria-hidden (each slice's <title> names it), and tests/policy.test.mjs checks their real
  // contrast against every slice colour.
  const { violations } = await new AxeBuilder({ page })
    .withTags(TAGS)
    .exclude('.slice-label')
    .analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

test.describe('accessibility (axe)', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`default page, ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page);
      await expectNoViolations(page);
    });

    test(`after a spin, with an error showing, ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page);
      await page.getByRole('button', { name: 'Spin' }).click();
      await expect(result(page)).toContainText('Fate has chosen:');
      await page.getByLabel('Add options').fill('do the dishes, ' + 'x'.repeat(50));
      await expectNoViolations(page);
    });
  }

  test('empty wheel', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Clear all' }).click();
    await expectNoViolations(page);
  });
});
