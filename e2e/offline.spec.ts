import AxeBuilder from '@axe-core/playwright';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, linkFragment, openApp, scanCode, showCode, test } from './fixtures';

test.describe('offline', () => {
  test('works offline once loaded', async ({ page, context, isMobile }) => {
    test.skip(isMobile, 'One screen size is enough for the service worker check.');
    await openApp(page);
    // ngsw registers once the app is stable, installs after prefetching every file, then activates.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

    await context.setOffline(true);
    await page.reload();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Wheel of Misfortune' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Spin' }).click();
    await expect(page.locator('.result')).toContainText('Fate has chosen:');
    const link = await showCode(page);
    expect(await scanCode(page)).toBe(link);
    await context.setOffline(false);
  });
});

/** Makes the served copy a new version: another title, and the hash the service worker checks it by. */
async function release(site: string, title: string): Promise<void> {
  const index = join(site, 'index.html');
  const html = (await readFile(index, 'utf8')).replace(
    /<title>.*<\/title>/,
    `<title>${title}</title>`,
  );
  await writeFile(index, html);
  const manifest = join(site, 'ngsw.json');
  const ngsw = JSON.parse(await readFile(manifest, 'utf8')) as {
    hashTable: Record<string, string>;
  };
  ngsw.hashTable['/wheelofmisfortune/index.html'] = createHash('sha1').update(html).digest('hex');
  await writeFile(manifest, JSON.stringify(ngsw));
}

/** A server of its own, over a copy of the build that the test can change. */
async function serve(root: string, site: string): Promise<{ address: string; stop: () => void }> {
  await cp(join(root, 'dist'), site, { recursive: true });
  const server = spawn(process.execPath, [join(root, 'scripts/serve-dist.mjs'), '0', site]);
  const address = await new Promise<string>((resolve, reject) => {
    server.once('error', reject);
    server.stdout.once('data', (line: Buffer) => {
      resolve(/http:\S+/.exec(line.toString())?.[0] ?? '');
    });
  });
  return { address, stop: () => server.kill() };
}

test.describe('a new version', () => {
  test('is offered, and the next load has it after Later', async ({ page, isMobile }, testInfo) => {
    test.skip(isMobile, 'One screen size is enough for the service worker check.');
    const site = testInfo.outputPath('site');
    const { address, stop } = await serve(join(testInfo.config.rootDir, '..'), site);
    try {
      await page.goto(address);
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
      });
      await page.reload();
      await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
      const prompt = page.getByRole('region', { name: 'A new version is ready' });
      /** What the app's own check would ask; the worker's own comes only seconds after a load. */
      const check = () =>
        page.evaluate(() => {
          navigator.serviceWorker.controller?.postMessage({
            action: 'CHECK_FOR_UPDATES',
            nonce: 1,
          });
        });

      await release(site, 'Second build');
      await check();
      await expect(prompt).toBeVisible();
      await expect(page).toHaveTitle('Wheel of Misfortune');
      await expect(prompt.getByRole('button', { name: 'Reload now' })).toBeEnabled();
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme });
        const { violations } = await new AxeBuilder({ page }).include('.update-card').analyze();
        expect(violations.map((violation) => violation.id)).toEqual([]);
      }
      // On a phone it would lie over the buttons that answer a link's question, so it waits.
      await page.setViewportSize({ width: 360, height: 640 });
      await page.goto(`${address}${linkFragment([{ label: 'ramen' }, { label: 'sushi' }])}`);
      const keep = page.getByRole('button', { name: 'Keep mine' });
      await expect(prompt).toBeHidden();
      await keep.click();
      await expect(prompt).toBeVisible();
      await prompt.getByRole('button', { name: 'Later' }).click();
      await expect(prompt).toBeHidden();
      await page.reload();
      await expect(page).toHaveTitle('Second build');

      await release(site, 'Third build');
      await check();
      await prompt.getByRole('button', { name: 'Reload now' }).click();
      await expect(page).toHaveTitle('Third build');
    } finally {
      stop();
    }
  });
});
