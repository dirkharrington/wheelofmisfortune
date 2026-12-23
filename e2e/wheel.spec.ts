import type { Page } from '@playwright/test';
import { copyText, expect, openApp, optionItems, result, test } from './fixtures';

const DEFAULTS = [
  'Do the dishes',
  'Take out the trash',
  'Fold the laundry',
  'Walk the dog',
  'Clean the bathroom',
  'Buy the snacks',
];

function optionsPanel(page: Page) {
  return page.getByRole('region', { name: /^Options/ });
}

test.describe('wheel', () => {
  test('shows the default wheel', async ({ page }) => {
    await openApp(page);
    await expect(optionItems(page)).toHaveCount(DEFAULTS.length);
    await expect(page.locator('wom-wheel path.slice')).toHaveCount(DEFAULTS.length);
    await expect(page.getByRole('button', { name: 'Spin' })).toBeEnabled();
  });

  test('adds several options from the bar', async ({ page }) => {
    await openApp(page);
    const input = page.getByLabel('Add options');
    await input.fill('pizza, tacos');
    await expect(page.locator('#wom-option-status')).toHaveText('Press Enter to add pizza, tacos.');
    await input.press('Enter');
    await expect(page.locator('#wom-option-status')).toHaveText('Added 2 options.');
    await expect(input).toHaveValue('');
    await expect(optionItems(page)).toHaveCount(DEFAULTS.length + 2);
  });

  test('explains why an option is refused', async ({ page }) => {
    await openApp(page);
    const input = page.getByLabel('Add options');
    await input.fill('do the DISHES');
    await expect(page.locator('#wom-option-status')).toHaveText(
      'That option is already on the wheel.',
    );
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await input.press('Escape');
    await expect(input).toHaveValue('');
  });

  test('spins and announces a winner from the wheel', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Spin' }).click();
    await expect(result(page)).toContainText('Fate has chosen:');
    const winner = (await page.locator('.result-label').textContent())?.trim() ?? '';
    expect(DEFAULTS).toContain(winner);
    await expect(page.locator('.history-item')).toHaveCount(1);
    await expect(page.locator('.history-label').first()).toHaveText(winner);
  });

  test('spins on Space and focuses the bar on "/"', async ({ page }) => {
    await openApp(page);
    await page.locator('.brand-title').click();
    await page.keyboard.press('Space');
    await expect(result(page)).toContainText('Fate has chosen:');
    await page.keyboard.press('/');
    await expect(page.getByLabel('Add options')).toBeFocused();
  });

  test('jumps to the bar on "/" after a spin from the button, and types it there', async ({
    page,
  }) => {
    await openApp(page);
    const spin = page.getByRole('button', { name: 'Spin' });
    await spin.click();
    await expect(result(page)).toContainText('Fate has chosen:');
    await expect(spin).toBeFocused();
    await page.keyboard.press('/');
    const bar = page.getByLabel('Add options');
    await expect(bar).toBeFocused();
    await expect(bar).toHaveValue('');
    await page.keyboard.press('/');
    await expect(bar).toHaveValue('/');
  });

  test('removes the winner in misfortune mode', async ({ page }) => {
    await openApp(page);
    await page.getByLabel('Misfortune mode: remove the winner after each spin').check();
    await page.getByRole('button', { name: 'Spin' }).click();
    await expect(result(page)).toContainText('Fate has chosen:');
    await expect(optionItems(page)).toHaveCount(DEFAULTS.length - 1);
  });

  test('removes options one by one and clears them all', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Remove Do the dishes' }).click();
    await expect(optionItems(page)).toHaveCount(DEFAULTS.length - 1);
    await page.getByRole('button', { name: 'Clear all' }).click();
    await expect(optionItems(page)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Spin' })).toBeDisabled();
    await expect(result(page)).toHaveText('Add at least two options to spin.');
  });

  for (const [name, index] of [
    ['first', 0],
    ['last', DEFAULTS.length - 1],
  ] as const) {
    test(`removes one option on a double-click on the ${name} one`, async ({ page }) => {
      await openApp(page);
      const button = optionItems(page)
        .nth(index)
        .getByRole('button', { name: /^Remove/ });
      await button.scrollIntoViewIfNeeded();
      const box = await button.boundingBox();
      expect(box).not.toBeNull();
      if (box === null) return;
      // By position, as a real mouse does: something else is under the pointer by the second click.
      await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2, { delay: 30 });
      await expect(optionItems(page)).toHaveCount(DEFAULTS.length - 1);
      // Focus is on Undo, not on the page: the next Space puts the option back and spins nothing.
      await expect(optionsPanel(page).getByRole('button', { name: 'Undo' })).toBeFocused();
      await page.keyboard.press('Space');
      await expect(optionItems(page)).toHaveCount(DEFAULTS.length);
      await expect(result(page)).toHaveText('');
    });
  }

  test('pauses an option, over a reload, until it is resumed', async ({ page }) => {
    await openApp(page);
    await page.getByRole('button', { name: 'Edit Walk the dog' }).click();
    await page.getByRole('button', { name: 'Pause Walk the dog' }).click();
    await page.reload();
    await expect(page.locator('wom-wheel path.slice')).toHaveCount(DEFAULTS.length - 1);
    await expect(optionItems(page).nth(3).locator('.option-state')).toHaveText('Paused');
    await expect(optionsPanel(page).locator('.panel-count')).toHaveText('6 / 24');
    await page.getByRole('button', { name: 'Edit Walk the dog' }).click();
    await page.getByRole('button', { name: 'Resume Walk the dog' }).click();
    await expect(page.locator('wom-wheel path.slice')).toHaveCount(DEFAULTS.length);
  });

  test('moves an option by keyboard, and announces where it is', async ({ page }) => {
    await openApp(page);
    const labels = optionItems(page).locator('.option-label, input');
    await page.getByRole('button', { name: 'Edit Fold the laundry' }).press('Enter');
    const up = page.getByRole('button', { name: 'Move up Fold the laundry' });
    const down = page.getByRole('button', { name: 'Move down Fold the laundry' });
    const status = optionsPanel(page).locator('.options-status');
    await up.press('Enter');
    await expect(up).toBeFocused();
    await expect(status).toHaveText('Moved "Fold the laundry" to position 2 of 6.');
    await page.keyboard.press('Enter');
    await expect(status).toHaveText('Moved "Fold the laundry" to position 1 of 6.');
    await expect(down).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(down).toBeFocused();
    await expect(status).toHaveText('Moved "Fold the laundry" to position 2 of 6.');
    await page.reload();
    await expect(labels.nth(1)).toHaveText('Fold the laundry');
  });

  for (const direction of ['up', 'down'] as const) {
    test(`moves one place ${direction} for a double-click, and nothing else happens`, async ({
      page,
    }) => {
      await openApp(page);
      await page.getByRole('button', { name: 'Edit Fold the laundry' }).click();
      const move = page.getByRole('button', { name: `Move ${direction} Fold the laundry` });
      await move.scrollIntoViewIfNeeded();
      const box = await move.boundingBox();
      expect(box).not.toBeNull();
      if (box === null) return;
      // By position: the row has gone from under the pointer by the second click.
      await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2, { delay: 60 });
      const place = direction === 'up' ? 2 : 4;
      await expect(optionsPanel(page).locator('.options-status')).toHaveText(
        `Moved "Fold the laundry" to position ${String(place)} of 6.`,
      );
      await expect(move).toBeFocused();
      await expect(page.getByRole('button', { name: /^Pause/ })).toBeVisible();
      await expect(optionItems(page)).toHaveCount(DEFAULTS.length);
    });
  }

  test('sorts and shuffles, with a way back', async ({ page }) => {
    await openApp(page);
    const labels = optionItems(page).locator('.option-label');
    const undo = optionsPanel(page).getByRole('button', { name: 'Undo' });
    await page.getByRole('button', { name: 'Sort A to Z' }).click();
    await expect(labels).toHaveText([...DEFAULTS].sort((a, b) => a.localeCompare(b)));
    await undo.click();
    await expect(labels).toHaveText(DEFAULTS);
    await expect(page.getByRole('button', { name: 'Sort A to Z' })).toBeFocused();
    // One order in 720 is the one it started in.
    await page.getByRole('button', { name: 'Shuffle' }).click();
    await expect(optionsPanel(page).locator('.options-status')).toContainText('huffle');
    await expect(labels).toHaveCount(DEFAULTS.length);
  });

  test('edits an option in place from the keyboard', async ({ page }) => {
    await openApp(page);
    const edit = page.getByRole('button', { name: 'Edit Walk the dog' });
    await edit.press('Enter');
    const field = page.getByRole('textbox', { name: 'Edit Walk the dog' });
    await expect(field).toBeFocused();
    // Space and "/" are text here, not shortcuts, and the selected old name is replaced.
    await page.keyboard.type('Walk / feed x2');
    await expect(field).toBeFocused();
    await expect(result(page)).toHaveText('');
    await page.keyboard.press('Enter');
    const saved = page.getByRole('button', { name: 'Edit Walk / feed' });
    await expect(saved).toBeFocused();
    await expect(optionItems(page).nth(3)).toContainText('Walk / feed');

    await saved.press('Enter');
    await expect(page.getByRole('textbox', { name: 'Edit Walk / feed' })).toBeFocused();
    await page.keyboard.type('nothing');
    await page.keyboard.press('Escape');
    await expect(saved).toBeFocused();
    await page.reload();
    await expect(optionItems(page).nth(3).locator('.option-weight')).toContainText('\u00d72');
  });

  test('keeps focus off the page after a double-click on Edit, Save and Cancel', async ({
    page,
  }) => {
    await openApp(page);
    const focused = () => page.evaluate(() => document.activeElement?.tagName);
    for (const [open, then] of [
      ['Edit Walk the dog', 'Cancel'],
      ['Edit Walk the dog', 'Save'],
    ] as const) {
      for (const name of [open, then]) {
        const scope = name.startsWith('Edit') ? page : page.locator('.option-edit');
        const button = scope.getByRole('button', { name, exact: true });
        await button.scrollIntoViewIfNeeded();
        const box = await button.boundingBox();
        expect(box).not.toBeNull();
        if (box === null) return;
        await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2, { delay: 60 });
        expect(['BUTTON', 'INPUT']).toContain(await focused());
      }
    }
    await expect(optionItems(page)).toHaveCount(DEFAULTS.length);
  });

  test('undoes a removal and Clear all from the keyboard', async ({ page }) => {
    await openApp(page);
    const panel = optionsPanel(page);
    const undo = panel.getByRole('button', { name: 'Undo' });
    await page.getByRole('button', { name: 'Remove Fold the laundry' }).press('Enter');
    await expect(undo).toBeFocused();
    await expect(panel.locator('.options-status')).toHaveText(
      'Removed "Fold the laundry". You can undo this.',
    );
    await page.keyboard.press('Enter');
    await expect(optionItems(page).locator('.option-label')).toHaveText(DEFAULTS);
    await expect(page.getByRole('button', { name: 'Remove Fold the laundry' })).toBeFocused();

    await page.getByRole('button', { name: 'Clear all' }).press('Enter');
    await expect(undo).toBeFocused();
    await page.keyboard.press('Space');
    await expect(optionItems(page).locator('.option-label')).toHaveText(DEFAULTS);
    await expect(page.getByRole('button', { name: 'Clear all' })).toBeFocused();
    await page.reload();
    await expect(optionItems(page).locator('.option-label')).toHaveText(DEFAULTS);
  });

  test('undoes Clear history, until the next result', async ({ page }) => {
    await openApp(page);
    const panel = page.getByRole('region', { name: 'Recent results' });
    const undo = panel.getByRole('button', { name: 'Undo' });
    const clearHistory = page.getByRole('button', { name: 'Clear history' });
    await page.getByRole('button', { name: 'Spin' }).click();
    await clearHistory.click();
    await expect(undo).toBeFocused();
    await expect(panel.locator('.history-item')).toHaveCount(0);
    await undo.click();
    await expect(panel.locator('.history-item')).toHaveCount(1);
    await expect(clearHistory).toBeFocused();

    await clearHistory.click();
    await page.getByRole('button', { name: 'Spin' }).click();
    await expect(panel.locator('.history-item')).toHaveCount(1);
    await expect(undo).toHaveCount(0);
  });

  for (const name of ['Clear all', 'Clear history', 'Undo'] as const) {
    test(`keeps focus off the page after a double-click on ${name}`, async ({ page }) => {
      await openApp(page);
      await page.getByRole('button', { name: 'Spin' }).click();
      if (name === 'Undo') await page.getByRole('button', { name: 'Clear all' }).click();
      const button = page.getByRole('button', { name });
      await button.scrollIntoViewIfNeeded();
      const box = await button.boundingBox();
      expect(box).not.toBeNull();
      if (box === null) return;
      // The button is gone by the second click, which lands on whatever is there now.
      await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2, { delay: 60 });
      expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BUTTON');
    });
  }

  test('never switches misfortune mode on by a double-click on an option', async ({ page }) => {
    await openApp(page);
    const box = page.getByLabel('Misfortune mode: remove the winner after each spin');
    const { width } = page.viewportSize() ?? { width: 0 };
    // Removing a row shortens the page. At its end everything then moves down, and the box can land under the pointer.
    for (let up = 0; up <= 40; up += 8) {
      await page.evaluate(() => {
        const state = { options: [{ label: 'a' }, { label: 'b' }], eliminate: false, history: [] };
        localStorage.setItem('wheelofmisfortune:v2', JSON.stringify(state));
      });
      await page.reload();
      // A screen just tall enough for the first row to be on it at the end of the page, however long the panels are.
      const height = await optionItems(page)
        .first()
        .evaluate(
          (row) =>
            document.documentElement.scrollHeight - row.getBoundingClientRect().top - scrollY,
        );
      await page.setViewportSize({ width, height: Math.ceil(height) + 16 });
      await page.evaluate((y) => {
        window.scrollTo(0, document.documentElement.scrollHeight - window.innerHeight - y);
      }, up);
      const button = await optionItems(page)
        .first()
        .getByRole('button', { name: /^Remove/ })
        .boundingBox();
      expect(button).not.toBeNull();
      if (button === null) return;
      expect(button.y).toBeGreaterThanOrEqual(0);
      // The pause lets the page move between the clicks, as it does for a person.
      await page.mouse.dblclick(button.x + button.width / 2, button.y + button.height / 2, {
        delay: 60,
      });
      await expect(optionItems(page)).toHaveCount(1);
      await expect(box).not.toBeChecked();
    }
  });

  test('spins once on a double-click, and removes one option in misfortune mode', async ({
    page,
  }) => {
    await openApp(page);
    const box = page.getByLabel('Misfortune mode: remove the winner after each spin');
    await box.dblclick();
    await expect(box).toBeChecked();
    await page.getByRole('button', { name: 'Spin' }).dblclick();
    await expect(result(page)).toContainText('Fate has chosen:');
    await expect(optionItems(page)).toHaveCount(DEFAULTS.length - 1);
    await expect(page.locator('.history-item')).toHaveCount(1);
  });

  test('adds once on a double-click on Add', async ({ page }) => {
    await openApp(page);
    await page.getByLabel('Add options').fill('pizza');
    await page.getByRole('button', { name: 'Add', exact: true }).dblclick();
    await expect(page.locator('#wom-option-status')).toHaveText('Added pizza.');
  });

  test('remembers options, mode and theme after a reload', async ({ page }) => {
    await openApp(page);
    await page.getByLabel('Add options').fill('pizza');
    await page.getByLabel('Add options').press('Enter');
    await page.getByLabel('Misfortune mode: remove the winner after each spin').check();
    await page.getByLabel('Theme').selectOption('dark');
    await page.reload();
    await expect(optionItems(page)).toHaveCount(DEFAULTS.length + 1);
    await expect(
      page.getByLabel('Misfortune mode: remove the winner after each spin'),
    ).toBeChecked();
    await expect(page.locator('wom-root')).toHaveAttribute('data-theme', 'dark');
  });

  test('follows the system colour scheme', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await openApp(page);
    await expect(page.locator('wom-root')).toHaveAttribute('data-theme', 'dark');
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('wom-root')).toHaveAttribute('data-theme', 'light');
  });
});

