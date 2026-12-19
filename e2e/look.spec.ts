// The look of the app: a learner can choose it, it stays chosen, and it is
// part of the practice record.

import { expect, test, type Page } from '@playwright/test';
import { emptyBrowserStorage, folderRecord, installFolder } from './folder';
import { openFresh, storedDocs } from './helpers';

/** The colours the page is really drawn in, read from the browser. */
function drawn(
  page: Page,
): Promise<{ look: string; page: string; text: string; bar: string; scheme: string }> {
  return page.evaluate(() => ({
    look: document.documentElement.dataset.theme ?? '',
    page: getComputedStyle(document.body).backgroundColor,
    text: getComputedStyle(document.body).color,
    bar: document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content ?? '',
    scheme: getComputedStyle(document.documentElement).colorScheme,
  }));
}

const CHARCOAL = { look: 'charcoal', page: 'rgb(28, 28, 28)', text: 'rgb(218, 218, 218)' };
const PAPER = { look: 'paper', page: 'rgb(246, 241, 231)', text: 'rgb(31, 42, 68)' };
const EMBER = { look: 'ember', page: 'rgb(29, 26, 23)', text: 'rgb(239, 231, 220)' };

test('a new learner gets the charcoal look, and can choose another that stays chosen', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openFresh(page);
  expect(await drawn(page)).toMatchObject({ ...CHARCOAL, bar: '#1c1c1c', scheme: 'dark' });

  await page.goto('./#/settings');
  const choices = page.getByTestId('look-card').getByRole('radio');
  await expect(choices).toHaveCount(5);
  await expect(page.getByTestId('look-charcoal')).toHaveAttribute('aria-checked', 'true');
  // Every sample is drawn in its own look, so what is tapped is what is shown.
  const samples = await choices.evaluateAll((list) =>
    list.map((el) => [el.getAttribute('data-theme'), getComputedStyle(el).backgroundColor]),
  );
  expect(new Set(samples.map(([, colour]) => colour)).size).toBe(5);
  expect(Object.fromEntries(samples)).toMatchObject({
    charcoal: CHARCOAL.page,
    paper: PAPER.page,
    ember: EMBER.page,
  });

  await page.getByTestId('look-paper').click();
  await expect(page.getByTestId('look-paper')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('look-charcoal')).toHaveAttribute('aria-checked', 'false');
  expect(await drawn(page)).toMatchObject({ ...PAPER, bar: '#f6f1e7', scheme: 'light' });

  // The choice is in the practice record, not only in the page.
  await expect
    .poll(async () =>
      (await storedDocs(page, 'settings')).map((d) => (d.data as { theme?: string }).theme),
    )
    .toEqual(['paper']);

  // It holds on every screen and after the page is opened again.
  await page.goto('./#/songs');
  await expect(page.getByTestId('songs')).toBeVisible();
  expect(await drawn(page)).toMatchObject(PAPER);
  await page.reload();
  await expect(page.getByTestId('songs')).toBeVisible();
  expect(await drawn(page)).toMatchObject(PAPER);
  expect(errors).toEqual([]);
});

test('the chosen look is on the page before the app itself has started', async ({ page }) => {
  await openFresh(page);
  await page.goto('./#/settings');
  await page.getByTestId('look-paper').click();
  await expect(page.getByTestId('look-paper')).toHaveAttribute('aria-checked', 'true');

  // Open the page again with the app's own program held back: only the page's
  // first few lines can have put the look on. No flash of other colours, then.
  const client = await page.context().newCDPSession(page);
  await client.send('ServiceWorker.enable');
  await client.send('ServiceWorker.stopAllWorkers');
  await client.send('Network.enable');
  await client.send('Network.setBypassServiceWorker', { bypass: true });
  let held = 0;
  await page.route(/\/assets\/.*\.js$/, (route) => {
    held += 1;
    return route.abort();
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect.poll(() => held).toBeGreaterThan(0);
  await expect(page.getByTestId('home')).toHaveCount(0);
  await expect(page.getByTestId('settings')).toHaveCount(0);
  expect(await drawn(page)).toMatchObject({ look: 'paper', page: PAPER.page });
});

test('the look comes back with the record after the browser’s storage is emptied', async ({
  page,
}) => {
  await installFolder(page);
  await openFresh(page);
  await page.goto('./#/settings');
  await page.getByTestId('look-ember').click();
  expect(await drawn(page)).toMatchObject(EMBER);
  await page.getByTestId('folder-choose').click();
  await expect(page.getByTestId('folder-status')).toContainText('Kept in the folder “Reprise”');
  await expect
    .poll(async () =>
      (await folderRecord(page))?.docs
        .filter((d) => d.kind === 'settings')
        .map((d) => (d.data as { theme?: string }).theme),
    )
    .toEqual(['ember']);

  await emptyBrowserStorage(page);
  await page.goto('./#/');
  await page.reload();
  await expect(page.getByTestId('home')).toBeVisible();
  // Nothing is left in the browser, so the app is back to the look it starts with.
  expect(await drawn(page)).toMatchObject(CHARCOAL);

  await page.getByTestId('folder-restore').click();
  await expect(page.getByTestId('folder-home')).toHaveAttribute('data-state', 'on');
  await expect.poll(async () => (await drawn(page)).look).toBe('ember');
  expect(await drawn(page)).toMatchObject(EMBER);
});
