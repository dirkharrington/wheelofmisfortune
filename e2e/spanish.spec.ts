import type { Page } from '@playwright/test';
import { textRows } from '../scripts/messages-table.mjs';
import { ES } from '../src/app/i18n/es';
import {
  LONG_RESULTS,
  clearAll,
  copyText,
  expect,
  expectNoViolations,
  expectTargets,
  linkFragment,
  openApp,
  result,
  savedNames,
  saveWheel,
  sidewaysOverflow,
  storeResults,
  test,
} from './fixtures';

test.use({ locale: 'es-MX' });

const DOG = 'Pasear al perro';

/** The words in some texts, without the app's name, which is English in every language. */
const wordsIn = (texts: string[]) =>
  new Set(
    texts
      .join('\n')
      .replaceAll(ES.name, '')
      .toLowerCase()
      .match(/\p{L}{2,}/gu) ?? [],
  );
const spanish = wordsIn(textRows().map(({ es }) => es));
const english = [...wordsIn(textRows().map(({ en }) => en))].filter((word) => !spanish.has(word));

/** Every word of the English catalogue on the page, seen or only heard, that the Spanish one doesn't have. */
async function englishWords(page: Page): Promise<string[]> {
  const texts = await page.evaluate(() => {
    const found: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      if (!walker.currentNode.parentElement?.closest('script, noscript'))
        found.push(walker.currentNode.nodeValue ?? '');
    }
    for (const name of ['aria-label', 'title', 'placeholder']) {
      for (const element of document.querySelectorAll(`[${name}]`))
        found.push(element.getAttribute(name) ?? '');
    }
    return found;
  });
  const words = wordsIn(texts);
  return english.filter((word) => words.has(word));
}

