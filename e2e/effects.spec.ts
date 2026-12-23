import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, openApp, result, test } from './fixtures';

interface Heard {
  contexts: AudioContext[];
  starts: number[];
  /** The loudest sample sent to the speakers since it was last set to 0. */
  peak: number;
}

type Listening = Window & { heard: Heard };

/** Puts an analyser beside the speakers, so that the test hears what the app really sends them. */
async function listen(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const heard: Heard = { contexts: [], starts: [], peak: 0 };
    (window as unknown as Listening).heard = heard;
    const taps = new WeakMap<BaseAudioContext, AnalyserNode>();
    // Kept to be called on the node it was taken from, with `call`.
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const connect = AudioNode.prototype.connect as (this: AudioNode, to: AudioNode) => AudioNode;
    window.AudioContext = class extends window.AudioContext {
      constructor() {
        super();
        heard.contexts.push(this);
        const tap = this.createAnalyser();
        tap.fftSize = 2048;
        taps.set(this, tap);
        const samples = new Float32Array(tap.fftSize);
        setInterval(() => {
          tap.getFloatTimeDomainData(samples);
          for (const sample of samples) heard.peak = Math.max(heard.peak, Math.abs(sample));
        }, 10);
      }
    };
    AudioNode.prototype.connect = function (this: AudioNode, to: AudioNode) {
      const tap = taps.get(this.context);
      if (to === this.context.destination && tap) connect.call(this, tap);
      return connect.call(this, to);
    } as typeof AudioNode.prototype.connect;
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (this: OscillatorNode, when?: number) {
      heard.starts.push(this.frequency.value);
      start.call(this, when);
    };
  });
}

const heard = (page: Page) =>
  page.evaluate(() => {
    const { contexts, starts, peak } = (window as unknown as Listening).heard;
    return {
      contexts: contexts.length,
      state: contexts[0]?.state,
      ticks: starts.filter((hz) => hz === 1200).length,
      notes: starts.filter((hz) => hz !== 1200).length,
      peak,
    };
  });

const forget = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as Listening).heard.peak = 0;
  });

async function expectNoViolations(page: Page): Promise<void> {
  // Slice labels are checked by tests/policy.test.mjs (see a11y.spec.ts).
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .exclude('.slice-label')
    .analyze();
  expect(violations.map((violation) => violation.id)).toEqual([]);
}

test.describe('sound', () => {
  test('ticks through a spin and chimes, within the volume, from one context', async ({ page }) => {
    await listen(page);
    await openApp(page, { reducedMotion: false });
    await page.getByLabel('Spin length').selectOption('short');
    const spin = page.locator('.spin-button');
    await spin.click();
    await expect(result(page)).toContainText('Fate has chosen:', { timeout: 10_000 });
    expect((await heard(page)).contexts).toBe(0);

    await page.getByRole('checkbox', { name: 'Sound' }).check();
    await page.getByLabel('Volume').selectOption('100');
    await spin.click();
    await expect.poll(async () => (await heard(page)).peak).toBeGreaterThan(0.05);
    expect((await heard(page)).state).toBe('running');
    // The first spin may lose its earliest ticks while the browser wakes its sound up, so the second is counted.
    await expect(spin).toHaveText('Spin', { timeout: 10_000 });
    await expect.poll(async () => (await heard(page)).notes).toBe(3);
    await page.evaluate(() => {
      (window as unknown as Listening).heard.starts = [];
    });
    await spin.click();
    await expect(spin).toHaveText('Spin', { timeout: 10_000 });
    // Six slices and five turns: at least thirty borders, and the three notes of the result.
    await expect.poll(async () => (await heard(page)).notes).toBe(3);
    const all = await heard(page);
    expect(all.ticks).toBeGreaterThanOrEqual(30);
    expect(all.contexts).toBe(1);
    // Never louder than the loudest note, so nothing adds up and clips.
    expect(all.peak).toBeLessThanOrEqual(0.501);
  });

  test('stops the ticks at a skip, and at turning sound off', async ({ page }) => {
    await listen(page);
    await openApp(page, { reducedMotion: false });
    await page.getByLabel('Spin length').selectOption('long');
    const sound = page.getByRole('checkbox', { name: 'Sound' });
    await sound.check();
    const spin = page.locator('.spin-button');
    await spin.click();
    await expect.poll(async () => (await heard(page)).peak).toBeGreaterThan(0.05);
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect.poll(async () => (await heard(page)).notes).toBe(3);
    await page.waitForTimeout(600);
    await forget(page);
    await page.waitForTimeout(600);
    expect((await heard(page)).peak).toBe(0);

    await spin.click();
    await expect.poll(async () => (await heard(page)).peak).toBeGreaterThan(0.05);
    await sound.uncheck();
    await page.waitForTimeout(100);
    await forget(page);
    await page.waitForTimeout(600);
    expect((await heard(page)).peak).toBe(0);
  });

  test('plays only the result with reduced motion', async ({ page }) => {
    await listen(page);
    await openApp(page);
    await page.getByRole('checkbox', { name: 'Sound' }).check();
    await page.locator('.spin-button').click();
    await expect.poll(async () => (await heard(page)).notes).toBe(3);
    expect((await heard(page)).ticks).toBe(0);
    await expect.poll(async () => (await heard(page)).peak).toBeGreaterThan(0.05);
  });

  test('spins as usual when audio throws', async ({ page }) => {
    await page.addInitScript(() => {
      window.AudioContext = function AudioContext() {
        throw new Error('no audio');
      } as unknown as typeof AudioContext;
    });
    await openApp(page);
    await page.getByRole('checkbox', { name: 'Sound' }).check();
    await page.locator('.spin-button').click();
    await expect(result(page)).toContainText('Fate has chosen:');
  });
});

