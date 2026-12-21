// The look of the app: a learner can choose it, it stays chosen, it is part of
// the practice record, its typefaces come with the app, and right and wrong
// are told by a shape as well as by a colour.

import { expect, test, type Page } from '@playwright/test';
import { emptyBrowserStorage, folderRecord, installFolder } from './folder';
import { openFresh, storedDocs } from './helpers';

/** The colours the page is really drawn in, read from the browser. */
function drawn(
  page: Page,
): Promise<{ look: string; page: string; text: string; bar: string; scheme: string }> {
  return page.evaluate(() => ({
    look: document.documentElement.dataset.theme ?? '',
    page: getComputedStyle(document.documentElement).backgroundColor,
    text: getComputedStyle(document.body).color,
    bar: document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content ?? '',
    scheme: getComputedStyle(document.documentElement).colorScheme,
  }));
}

/** The first typeface named for an element, and how round its corners are. */
function shapeOf(page: Page, selector: string): Promise<{ face: string; corner: string }> {
  return page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        face: style.fontFamily.split(',')[0]!.replace(/["']/g, '').trim(),
        corner: style.borderTopLeftRadius,
      };
    });
}

/** What a part of an element that only the stylesheet draws says: its tick, cross or dot. */
function drawnMark(page: Page, testId: string, part: '::before' | '::after'): Promise<string> {
  return page
    .getByTestId(testId)
    .evaluate((el, pseudo) => getComputedStyle(el, pseudo).content.replace(/["']/g, ''), part);
}

const FOLIO = { look: 'folio', page: 'rgb(245, 240, 232)', text: 'rgb(26, 18, 8)' };
const NOCTURNE = { look: 'nocturne', page: 'rgb(26, 18, 8)', text: 'rgb(237, 232, 220)' };
const CHARCOAL = { look: 'charcoal', page: 'rgb(28, 28, 28)', text: 'rgb(218, 218, 218)' };
const PAPER = { look: 'paper', page: 'rgb(246, 241, 231)', text: 'rgb(31, 42, 68)' };
const EMBER = { look: 'ember', page: 'rgb(29, 26, 23)', text: 'rgb(239, 231, 220)' };

test('a new learner gets the Folio look, and can choose another that stays chosen', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openFresh(page);
  expect(await drawn(page)).toMatchObject({ ...FOLIO, bar: '#f5f0e8', scheme: 'light' });

  await page.goto('./#/settings');
  const choices = page.getByTestId('look-card').getByRole('radio');
  await expect(choices).toHaveCount(7);
  await expect(page.getByTestId('look-folio')).toHaveAttribute('aria-checked', 'true');
  // Every sample is drawn in its own look, so what is tapped is what is shown.
  const samples = await choices.evaluateAll((list) =>
    list.map((el) => [el.getAttribute('data-theme'), getComputedStyle(el).backgroundColor]),
  );
  expect(new Set(samples.map(([, colour]) => colour)).size).toBe(7);
  expect(Object.fromEntries(samples)).toMatchObject({
    folio: FOLIO.page,
    nocturne: NOCTURNE.page,
    charcoal: CHARCOAL.page,
    paper: PAPER.page,
    ember: EMBER.page,
  });
  // Each sample is also set in its own typeface: the name of a look shows how its titles are drawn.
  const faces = await choices.evaluateAll((list) =>
    list.map((el) => [
      el.getAttribute('data-theme'),
      getComputedStyle(el.querySelector('.theme-name')!)
        .fontFamily.split(',')[0]!
        .replace(/["']/g, '')
        .trim(),
    ]),
  );
  expect(Object.fromEntries(faces)).toMatchObject({
    folio: 'Playfair Display',
    nocturne: 'Playfair Display',
    charcoal: 'system-ui',
    daylight: 'system-ui',
  });

  // Folio: a printed page. Text in a typewriter face, titles in a book face, square corners.
  expect(await shapeOf(page, 'body')).toMatchObject({ face: 'DM Mono' });
  expect(await shapeOf(page, 'h1')).toMatchObject({ face: 'Cormorant Garamond' });
  expect(await shapeOf(page, '[data-testid="look-card"]')).toMatchObject({ corner: '0px' });
  // The last word of a title ("Settings and backup") is the one that is stressed.
  await expect(page.locator('h1')).toHaveText('Settings and backup');
  await expect(page.locator('h1 em')).toHaveText('backup');

  await page.getByTestId('look-charcoal').click();
  await expect(page.getByTestId('look-charcoal')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('look-folio')).toHaveAttribute('aria-checked', 'false');
  expect(await drawn(page)).toMatchObject({ ...CHARCOAL, bar: '#1c1c1c', scheme: 'dark' });
  // The plain looks keep the device's own typeface and rounded corners.
  expect(await shapeOf(page, 'body')).toMatchObject({ face: 'system-ui' });
  expect(await shapeOf(page, 'h1')).toMatchObject({ face: 'system-ui' });
  expect(await shapeOf(page, '[data-testid="look-card"]')).toMatchObject({ corner: '12px' });

  // The choice is in the practice record, not only in the page.
  await expect
    .poll(async () =>
      (await storedDocs(page, 'settings')).map((d) => (d.data as { look?: string }).look),
    )
    .toEqual(['charcoal']);

  // It holds on every screen and after the page is opened again.
  await page.goto('./#/songs');
  await expect(page.getByTestId('songs')).toBeVisible();
  expect(await drawn(page)).toMatchObject(CHARCOAL);
  await page.reload();
  await expect(page.getByTestId('songs')).toBeVisible();
  expect(await drawn(page)).toMatchObject(CHARCOAL);

  // The dark sibling of the starting look keeps its type and shape and changes only the colours.
  await page.goto('./#/settings');
  await page.getByTestId('look-nocturne').click();
  expect(await drawn(page)).toMatchObject({ ...NOCTURNE, bar: '#1a1208', scheme: 'dark' });
  expect(await shapeOf(page, 'body')).toMatchObject({ face: 'DM Mono' });
  expect(await shapeOf(page, '[data-testid="look-card"]')).toMatchObject({ corner: '0px' });
  expect(errors).toEqual([]);
});

test('the chosen look is on the page before the app itself has started', async ({ page }) => {
  await openFresh(page);
  await page.goto('./#/settings');
  await page.getByTestId('look-charcoal').click();
  await expect(page.getByTestId('look-charcoal')).toHaveAttribute('aria-checked', 'true');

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
  expect(await drawn(page)).toMatchObject({ look: 'charcoal', page: CHARCOAL.page });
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
        .map((d) => (d.data as { look?: string }).look),
    )
    .toEqual(['ember']);

  await emptyBrowserStorage(page);
  await page.goto('./#/');
  await page.reload();
  await expect(page.getByTestId('home')).toBeVisible();
  // Nothing is left in the browser, so the app is back to the look it starts with.
  expect(await drawn(page)).toMatchObject(FOLIO);

  await page.getByTestId('folder-restore').click();
  await expect(page.getByTestId('folder-home')).toHaveAttribute('data-state', 'on');
  await expect.poll(async () => (await drawn(page)).look).toBe('ember');
  expect(await drawn(page)).toMatchObject(EMBER);
});

test('a record made before the Folio look opens in Folio once, loses nothing else, and keeps the next choice', async ({
  page,
}) => {
  await openFresh(page);
  await page.goto('./#/settings');
  await page.getByTestId('minutes').fill('9');
  await expect(page.getByTestId('minutes-value')).toHaveText('9 minutes');
  await expect.poll(async () => (await storedDocs(page, 'settings')).length).toBe(1);
  // Put the record back to how an earlier version left it: the look under its old name, in the
  // record and in the page's quick copy, and nothing under the new one.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('reprise-practice-v1');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('docs', 'readwrite');
          const docs = tx.objectStore('docs');
          const all = docs.getAll();
          all.onsuccess = () => {
            for (const row of all.result as { kind: string; data: Record<string, unknown> }[]) {
              if (row.kind !== 'settings') continue;
              delete row.data.look;
              row.data.theme = 'ember';
              docs.put(row);
            }
          };
          tx.oncomplete = () => {
            db.close();
            localStorage.removeItem('reprise.look');
            localStorage.setItem('reprise.theme', 'ember');
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await page.reload();
  await expect(page.getByTestId('settings')).toBeVisible();
  // The old choice named a look from a different set, so the app starts in its new look.
  expect(await drawn(page)).toMatchObject(FOLIO);
  await expect(page.getByTestId('look-folio')).toHaveAttribute('aria-checked', 'true');
  expect(
    await page.evaluate(() => [
      localStorage.getItem('reprise.look'),
      localStorage.getItem('reprise.theme'),
    ]),
  ).toEqual(['folio', null]);
  // The rest of the record is as it was.
  await expect(page.getByTestId('minutes-value')).toHaveText('9 minutes');

  // From here on the choice is the learner's and it stays.
  await page.getByTestId('look-ember').click();
  await page.reload();
  await expect(page.getByTestId('settings')).toBeVisible();
  expect(await drawn(page)).toMatchObject(EMBER);
  await expect(page.getByTestId('minutes-value')).toHaveText('9 minutes');
});

test('the typefaces come with the app: no other site is asked, and they are there with no connection', async ({
  page,
  context,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  const asked: string[] = [];
  const fontFiles: { url: string; status: number }[] = [];
  page.on('request', (request) => asked.push(request.url()));
  page.on('response', (response) => {
    if (/\.woff2(\?|$)/.test(response.url()))
      fontFiles.push({ url: response.url(), status: response.status() });
  });
  /** Which of the three typefaces the browser has really loaded and can draw with. */
  const loaded = () =>
    page.evaluate(async () => {
      const wanted = [
        '300 1em "Cormorant Garamond"',
        '700 1em "Playfair Display"',
        '1em "DM Mono"',
      ];
      const out: Record<string, string[]> = {};
      for (const font of wanted) {
        const faces = await document.fonts.load(font, 'Aé');
        out[font] = faces.map((face) => face.status);
      }
      return out;
    });
  const allLoaded = {
    '300 1em "Cormorant Garamond"': ['loaded'],
    '700 1em "Playfair Display"': ['loaded'],
    '1em "DM Mono"': ['loaded'],
  };

  await openFresh(page);
  await page.goto('./#/settings');
  await expect(page.getByTestId('look-card')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(await loaded()).toEqual(allLoaded);
  // Every file came from the app's own address, the typefaces among them.
  expect(fontFiles.length).toBeGreaterThan(0);
  for (const file of fontFiles) {
    expect(file.status, file.url).toBe(200);
    expect(new URL(file.url).pathname, file.url).toMatch(/\/reprise\/assets\/[\w.-]+\.woff2$/);
  }
  expect(asked.filter((url) => new URL(url).origin !== origin)).toEqual([]);

  // With the connection gone, the page is still set in them: they are among the files the app keeps.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), {
          once: true,
        });
        setTimeout(resolve, 3000);
      });
  });
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('look-card')).toBeVisible();
  expect(await loaded()).toEqual(allLoaded);
  expect(await shapeOf(page, 'h1')).toMatchObject({ face: 'Cormorant Garamond' });
  // The licences the typefaces are shared under are kept too, and open with no connection.
  for (const name of ['cormorant-garamond-OFL', 'playfair-display-OFL', 'dm-mono-OFL']) {
    const text = await page.evaluate(
      async (file) => (await fetch(`./licences/${file}.txt`)).text(),
      name,
    );
    expect(text, name).toContain('SIL OPEN FONT LICENSE Version 1.1');
  }
  await context.setOffline(false);
});

