import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import {
  clipboardText,
  expect,
  linkFragment,
  openApp,
  savedNames,
  storeWheels,
  test,
  clearAll,
  scanCode,
  showCode,
} from './fixtures';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const fileStatus = (page: Page) => page.locator('.file-status');

/** Presses the button by keyboard and hands the picker that opens these bytes. */
async function choose(page: Page, name: string, content: string): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await button(page, 'Import from a file').focus();
  await page.keyboard.press('Enter');
  await (
    await chooser
  ).setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(content) });
}

async function expectNoAxeViolations(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .exclude('.slice-label')
    .analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
}

test.describe('wheel files', () => {
  test('saves every wheel to a file and opens it again, by keyboard, under the real policy', async ({
    page,
  }) => {
    await openApp(page);
    await storeWheels(page, [
      ['Dinner', ['pizza', 'sushi']],
      ['Chores', ['dishes', 'bins']],
    ]);
    await page.reload();

    const download = page.waitForEvent('download');
    await button(page, 'Export wheels').focus();
    await page.keyboard.press('Enter');
    const saved = await download;
    expect(saved.suggestedFilename()).toBe('wheels.json');
    const text = await readFile(await saved.path(), 'utf8');
    expect(JSON.parse(text)).toMatchObject({ format: 'wheelofmisfortune', version: 1 });
    await expect(fileStatus(page)).toContainText('Saving 2 wheels to "wheels.json".');
    await expect(button(page, 'Export wheels')).toBeFocused();

    await button(page, 'Delete saved wheel Dinner').click();
    await expect(savedNames(page)).toHaveText(['Chores']);

    await choose(page, 'wheels.json', text);
    const title = page.getByRole('heading', { name: 'Import these wheels?' });
    await expect(title).toBeFocused();
    await expect(page.locator('.import-preview')).toContainText('Add "Dinner"');
    await expect(page.locator('.import-preview')).toContainText('"Chores" is already saved');
    await expect(savedNames(page)).toHaveText(['Chores']);
    await expectNoAxeViolations(page);
    await page.keyboard.press('Tab');
    await expect(button(page, 'Import')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(savedNames(page)).toHaveText(['Chores', 'Dinner']);
    await expect(button(page, 'Undo')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(savedNames(page)).toHaveText(['Chores']);
    await expect(button(page, 'Import from a file')).toBeFocused();

    // The same file again.
    await choose(page, 'wheels.json', text);
    await expect(title).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(button(page, 'Import from a file')).toBeFocused();
    await expect(fileStatus(page)).toHaveText('Nothing was imported.');
  });

  test('refuses a file that breaks a rule and one that is too big, changing nothing', async ({
    page,
  }) => {
    await openApp(page);
    const hostile = JSON.stringify({
      format: 'wheelofmisfortune',
      version: 1,
      wheels: [{ name: 'Trap', options: [{ label: 'piz\u200Bza' }] }],
    });
    await choose(page, 'trap.json', hostile);
    await expect(fileStatus(page)).toContainText('A wheel in it breaks a rule');
    await expect(page.locator('.import-preview')).toHaveCount(0);
    await expectNoAxeViolations(page);

    await choose(page, 'huge.json', ' '.repeat(131_073));
    await expect(fileStatus(page)).toContainText('Too big to be a wheel.');
    await expect(savedNames(page)).toHaveCount(0);
  });

  test('fits a preview of ten wheels with the longest names and labels', async ({ page }) => {
    await openApp(page);
    const wheels = Array.from({ length: 10 }, (_, i) => ({
      name: `${String(i)}${'W'.repeat(39)}`,
      options: [{ label: 'W'.repeat(40), weight: 10, paused: true }],
    }));
    await choose(
      page,
      'wheels.json',
      JSON.stringify({ format: 'wheelofmisfortune', version: 1, wheels }),
    );
    await expect(page.locator('.import-name')).toHaveCount(10);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    for (const name of ['Import', 'Cancel', 'Export wheels', 'Import from a file']) {
      const box = await button(page, name).boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
  });
});

test.describe('wheel links', () => {
  const offer = (page: Page) => page.locator('.link-offer');
  const heading = (page: Page) =>
    page.getByRole('heading', { name: 'Someone shared a wheel with you' });
  const labels = (page: Page) => page.locator('.option-list .option-label');
  const dinner = linkFragment([{ label: 'ramen', weight: 3 }, { label: 'falafel' }]);

  async function expectFits(page: Page, names: string[]): Promise<void> {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    for (const name of names) {
      const box = await button(page, name).boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
  }

  test('copies a link that offers the same wheel, and takes it by keyboard with Undo', async ({
    page,
    context,
    browserName,
  }) => {
    // Playwright's own Chromium refuses a copy without this; the other browsers don't know the name.
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-write']);
    await openApp(page);
    const mode = page.getByLabel(/^Misfortune mode/);
    await mode.check();
    await button(page, 'Remove Walk the dog').click();
    // Focus moves to Undo a moment later; taken before that, it would be lost again.
    await expect(button(page, 'Undo').first()).toBeFocused();
    await button(page, 'Copy link to this wheel').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.share-status')).toHaveText('Link copied.');
    const link = await clipboardText(page);
    expect(link).toMatch(/\/#wheel=[\w-]+$/);
    const sent = await labels(page).allTextContents();

    await button(page, 'Undo').first().click();
    await expect(labels(page)).toHaveCount(sent.length + 1);
    const before = await labels(page).allTextContents();
    // Only the `#` part changes, so the open tab reads it without a reload.
    await page.goto(link);
    await expect(heading(page)).toBeFocused();
    await expect(offer(page).locator('li')).toHaveCount(sent.length);
    expect(await labels(page).allTextContents()).toEqual(before);
    await expect(page).toHaveTitle('Wheel of Misfortune');
    await page.keyboard.press(' ');
    await expect(page.locator('.history-item')).toHaveCount(0);
    await expectFits(page, ['Use this wheel', 'Keep mine']);

    await expect(button(page, 'Use this wheel')).toBeEnabled();
    await page.keyboard.press('Tab');
    await expect(button(page, 'Use this wheel')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(offer(page)).toHaveCount(0);
    await expect(labels(page)).toHaveText(sent);
    // A link carries no mode, so it leaves the mode as it is.
    await expect(mode).toBeChecked();
    await expect(page).not.toHaveURL(/#/);
    await expect(page.getByRole('button', { name: 'Spin', exact: true })).toBeFocused();
    await page.locator('wom-option-list').getByRole('button', { name: 'Undo' }).click();
    await expect(labels(page)).toHaveText(before);
  });

  test('shows the link to copy by hand when the clipboard is refused', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(Clipboard.prototype, 'writeText', {
        value: () => Promise.reject(new DOMException('no', 'NotAllowedError')),
      });
    });
    await openApp(page);
    await button(page, 'Copy link to this wheel').click();
    const field = page.getByLabel('Link to this wheel', { exact: true });
    await expect(field).toBeFocused();
    await expect(field).toHaveValue(/\/#wheel=[\w-]+$/);
    await expect(field).toHaveJSProperty('readOnly', true);
    await expectFits(page, ['Copy link to this wheel']);
    await expectNoAxeViolations(page);
  });

  test('asks before it changes anything, on start, and keeps no `#` part after the answer', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`./${dinner}`);
    await expect(heading(page)).toBeFocused();
    await expect(offer(page).locator('li')).toHaveText([
      'ramen (weight 3, 75% chance)',
      'falafel (weight 1, 25% chance)',
    ]);
    await expect(labels(page)).toHaveCount(6);
    // A reload before choosing asks again.
    await page.reload();
    await expect(heading(page)).toBeFocused();
    await button(page, 'Keep mine').click();
    await expect(offer(page)).toHaveCount(0);
    await expect(labels(page)).toHaveCount(6);
    await expect(page).not.toHaveURL(/#/);
  });

  test('refuses a cut link and a hostile label whole, and clears them at once', async ({
    page,
  }) => {
    await openApp(page);
    for (const fragment of [
      dinner.slice(0, -7),
      linkFragment([{ label: 'fine' }, { label: 'pi\u200Bzza' }]),
      linkFragment([{ label: 'a' }, { label: 'b', paused: true }]),
    ]) {
      await page.goto(`./${fragment}`);
      await expect(page.locator('.link-refusal')).toContainText("That link couldn't be opened.");
      await expect(page).not.toHaveURL(/#/);
      await expect(offer(page)).toHaveCount(0);
      await expect(labels(page)).toHaveCount(6);
    }
    // Markup is only text.
    await page.goto(`./${linkFragment([{ label: '<img src=x onerror=alert(1)>' }])}`);
    await expect(offer(page).locator('li')).toContainText('<img src=x onerror=alert(1)>');
    await expect(offer(page).locator('img')).toHaveCount(0);
    await expectFits(page, ['Use this wheel', 'Keep mine']);
  });

  test('pauses its buttons when the link changes, and leaves another `#` part alone', async ({
    page,
  }) => {
    await openApp(page);
    await page.goto(`./${dinner}`);
    await expect(heading(page)).toBeFocused();
    await page.goto(`./${linkFragment([{ label: 'W'.repeat(40), weight: 10 }])}`);
    await expect(button(page, 'Keep mine')).toBeDisabled();
    await expect(button(page, 'Use this wheel')).toBeDisabled();
    await expect(heading(page)).toBeFocused();
    await expectFits(page, ['Use this wheel', 'Keep mine']);
    await expect(button(page, 'Keep mine')).toBeEnabled();
    await page.goto('./#top');
    await button(page, 'Keep mine').click();
    await expect(page).toHaveURL(/#top$/);
  });
});

test.describe('QR code', () => {
  async function storeOptions(page: Page, labels: string[]): Promise<void> {
    await page.evaluate((names) => {
      const state = { options: names.map((label) => ({ label })), history: [] };
      localStorage.setItem('wheelofmisfortune:v2', JSON.stringify(state));
    }, labels);
    await page.reload();
  }

  const WHEELS = {
    smallest: ['a'],
    // 24 names of 22 letters make an address that only version 25 holds.
    'version 25': Array.from({ length: 24 }, (_, i) => `${String(i + 10)}${'w'.repeat(20)}`),
  };

  for (const [size, names] of Object.entries(WHEELS)) {
    test(`scans as the link, which opens the same wheel: ${size}`, async ({ page }) => {
      // Reading its many squares takes WebKit on GitHub's machines over 16 of the usual 30 seconds.
      if (size === 'version 25') test.setTimeout(60_000);
      await openApp(page);
      await storeOptions(page, names);
      const link = await showCode(page);
      if (size === 'version 25') {
        await expect(page.locator('.qr-code')).toHaveAttribute('viewBox', '0 0 125 125');
      }
      expect(await scanCode(page)).toBe(link);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);

      await clearAll(page);
      await expect(page.locator('.qr-code')).toHaveCount(0);
      // Only the `#` part changes, so the open tab reads it without a reload.
      await page.goto(link);
      await button(page, 'Use this wheel').click();
      await expect(page.locator('.option-label')).toHaveText(names);
    });
  }

  test('opens and closes by keyboard, passes axe, and is not in the presenter view', async ({
    page,
  }) => {
    await openApp(page);
    const toggle = page.locator('.share-code-toggle');
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(
      page.getByRole('img', { name: 'QR code for the link to this wheel' }),
    ).toBeVisible();
    await expectNoAxeViolations(page);

    await button(page, 'Presenter view').click();
    await expect(page.locator('.qr-code')).toBeHidden();
    await button(page, 'Leave presenter view').click();
    // Focus goes back to it a moment later; taken before that, it would be lost again.
    await expect(button(page, 'Presenter view')).toBeFocused();

    await toggle.focus();
    await page.keyboard.press(' ');
    await expect(page.locator('.qr-code')).toHaveCount(0);
    await expect(toggle).toBeFocused();
    await expect(page.locator('.history-item')).toHaveCount(0);
  });
});
