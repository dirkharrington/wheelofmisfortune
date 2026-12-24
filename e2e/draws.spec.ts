import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { clearAll, clipboardText, expect, openApp, test } from './fixtures';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectNoViolations(page: Page): Promise<void> {
  // Slice labels are checked by tests/policy.test.mjs (see a11y.spec.ts).
  const { violations } = await new AxeBuilder({ page })
    .withTags(TAGS)
    .exclude('.slice-label')
    .analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

/** No sideways scroll, and 44 px targets in the panel. */
async function expectFits(page: Page): Promise<void> {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
  for (const target of await page.locator('wom-draws').locator('button, select').all()) {
    const box = await target.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(43.5);
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(43.5);
  }
}

const labels = ['W'.repeat(40), 'M'.repeat(40), 'sushi'];

async function useLabels(page: Page): Promise<void> {
  await clearAll(page);
  const bar = page.getByLabel('Add options');
  await bar.fill(labels.join(', '));
  await bar.press('Enter');
  await expect(page.locator('.option-list .option:not(.option-empty)')).toHaveCount(3);
}

test.describe('draws', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`puts all in order and copies the result, ${theme} theme`, async ({
      page,
      context,
      browserName,
    }) => {
      if (browserName === 'chromium') await context.grantPermissions(['clipboard-write']);
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page);
      await useLabels(page);
      const panel = page.locator('wom-draws');
      const draw = panel.getByRole('button', { name: 'Put all 3 in order' });
      await draw.click();
      await expect(draw).toBeFocused();
      const items = panel.locator('.draw-order li');
      // The list is drawn a moment after the click, and reading its texts doesn't wait for it.
      await expect(items).toHaveCount(labels.length);
      const order = await items.allTextContents();
      expect([...order].sort()).toEqual([...labels].sort());
      await panel.getByRole('button', { name: 'Copy result' }).click();
      await expect(panel.locator('.draw-copy-status')).toHaveText('Result copied.');
      await expectNoViolations(page);
      await expectFits(page);
      await expect(page.locator('.history-item')).toHaveCount(0);
      expect(await clipboardText(page)).toBe(
        order.map((label, i) => `${String(i + 1)}. ${label}`).join('\n'),
      );
    });

    test(`a refused copy, a changed list and too few options, ${theme} theme`, async ({ page }) => {
      await page.addInitScript(() => {
        Object.defineProperty(Clipboard.prototype, 'writeText', {
          value: () => Promise.reject(new DOMException('denied', 'NotAllowedError')),
        });
      });
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page);
      await useLabels(page);
      const panel = page.locator('wom-draws');
      await panel.getByLabel('How many to draw').selectOption('2');
      await panel.getByRole('button', { name: 'Draw 2' }).click();
      await expect(panel.locator('.draw-order li')).toHaveCount(2);
      await panel.getByRole('button', { name: 'Copy result' }).click();
      await expect(panel.getByLabel('Result of this draw')).toBeFocused();
      await expectNoViolations(page);
      await expectFits(page);

      await clearAll(page);
      await expect(panel.locator('.draw-outdated')).toBeVisible();
      await expect(panel.locator('.draw-state')).toHaveText(
        'Add at least two options to draw from.',
      );
      await expect(panel.getByRole('button', { name: 'Draw', exact: true })).toBeDisabled();
      await expectNoViolations(page);
      await expectFits(page);
    });
  }

  for (const theme of ['light', 'dark'] as const) {
    test(`makes teams and copies them a line each, ${theme} theme`, async ({
      page,
      context,
      browserName,
    }) => {
      if (browserName === 'chromium') await context.grantPermissions(['clipboard-write']);
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page);
      await useLabels(page);
      const panel = page.locator('wom-draws');
      await panel.getByRole('button', { name: 'Make 2 teams' }).click();
      const teams = panel.locator('.draw-team');
      await expect(teams).toHaveCount(2);
      const members = await Promise.all(
        [teams.nth(0), teams.nth(1)].map((team) => team.locator('li').allTextContents()),
      );
      expect(members.map((team) => team.length)).toEqual([2, 1]);
      expect(members.flat().sort()).toEqual([...labels].sort());
      await panel.getByRole('button', { name: 'Copy result' }).click();
      await expect(panel.locator('.draw-copy-status')).toHaveText('Result copied.');
      await expectNoViolations(page);
      await expectFits(page);
      expect(await clipboardText(page)).toBe(
        members.map((team, i) => `Team ${String(i + 1)}: ${team.join(', ')}`).join('\n'),
      );
    });
  }
});