test('a pasted list adds one option per line', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeFocused();
  await copyText(page, 'ramen\n\nfalafel\ngnocchi\n');
  const bar = page.getByRole('textbox', { name: 'Add options' });
  await bar.focus();
  await page.keyboard.press('ControlOrMeta+v');
  await expect(bar).toHaveValue('ramen, falafel, gnocchi');
  await page.keyboard.press('Enter');
  await expect(optionItems(page)).toHaveCount(3);
  await expect(bar).toHaveValue('');
});

test('plain pasted text behaves as usual, undo included, and too much is refused', async ({
  page,
}) => {
  await openApp(page);
  const bar = page.getByRole('textbox', { name: 'Add options' });
  await copyText(page, 'night');
  await bar.fill('pizza ');
  await bar.press('ControlOrMeta+v');
  await expect(bar).toHaveValue('pizza night');
  await bar.press('ControlOrMeta+z');
  await expect(bar).toHaveValue('pizza ');

  await copyText(page, 'x'.repeat(2400));
  await bar.focus();
  await page.keyboard.press('End');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(bar).toHaveValue('pizza ');
  await expect(page.getByText('Nothing was pasted.')).toBeVisible();
});

test('a starter wheel loads with one click, and Undo brings the list back', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Yes or no starter wheel' }).click();
  await expect(page.getByRole('button', { name: 'Spin' })).toBeFocused();
  await expect(optionItems(page)).toHaveCount(2);
  await optionsPanel(page).getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: 'Yes or no starter wheel' })).toBeFocused();
  await expect(optionItems(page)).toHaveText(DEFAULTS.map((label) => new RegExp(label)));
});
