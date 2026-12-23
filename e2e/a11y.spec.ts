import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import {
  LONG_RESULTS,
  copyText,
  clearAll,
  expect,
  linkFragment,
  openApp,
  result,
  saveWheel,
  storeResults,
  test,
} from './fixtures';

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
    test(`the shortcuts help, ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page);
      await page.getByRole('button', { name: 'Keyboard shortcuts' }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expectNoViolations(page);
    });

    test(`a saved wheel open for renaming, then refused, ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page);
      await saveWheel(page, 'Chores');
      await saveWheel(page, 'Dinner');
      await page.getByRole('button', { name: 'Edit saved wheel Dinner' }).click();
      const name = page.getByLabel('New name for Dinner');
      await expect(name).toBeFocused();
      await expectNoViolations(page);
      await name.fill('chores');
      await name.press('Enter');
      await expect(name).toHaveAttribute('aria-invalid', 'true');
      await expectNoViolations(page);
    });

    for (const [method, message] of [
      ['getItem', "Your saved options can't be read, so changes here aren't kept."],
      ['setItem', "Changes can't be saved: this browser's storage is blocked or full."],
    ] as const) {
      test(`storage that throws on ${method}, ${theme} theme`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: theme });
        await page.addInitScript((name) => {
          Object.defineProperty(Storage.prototype, name, {
            value() {
              throw new DOMException('blocked', 'SecurityError');
            },
          });
        }, method);
        await openApp(page);
        await page.getByRole('button', { name: 'Remove Walk the dog' }).click();
        await expect(page.locator('.save-warning')).toContainText(message);
        await expectNoViolations(page);
      });
    }

    test(`a file to import, previewed and then refused, ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page);
      const choose = (text: string) =>
        page.locator('input[type="file"]').setInputFiles({
          name: 'wheels.json',
          mimeType: 'application/json',
          buffer: Buffer.from(text),
        });
      await choose(
        '{"format":"wheelofmisfortune","version":1,"wheels":[{"name":"Dinner","options":' +
          '[{"label":"pizza","weight":3},{"label":"sushi","paused":true}]}]}',
      );
      await expect(page.getByRole('heading', { name: 'Import these wheels?' })).toBeFocused();
      await expectNoViolations(page);
      await choose('{}');
      await expect(page.locator('.file-status')).toContainText("Couldn't import that file.");
      await expectNoViolations(page);
    });

    test(`a wheel from a link on offer, then a link refused, ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page);
      await page.goto(`./${linkFragment([{ label: 'ramen', weight: 3 }, { label: 'sushi' }])}`);
      await expect(
        page.getByRole('heading', { name: 'Someone shared a wheel with you' }),
      ).toBeFocused();
      await expectNoViolations(page);
      await page.goto('./#wheel=cut');
      await expect(page.locator('.link-refusal')).toContainText("That link couldn't be opened.");
      await expectNoViolations(page);
    });

    test(`a starter wheel loaded with Undo showing, ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page);
      await page.getByRole('button', { name: 'Dinner starter wheel' }).click();
      await expect(page.getByText('Loaded the "Dinner" starter wheel.')).toBeVisible();
      await expectNoViolations(page);
    });

    test(`a pasted list, then a paste that is too long, ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page);
      const bar = page.getByLabel('Add options');
      const paste = async (text: string) => {
        await copyText(page, text);
        await bar.press('ControlOrMeta+v');
      };
      await paste('ramen\nfalafel');
      await expect(bar).toHaveValue('ramen, falafel');
      await expectNoViolations(page);
      await paste('x'.repeat(2401));
      await expect(page.getByText('Nothing was pasted.')).toBeVisible();
      await expectNoViolations(page);
    });

    test(`a turning wheel with Skip showing, ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page, { reducedMotion: false });
      await page.getByLabel('Spin length').selectOption('long');
      await page.locator('.spin-button').click();
      await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
      await expectNoViolations(page);
    });

    test(`the presenter view with a result, ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page);
      await page.getByRole('button', { name: 'Presenter view' }).click();
      await page.getByRole('button', { name: 'Spin', exact: true }).click();
      await expect(result(page)).toContainText('Fate has chosen:');
      await expectNoViolations(page);
    });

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

    test(`saved wheels with Undo showing, then with an error, ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page);
      await saveWheel(page, 'Chores');
      await saveWheel(page, 'Dinner');
      await page.getByRole('button', { name: 'Delete saved wheel Dinner' }).click();
      await expect(page.getByRole('button', { name: 'Undo' })).toBeFocused();
      await expectNoViolations(page);

      await page.getByLabel('Save this wheel as').fill('x'.repeat(41));
      await expect(page.locator('#wom-wheel-name-status')).toHaveText(
        'A name can be 40 characters at most.',
      );
      await expectNoViolations(page);
    });
  }

  test('weighted options', async ({ page }) => {
    await openApp(page);
    await page.getByLabel('Add options').fill('pizza x10');
    await page.getByLabel('Add options').press('Enter');
    await expect(page.locator('.option-weight')).toBeVisible();
    await expectNoViolations(page);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`an option being edited, then refused, ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page);
      await page.getByRole('button', { name: 'Edit Walk the dog' }).click();
      await expect(page.getByRole('textbox', { name: 'Edit Walk the dog' })).toBeFocused();
      await expectNoViolations(page);
      await page.keyboard.type('a, b');
      await expect(page.locator('#wom-edit-status')).toContainText('one option at a time');
      await expectNoViolations(page);
    });
  }

  for (const theme of ['light', 'dark'] as const) {
    test(`a paused option, at rest and open, ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page);
      const edit = page.getByRole('button', { name: 'Edit Walk the dog' });
      await edit.click();
      await page.getByRole('button', { name: 'Pause Walk the dog' }).click();
      await expect(page.getByRole('button', { name: 'Resume Walk the dog' })).toBeFocused();
      await expectNoViolations(page);
      await page.getByRole('button', { name: 'Cancel' }).click();
      await expect(edit).toBeFocused();
      await expect(edit).toHaveAccessibleDescription('Paused');
      await expectNoViolations(page);
    });
  }

  test('after sorting, with a row open for moving', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Sort A to Z' }).click();
    await page.getByRole('button', { name: 'Edit Walk the dog' }).click();
    await expect(page.getByRole('button', { name: 'Move up Walk the dog' })).toBeVisible();
    await expectNoViolations(page);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`100 results with counts, shown in part and in full, ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page);
      await storeResults(page, LONG_RESULTS);
      await page.reload();
      await expect(page.locator('.history-item')).toHaveCount(10);
      await expectNoViolations(page);
      await page.getByRole('button', { name: 'Show all results' }).click();
      await expect(page.locator('.history-item')).toHaveCount(100);
      await expectNoViolations(page);
    });
  }

  test('empty wheel', async ({ page }) => {
    await openApp(page);
    await clearAll(page);
    await expectNoViolations(page);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`cleared options and results with Undo showing, ${theme} theme`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page);
      await page.getByRole('button', { name: 'Spin' }).click();
      await page.getByRole('button', { name: 'Clear history' }).click();
      await clearAll(page);
      await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(2);
      await expectNoViolations(page);
    });
  }
});