test('right and wrong are told by a shape as well as by a colour', async ({ page }) => {
  // A choice of answers: the right one gets a tick, the one picked wrongly a cross.
  await page.goto('./#/practise/reading.treble.60');
  const tryIt = page.getByTestId('try-it');
  await expect(page.getByTestId('drill-name-note')).toBeVisible();
  if (await tryIt.isVisible().catch(() => false)) await tryIt.click();
  await page.getByTestId('answer-E').click();
  await expect(page.getByTestId('outcome')).toBeVisible();
  expect(await drawnMark(page, 'answer-C', '::after')).toBe('✓');
  expect(await drawnMark(page, 'answer-E', '::after')).toBe('✗');
  expect(await drawnMark(page, 'answer-G', '::after')).toBe('none');
  // The two answers that matter are not faded with the rest of the row.
  const strength = (id: string) =>
    page.getByTestId(id).evaluate((el) => getComputedStyle(el).opacity);
  expect(await strength('answer-C')).toBe('1');
  expect(await strength('answer-E')).toBe('1');
  expect(Number(await strength('answer-G'))).toBeLessThan(1);
  // The verdict opens with the same sign.
  await expect(page.getByTestId('outcome').locator('.verdict-mark')).toHaveText('✗');
  await page.getByTestId('next').click();
  await page.getByTestId('again').click();
  if (await tryIt.isVisible().catch(() => false)) await tryIt.click();
  await page.getByTestId('answer-C').click();
  await expect(page.getByTestId('outcome').locator('.verdict-mark')).toHaveText('✓');
  expect(await drawnMark(page, 'answer-C', '::after')).toBe('✓');

  // On the keys: the key that was meant carries a dot, the key that was played a cross.
  await page.goto('./#/practise/keys.treble.60');
  await expect(page.getByTestId('drill-find-note')).toBeVisible();
  if (await tryIt.isVisible().catch(() => false)) {
    // While the key is being taught it is pointed out with the dot as well.
    expect(await drawnMark(page, 'key-60', '::before')).toBe('●');
    await tryIt.click();
  }
  expect(await drawnMark(page, 'key-60', '::before')).toBe('none');
  await page.getByTestId('key-64').click();
  await expect(page.getByTestId('outcome')).toContainText('the key with the dot');
  await expect(page.getByTestId('outcome')).toContainText('the key with the cross');
  expect(await drawnMark(page, 'key-60', '::before')).toBe('●');
  expect(await drawnMark(page, 'key-64', '::before')).toBe('✗');
  expect(await drawnMark(page, 'key-62', '::before')).toBe('none');

  // In the notes: a pointer sits under the note to play now, and moves on with it.
  await page.goto('./#/practise/song.stepping-stones.notes.1-2');
  const drill = page.getByTestId('drill-wait-chunk');
  await expect(drill).toHaveAttribute('data-index', '0');
  await expect(page.locator('.notation svg .n-cue-current')).toHaveCount(1);
  const place = () =>
    page.evaluate(() => {
      const cue = document.querySelector('.notation svg .n-cue-current')!.getBoundingClientRect();
      const boxes = [...document.querySelectorAll('.notation svg .n-current')]
        .map((el) => el.getBoundingClientRect())
        .filter((box) => box.width > 0 || box.height > 0);
      const left = Math.min(...boxes.map((box) => box.left));
      const right = Math.max(...boxes.map((box) => box.right));
      return {
        cueMiddle: cue.left + cue.width / 2,
        cueTop: cue.top,
        cueWidth: cue.width,
        noteMiddle: (left + right) / 2,
        noteBottom: Math.max(...boxes.map((box) => box.bottom)),
      };
    });
  const first = await place();
  expect(first.cueWidth).toBeGreaterThan(4);
  expect(Math.abs(first.cueMiddle - first.noteMiddle)).toBeLessThan(2);
  expect(first.cueTop).toBeGreaterThanOrEqual(first.noteBottom);
  expect(first.cueTop - first.noteBottom).toBeLessThan(14);
  // A wrong key: the pointer stays, and the key that was played carries the cross.
  await page.getByTestId('key-64').click();
  await expect(page.getByTestId('slip')).toBeVisible();
  expect(await drawnMark(page, 'key-64', '::before')).toBe('✗');
  expect((await place()).cueMiddle).toBeCloseTo(first.cueMiddle, 0);
  await page.getByTestId('key-60').click();
  await expect(drill).toHaveAttribute('data-index', '1');
  await expect.poll(async () => (await place()).cueMiddle).toBeGreaterThan(first.cueMiddle + 10);
  const second = await place();
  expect(Math.abs(second.cueMiddle - second.noteMiddle)).toBeLessThan(2);
});
