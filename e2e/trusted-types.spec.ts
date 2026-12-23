import { expect, openApp, test } from './fixtures';

test('the browser refuses text as HTML, and any policy that is not listed', async ({ context }) => {
  // A page of its own: the guard in fixtures.ts would report the refusals that this test causes on purpose.
  const page = await context.newPage();
  await openApp(page);
  test.skip(!(await page.evaluate(() => 'trustedTypes' in window)), 'No Trusted Types here.');
  const refused = await page.evaluate(() => {
    const attempt = (action: () => void) => {
      try {
        action();
        return 'allowed';
      } catch (error) {
        return (error as Error).name;
      }
    };
    interface Factory {
      createPolicy(name: string, rules: object): unknown;
    }
    const factory = (window as unknown as { trustedTypes: Factory }).trustedTypes;
    return [
      attempt(() => {
        document.createElement('div').insertAdjacentHTML('beforeend', '<b>text</b>');
      }),
      attempt(() => factory.createPolicy('other', {})),
      attempt(() => factory.createPolicy('wom-service-worker', {})),
    ];
  });
  expect(refused).toEqual(['TypeError', 'TypeError', 'TypeError']);
});
