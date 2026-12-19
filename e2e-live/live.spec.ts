import { expect, test } from '@playwright/test';

// Run against the public link after each publish. REPRISE_EXPECT_COMMIT is
// the commit that was just tested and published; the first test waits until
// the link serves that build, and the others then use it in a real browser.
const expected = process.env.REPRISE_EXPECT_COMMIT ?? '';

test.describe.configure({ mode: 'serial' });

test('the public link serves the build that was just tested', async ({ request, baseURL }) => {
  // A host can take a little while to swap the files over, so this asks again until they are the new ones.
  await expect
    .poll(
      async () => {
        const res = await request.get(new URL(`build.json?now=${Date.now()}`, baseURL).toString());
        if (!res.ok()) return `status ${res.status()}`;
        return ((await res.json()) as { commit: string }).commit;
      },
      { timeout: 180_000, intervals: [2_000, 5_000, 10_000] },
    )
    .toBe(expected);
});

test('the published app opens in a real browser with no errors, and its first drill runs', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('./');
  await expect(page.locator('h1')).toHaveText('Reprise');
  await page.getByTestId('start-session').click();
  await expect(page.getByTestId('drill')).toBeVisible();
  await expect(page.locator('.notation svg')).toBeVisible();
  // The page of limits names the build, so anyone can see which version the link is showing.
  await page.goto('./#/about');
  await expect(page.getByTestId('version')).toContainText(
    expected ? `from commit ${expected.slice(0, 7)}` : 'version',
  );
  expect(errors).toEqual([]);
});

test('the published app can be installed and opens again with no connection', async ({
  page,
  context,
  request,
  baseURL,
}) => {
  await page.goto('./');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const manifest = await (await request.get(new URL(href!, baseURL).toString())).json();
  expect(manifest.display).toBe('standalone');
  expect(manifest.start_url).toBe('./');
  // Once the worker has stored the files, the app must open with the network off.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), {
          once: true,
        });
        setTimeout(resolve, 3000);
      });
    }
  });
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Reprise');
  await expect(page.getByTestId('start-session')).toBeVisible();
  await context.setOffline(false);
});
