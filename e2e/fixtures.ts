import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page } from '@playwright/test';
import decodeQR from 'qr/decode.js';
import { EN, type Messages } from '../src/app/i18n/en';

/** How many screenshots scanCode took of each page. */
const screenshots = new WeakMap<Page, number>();

/** What WebKit says when the policy refuses the empty style that Playwright adds there for each screenshot. */
const SCREENSHOT_STYLE =
  "Refused to apply a stylesheet because its hash, its nonce, or 'unsafe-inline' does not appear in the style-src directive of the Content Security Policy.";

/**
 * Every test fails on a CSP or Trusted Types violation, a failed service worker registration or an uncaught page error
 * (ADR 0002). Each test starts on a fresh page with empty storage (Playwright gives every test its own browser context).
 * In WebKit, each screenshot by scanCode leaves exactly one refused style. One more is the app's own, and one fewer means
 * that this rule is out of date: both fail.
 */
export const test = base.extend<{ guard: undefined }>({
  guard: [
    async ({ page, browserName }, use) => {
      const problems: string[] = [];
      page.on('console', (message) => {
        if (/Content Security Policy|Refused to|requires 'Trusted|NG05604/i.test(message.text()))
          problems.push(message.text());
      });
      page.on('pageerror', (error) => problems.push(error.message));
      await use(undefined);
      const scans = browserName === 'webkit' ? (screenshots.get(page) ?? 0) : 0;
      expect(problems).toEqual(Array.from({ length: scans }, () => SCREENSHOT_STYLE));
    },
    { auto: true },
  ],
});

export { expect };

/** Opens the app with reduced motion, so spins finish at once. */
export async function openApp(
  page: Page,
  options: { reducedMotion?: boolean } = {},
): Promise<void> {
  await page.emulateMedia({
    reducedMotion: options.reducedMotion === false ? 'no-preference' : 'reduce',
  });
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1, name: 'Wheel of Misfortune' })).toBeVisible();
}

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Runs axe: the WCAG rules, or every rule it has. `within` checks one part of the page only. */
export async function expectNoViolations(
  page: Page,
  { everyRule = false, within }: { everyRule?: boolean; within?: string } = {},
): Promise<void> {
  // axe measures SVG <text> against the page background, not the slice it sits on, so the slice labels fail in the
  // light theme only. They are aria-hidden (each slice's <title> names it), and tests/policy.test.mjs checks their real
  // contrast against every slice colour.
  // Legacy mode runs axe in the page alone, and `resultTypes` skips the details of what passed. The findings are the
  // same in less than half the time, but a frame from another site would go unchecked, so there must be no frames.
  expect(page.frames()).toHaveLength(1);
  const axe = new AxeBuilder({ page })
    .options({ resultTypes: ['violations'] })
    .exclude('.slice-label')
    .setLegacyMode();
  if (!everyRule) axe.withTags(TAGS);
  if (within !== undefined) axe.include(within);
  const { violations } = await axe.analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

export async function sidewaysOverflow(page: Page): Promise<number> {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
}

export async function expectTargets(page: Page): Promise<void> {
  const targets = page.locator(
    'button:visible, select:visible, input[type="text"]:visible, label.toggle:visible, label.effect-toggle:visible',
  );
  // All in one call: one for each target takes seconds in WebKit.
  const boxes = await targets.evaluateAll((elements) =>
    elements.map((element) => {
      const { width, height } = element.getBoundingClientRect();
      return { target: element.outerHTML.slice(0, 120), width, height };
    }),
  );
  expect(boxes.length).toBeGreaterThan(0);
  expect(boxes.filter(({ width, height }) => width < 43.5 || height < 43.5)).toEqual([]);
}

export function optionItems(page: Page) {
  return page.locator('.option-list .option:not(.option-empty)');
}

export function result(page: Page) {
  return page.locator('.result');
}

export const WHEELS_KEY = 'wheelofmisfortune:wheels:v2';

/** Writes the saved wheels straight to storage, as another tab would. */
export async function storeWheels(page: Page, wheels: [string, string[]][]): Promise<void> {
  const value = JSON.stringify({
    wheels: wheels.map(([name, labels]) => ({
      name,
      options: labels.map((label) => ({ label })),
    })),
  });
  await page.evaluate(
    ([key, text]) => {
      localStorage.setItem(key, text);
    },
    [WHEELS_KEY, value] as const,
  );
}

export async function saveWheel(page: Page, name: string, t: Messages = EN): Promise<void> {
  const field = page.getByLabel(t.wheels.name);
  await field.fill(name);
  await field.press('Enter');
}

export function savedNames(page: Page) {
  return page.locator('.saved-name');
}

/** Clears the options and waits for focus to reach Undo, so what is typed next doesn't race it. */
export async function clearAll(page: Page, t: Messages = EN): Promise<void> {
  await page.getByRole('button', { name: t.options.clear }).click();
  await expect(page.locator('wom-option-list').getByRole('button', { name: t.undo })).toBeFocused();
}

/** A link's `#` part as someone else could write it: nothing is checked. */
export function linkFragment(options: object[], extra: object = {}): string {
  const file = { format: 'wheelofmisfortune', version: 1, wheels: [{ options }], ...extra };
  return `#wheel=${Buffer.from(JSON.stringify(file)).toString('base64url')}`;
}

/** Puts text on the real clipboard the way a person would, which needs no permission in any browser. */
export async function copyText(page: Page, text: string): Promise<void> {
  await page.evaluate((value) => {
    const source = document.createElement('textarea');
    source.id = 'copy-source';
    source.value = value;
    document.body.append(source);
    source.select();
  }, text);
  await page.keyboard.press('ControlOrMeta+c');
  await page.evaluate(() => document.getElementById('copy-source')?.remove());
}

/** What is on the real clipboard, pasted the way a person would. Takes the focus. */
export async function clipboardText(page: Page): Promise<string> {
  await page.evaluate(() => {
    const target = document.createElement('textarea');
    target.id = 'paste-target';
    document.body.append(target);
    target.focus();
  });
  const target = page.locator('#paste-target');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(target).not.toHaveValue('');
  const text = await target.inputValue();
  await target.evaluate((element) => {
    element.remove();
  });
  return text;
}

/** Stores 100 results, newest first, as this version does: all of them, and the newest 10 with the wheel. */
export async function storeResults(page: Page, labels: string[]): Promise<void> {
  await page.evaluate((names) => {
    const results = Array.from({ length: 100 }, (_, i) => ({
      label: names[i % names.length],
      atMs: 1_700_000_000_000 - i * 60_000,
    }));
    const state = { options: [{ label: 'a' }, { label: 'b' }], history: results.slice(0, 10) };
    localStorage.setItem('wheelofmisfortune:v2', JSON.stringify(state));
    localStorage.setItem('wheelofmisfortune:results:v1', JSON.stringify({ results }));
  }, labels);
}

/** The longest names there can be, of unbroken wide letters, and more of them than show at first. */
export const LONG_RESULTS = Array.from(
  { length: 12 },
  (_, i) => `${String(i + 10)}${'W'.repeat(38)}`,
);

/**
 * What a scanner reads in the code on screen: a screenshot of it, decoded here by another author's decoder. The page
 * reads the pixels itself, so no second tab is needed.
 */
export async function scanCode(page: Page): Promise<string> {
  screenshots.set(page, (screenshots.get(page) ?? 0) + 1);
  const picture = await page.locator('.qr-code').screenshot();
  const { width, height, data } = await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    context?.drawImage(image, 0, 0);
    const pixels = context?.getImageData(0, 0, image.width, image.height).data;
    // Playwright packs a typed array as one text, and a plain one number by number: over 2 million here on a phone.
    const data = new Uint8Array(pixels?.buffer ?? new ArrayBuffer(0));
    return { width: image.width, height: image.height, data };
  }, picture.toString('base64'));
  return decodeQR({ width, height, data });
}

/** Opens the code and returns the address Copy link would give, which the code must hold. */
export async function showCode(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Show QR code' }).click();
  await expect(page.locator('.qr-code')).toBeVisible();
  return page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem('wheelofmisfortune:v2') ?? 'null') as {
      options: { label: string; weight?: number; paused?: true }[];
    } | null;
    const options =
      stored?.options ??
      [
        'Do the dishes',
        'Take out the trash',
        'Fold the laundry',
        'Walk the dog',
        'Clean the bathroom',
        'Buy the snacks',
      ].map((label) => ({ label }));
    const wheel = { options: options.filter((option) => !('paused' in option)) };
    const file = { format: 'wheelofmisfortune', version: 1, wheels: [wheel] };
    const bytes = new TextEncoder().encode(JSON.stringify(file));
    const base64 = btoa(String.fromCharCode(...bytes));
    const url = base64.replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
    return `${location.origin}${location.pathname}#wheel=${url}`;
  });
}