test.describe('confetti', () => {
  const pieces = (page: Page) => page.locator('.confetti-piece');
  const size = (page: Page) =>
    page.evaluate(() => [
      document.documentElement.scrollWidth,
      document.documentElement.scrollHeight,
    ]);

  for (const theme of ['light', 'dark'] as const) {
    test(`falls for a winner without moving the page, then goes, ${theme} theme`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      await openApp(page, { reducedMotion: false });
      await page.getByLabel('Spin length').selectOption('long');
      await page.getByRole('checkbox', { name: 'Confetti' }).check();
      await page.locator('.spin-button').click();
      await page.getByRole('button', { name: 'Skip' }).click();
      await expect(pieces(page)).toHaveCount(60);
      await expect(page.locator('wom-confetti')).toHaveAttribute('aria-hidden', 'true');
      // Over the stage, but never in the way of the pointer.
      await expect(page.locator('.confetti')).toHaveCSS('pointer-events', 'none');
      const falling = await size(page);
      // The pieces take the slices' colours, and they really move.
      const first = pieces(page).first();
      await expect(first).toHaveCSS('position', 'absolute');
      await expect(first).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      expect(await first.evaluate((element) => element.getAnimations().length)).toBe(1);
      // Last, as it can take longer than the pieces do to fall.
      await expectNoViolations(page);
      await expect(pieces(page)).toHaveCount(0, { timeout: 6000 });
      // The page is no bigger with pieces on it than without.
      expect(await size(page)).toEqual(falling);
    });
  }

  test('falls in the presenter view too, and a new spin clears it', async ({ page }) => {
    await openApp(page, { reducedMotion: false });
    await page.getByLabel('Spin length').selectOption('long');
    await page.getByRole('checkbox', { name: 'Confetti' }).check();
    await page.getByRole('button', { name: 'Presenter view' }).click();
    const spin = page.locator('.spin-button');
    await spin.click();
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect(pieces(page)).toHaveCount(60);
    await spin.click();
    await expect(pieces(page)).toHaveCount(0);
  });

  test('never shows with reduced motion, though it is stored as on', async ({ page }) => {
    await openApp(page, { reducedMotion: false });
    await page.getByRole('checkbox', { name: 'Confetti' }).check();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload();
    await expect(page.getByRole('checkbox', { name: 'Confetti' })).toBeChecked();
    await page.locator('.spin-button').click();
    await expect(result(page)).toContainText('Fate has chosen:');
    await expect(pieces(page)).toHaveCount(0);
  });
});