async function expectSpanish(page: Page): Promise<void> {
  expect(await englishWords(page)).toEqual([]);
  expect(await sidewaysOverflow(page)).toBeLessThanOrEqual(0);
  await expectTargets(page);
  await expectNoViolations(page);
}

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** The page states of a11y.spec.ts, in one theme: colours don't depend on the language. */
test.describe('in Spanish', () => {
  test('the default page, with the menus in two rows on a phone', async ({ page, isMobile }) => {
    await openApp(page);
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.locator('.option-label')).toHaveText(ES.samples);
    await expectSpanish(page);

    const controls = page.locator('.topbar-actions').locator('select, button');
    const boxes = await controls.evaluateAll((elements) =>
      elements.map((element) => {
        const { bottom, width } = element.getBoundingClientRect();
        return { bottom: Math.round(bottom), width: Math.round(width) };
      }),
    );
    const rows = boxes.map(({ bottom }) => bottom);
    expect(rows).toHaveLength(4);
    if (isMobile) {
      expect(rows[0]).toBe(rows[1]);
      expect(rows[2]).toBe(rows[3]);
      expect(rows[2]).toBeGreaterThan(rows[0] ?? Infinity);
      expect(new Set(boxes.slice(0, 3).map(({ width }) => width)).size).toBe(1);
    } else expect(new Set(rows).size).toBe(1);
  });

  test('the language menu by keyboard keeps focus, the result and Undo, and lasts', async ({
    page,
  }) => {
    await openApp(page);
    await button(page, ES.stage.spin).click();
    const chosen = await page.locator('.result-label').innerText();
    await button(page, ES.options.removeNamed(DOG)).click();
    const list = page.locator('.option-label');
    const labels = ES.samples.filter((label) => label !== DOG);
    await expect(list).toHaveText(labels);

    const menu = page.locator('.language-picker select');
    await menu.focus();
    await page.keyboard.type('Eng');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(menu).toBeFocused();
    await expect(page.locator('.options-status')).toHaveText(
      `Removed "${DOG}". You can undo this.`,
    );
    await expect(result(page)).toHaveText(`Fate has chosen: ${chosen}`);
    await expect(list).toHaveText(labels);
    // So the check that finds none in Spanish does see them.
    expect((await englishWords(page)).length).toBeGreaterThan(100);
    await button(page, 'Undo').click();
    await expect(list).toHaveText(ES.samples);

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await menu.focus();
    await page.keyboard.type('Esp');
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(menu).toBeFocused();
    expect(await englishWords(page)).toEqual([]);
  });

  test('the shortcuts help', async ({ page }) => {
    await openApp(page);
    await button(page, ES.topbar.help).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectSpanish(page);
  });

  test('a saved wheel open for renaming, then refused', async ({ page }) => {
    await openApp(page);
    await saveWheel(page, 'Tareas', ES);
    await saveWheel(page, 'Cena', ES);
    await button(page, ES.wheels.editNamed('Cena')).click();
    const name = page.getByLabel(ES.wheels.renameNamed('Cena'));
    await expect(name).toBeFocused();
    await expectSpanish(page);
    await name.fill('tareas');
    await name.press('Enter');
    await expect(name).toHaveAttribute('aria-invalid', 'true');
    await expectSpanish(page);
  });

  for (const [method, message] of [
    ['getItem', ES.saveWarning.unreadable],
    ['setItem', ES.saveWarning.failed],
  ] as const) {
    test(`storage that throws on ${method}`, async ({ page }) => {
      await page.addInitScript((name) => {
        Object.defineProperty(Storage.prototype, name, {
          value() {
            throw new DOMException('blocked', 'SecurityError');
          },
        });
      }, method);
      await openApp(page);
      await button(page, ES.options.removeNamed(DOG)).click();
      await expect(page.locator('.save-warning')).toHaveText(message);
      await expectSpanish(page);
    });
  }

  test('a file to import, previewed and then refused', async ({ page }) => {
    await openApp(page);
    const choose = (text: string) =>
      page.locator('input[type="file"]').setInputFiles({
        name: 'wheels.json',
        mimeType: 'application/json',
        buffer: Buffer.from(text),
      });
    await choose(
      '{"format":"wheelofmisfortune","version":1,"wheels":[{"name":"Cena","options":' +
        '[{"label":"pizza","weight":3},{"label":"sushi","paused":true}]}]}',
    );
    await expect(page.getByRole('heading', { name: ES.files.question })).toBeFocused();
    await expectSpanish(page);
    await choose('{}');
    await expect(page.locator('.file-status')).toHaveText(
      ES.files.refused(ES.portableErrors['not-a-wheel']),
    );
    await expectSpanish(page);
  });

  test('a wheel from a link on offer, then a link refused', async ({ page }) => {
    await openApp(page);
    await page.goto(`./${linkFragment([{ label: 'ramen', weight: 3 }, { label: 'sushi' }])}`);
    await expect(page.getByRole('heading', { name: ES.offer.title })).toBeFocused();
    await expectSpanish(page);
    await page.goto('./#wheel=cut');
    await expect(page.locator('.link-refusal')).toHaveText(
      ES.offer.refused(ES.portableErrors.damaged),
    );
    await expectSpanish(page);
  });

  test('a starter wheel loaded with Undo showing', async ({ page }) => {
    await openApp(page);
    await button(page, ES.options.starterNamed('Cena')).click();
    await expect(page.locator('.options-status')).toHaveText(ES.options.starterLoaded('Cena'));
    await expectSpanish(page);
  });

  test('a pasted list, then a paste that is too long', async ({ page }) => {
    await openApp(page);
    const bar = page.getByLabel(ES.bar.label);
    const paste = async (text: string) => {
      await copyText(page, text);
      await bar.press('ControlOrMeta+v');
    };
    await paste('ramen\nfalafel');
    await expect(bar).toHaveValue('ramen, falafel');
    await expectSpanish(page);
    await paste('x'.repeat(2401));
    await expect(page.getByText('No se peg\u00f3 nada.')).toBeVisible();
    await expectSpanish(page);
  });

  test('a turning wheel with Skip showing', async ({ page }) => {
    await openApp(page, { reducedMotion: false });
    await page.getByLabel(ES.stage.spinLength).selectOption('long');
    await page.locator('.spin-button').click();
    await expect(button(page, ES.stage.skip)).toBeVisible();
    await expectSpanish(page);
  });

  test('the presenter view, with the wheel and the result on one screen', async ({
    page,
    isMobile,
  }) => {
    await openApp(page);
    await button(page, ES.stage.present).click();
    await button(page, ES.stage.spin).click();
    await expect(result(page)).toContainText(ES.stage.chosen);
    if (!isMobile) {
      await expect(page.locator('wom-wheel')).toBeInViewport({ ratio: 1 });
      await expect(result(page)).toBeInViewport({ ratio: 1 });
    }
    await expectSpanish(page);
  });

  test('after a spin, with an error showing', async ({ page }) => {
    await openApp(page);
    await button(page, ES.stage.spin).click();
    await expect(result(page)).toContainText(ES.stage.chosen);
    await page.getByLabel(ES.bar.label).fill('lavar los platos, ' + 'x'.repeat(50));
    await expectSpanish(page);
  });

  test('saved wheels with Undo showing, then with an error', async ({ page }) => {
    await openApp(page);
    await saveWheel(page, 'Tareas', ES);
    await saveWheel(page, 'Cena', ES);
    await expect(savedNames(page)).toHaveCount(2);
    await button(page, ES.wheels.deleteNamed('Cena')).click();
    await expect(button(page, ES.undo)).toBeFocused();
    await expectSpanish(page);
    await page.getByLabel(ES.wheels.name).fill('x'.repeat(41));
    await expect(page.locator('#wom-wheel-name-status')).toHaveClass(/is-error/);
    await expectSpanish(page);
  });

  test('an option being edited, then refused', async ({ page }) => {
    await openApp(page);
    await button(page, ES.options.editNamed(DOG)).click();
    await expect(page.getByRole('textbox', { name: ES.options.editNamed(DOG) })).toBeFocused();
    await expectSpanish(page);
    await page.keyboard.type('a, b');
    await expect(page.locator('#wom-edit-status')).toHaveClass(/is-error/);
    await expectSpanish(page);
  });

  test('a paused option, open and at rest, beside a weighted one', async ({ page }) => {
    await openApp(page);
    const bar = page.getByLabel(ES.bar.label);
    await bar.fill('pizza x10');
    await bar.press('Enter');
    const edit = button(page, ES.options.editNamed(DOG));
    await edit.click();
    await button(page, ES.options.pauseNamed(DOG)).click();
    await expect(button(page, ES.options.resumeNamed(DOG))).toBeFocused();
    await expectSpanish(page);
    await button(page, ES.cancel).click();
    await expect(edit).toHaveAccessibleDescription(ES.options.paused);
    await expectSpanish(page);
  });

  test('after sorting, with a row open for moving', async ({ page }) => {
    await openApp(page);
    await button(page, ES.options.sort).click();
    await button(page, ES.options.editNamed(DOG)).click();
    await expect(button(page, ES.options.moveUpNamed(DOG))).toBeVisible();
    await expectSpanish(page);
  });

  test('100 results with counts, in part and in full', async ({ page }) => {
    await openApp(page);
    await storeResults(page, LONG_RESULTS);
    await page.reload();
    await expect(page.locator('.history-item')).toHaveCount(10);
    await expectSpanish(page);
    await button(page, ES.results.showAll).click();
    await expect(page.locator('.history-item')).toHaveCount(100);
    await expectSpanish(page);
  });

  test('an empty wheel, and cleared results, with Undo showing', async ({ page }) => {
    await openApp(page);
    await button(page, ES.stage.spin).click();
    await button(page, ES.results.clear).click();
    await clearAll(page, ES);
    await expect(button(page, ES.undo)).toHaveCount(2);
    await expectSpanish(page);
  });
});
