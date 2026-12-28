// The look of the app: a learner can choose it, it stays chosen, it is part of
// the practice record, its typefaces come with the app, and right and wrong
// are told by a shape as well as by a colour.

import { expect, test, type Page } from '@playwright/test';
import { readAbc } from '../src/engine/score/abc';
import { midiOf } from '../tests/helpers/midi';
import { emptyBrowserStorage, folderRecord, installFolder } from './folder';
import { choose, keptSettings, offTheSide, openFresh, squeezed, wear, withDocs } from './helpers';
import { madeUpTracks } from './madeup';
import { withSolo } from './voice';
import { installWeb } from './web';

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

  await page.goto('./#/settings/look');
  const choices = page.locator('.theme-choice');
  await expect(choices).toHaveCount(7);
  await expect(page.getByTestId('scheme-follow')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('look-folio')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('look-nocturne')).toHaveAttribute('aria-checked', 'true');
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
  expect(await shapeOf(page, '[data-testid="rows-look"]')).toMatchObject({ corner: '0px' });
  await expect(page.locator('h1')).toHaveText('Settings');

  // While it is light, picking the look for the dark changes nothing yet.
  await page.getByTestId('look-charcoal').click();
  await expect(page.getByTestId('look-charcoal')).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('look-nocturne')).toHaveAttribute('aria-checked', 'false');
  expect(await drawn(page)).toMatchObject(FOLIO);
  await page.getByTestId('scheme-dark').click();
  await expect
    .poll(() => drawn(page))
    .toMatchObject({ ...CHARCOAL, bar: '#1c1c1c', scheme: 'dark' });
  // The plain looks keep the device's own typeface and rounded corners.
  expect(await shapeOf(page, 'body')).toMatchObject({ face: 'system-ui' });
  expect(await shapeOf(page, 'h1')).toMatchObject({ face: 'system-ui' });
  expect(await shapeOf(page, '[data-testid="rows-look"]')).toMatchObject({ corner: '12px' });

  // The choice is in the practice record, not only in the page.
  await expect
    .poll(() => keptSettings(page))
    .toMatchObject({ scheme: 'dark', lookDark: 'charcoal' });

  // It holds on every screen and after the page is opened again.
  await page.goto('./#/songs');
  await expect(page.getByTestId('songs')).toBeVisible();
  expect(await drawn(page)).toMatchObject(CHARCOAL);
  await page.reload();
  await expect(page.getByTestId('songs')).toBeVisible();
  expect(await drawn(page)).toMatchObject(CHARCOAL);

  // The dark sibling of the starting look keeps its type and shape and changes only the colours.
  await page.goto('./#/settings/look');
  await page.getByTestId('look-nocturne').click();
  await expect
    .poll(() => drawn(page))
    .toMatchObject({ ...NOCTURNE, bar: '#1a1208', scheme: 'dark' });
  expect(await shapeOf(page, 'body')).toMatchObject({ face: 'DM Mono' });
  expect(await shapeOf(page, '[data-testid="rows-look"]')).toMatchObject({ corner: '0px' });
  expect(errors).toEqual([]);
});

test('one button in the corner of every page changes between light and dark, and the choice stays', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await openFresh(page);
  const button = page.getByTestId('flip-scheme');

  // On every kind of page: one of it, at the right edge of the page's column, on the first screen, big enough for a finger.
  for (const [width, height] of [
    [1280, 720],
    [360, 640],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const path of [
      '',
      'songs',
      'song/small-waltz',
      'add',
      'write',
      'edit/small-waltz',
      'drums/small-waltz',
      'setup',
      'settings',
      'settings/look',
      'bring',
      'bring/sing',
      'beats',
      'about',
      'time',
      'instruments',
      'listen',
      'taste',
      'recommend',
      'avaz',
      'ear',
      'ear/own',
      'beat/dark-trap',
      'song/flow-example',
      'chords',
      'hits',
      'chart/hit-3',
      'sheet',
      'recording',
      'walk/grey-morning',
      'why',
      'why/octave',
      'practise/keys.treble.60',
      'practise/song.small-waltz.time.0-4',
      'practise/ear.higher',
      'skills',
      'session',
    ]) {
      await page.goto(`./#/${path}`);
      await expect(page.locator('main[data-testid]:not([data-testid="loading"])')).toBeVisible();
      await expect(button, path).toHaveCount(1);
      const place = await button.evaluate((el, isLink) => {
        // A link to one group of the settings goes down to that group, a moment after the page is there.
        if (isLink) scrollTo(0, 0);
        const main = document.querySelector('main')!;
        const box = el.getBoundingClientRect();
        const { left, right } = main.getBoundingClientRect();
        const { paddingLeft, paddingRight, direction } = getComputedStyle(main);
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        return {
          // (A page in Farsi ends at its left edge.)
          fromTheEdge: Math.abs(
            direction === 'rtl'
              ? box.left - left - parseFloat(paddingLeft)
              : right - parseFloat(paddingRight) - box.right,
          ),
          bottom: box.bottom,
          size: Math.min(box.width, box.height),
          free: el.contains(document.elementFromPoint(x, y)),
        };
      }, path === 'settings/look');
      const where = `${path || 'the board'} at ${width}`;
      expect(place.fromTheEdge, where).toBeLessThanOrEqual(1);
      expect(place.bottom, where).toBeLessThanOrEqual(170);
      expect(place.size, where).toBeGreaterThanOrEqual(38);
      expect(place.free, where).toBe(true);
    }
  }

  // It says what it does, does it at once, and is remembered.
  await page.goto('./#/songs');
  await expect.poll(() => drawn(page)).toMatchObject(FOLIO);
  await expect(button).toHaveAccessibleName('Switch to dark');
  await button.click();
  await expect.poll(() => drawn(page)).toMatchObject(NOCTURNE);
  await expect(button).toHaveAccessibleName('Switch to light');
  await expect(page.getByTestId('songs')).toBeVisible();
  await expect.poll(async () => (await keptSettings(page)).scheme).toBe('dark');
  await page.reload();
  await expect.poll(() => drawn(page)).toMatchObject(NOCTURNE);
  await page.goto('./#/settings/look');
  await expect(page.getByTestId('scheme-dark')).toHaveAttribute('aria-checked', 'true');

  // Back to what the device has: from then on it follows the device again.
  await button.click();
  await expect.poll(() => drawn(page)).toMatchObject(FOLIO);
  await expect(page.getByTestId('scheme-follow')).toHaveAttribute('aria-checked', 'true');
  await expect.poll(async () => (await keptSettings(page)).scheme).toBe('follow');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => drawn(page)).toMatchObject(NOCTURNE);

  // In the dark it turns the light on, and keeps the looks that were chosen for each.
  await choose(page, { lookLight: 'paper' });
  await button.click();
  await expect.poll(() => drawn(page)).toMatchObject(PAPER);
  await expect.poll(async () => (await keptSettings(page)).scheme).toBe('light');
  // By the keyboard as well.
  await button.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => drawn(page)).toMatchObject(NOCTURNE);
});

test('the look is on the page before the app itself has started, whichever way it was chosen', async ({
  page,
}) => {
  await openFresh(page);
  // Open the page again with the app's own program held back: only the page's
  // first few lines can have put the look on. No flash of other colours, then.
  const client = await page.context().newCDPSession(page);
  await client.send('ServiceWorker.enable');
  await client.send('Network.enable');
  let held = 0;
  const HELD = /\/assets\/.*\.js$/;
  const atFirst = async () => {
    await client.send('ServiceWorker.stopAllWorkers');
    await client.send('Network.setBypassServiceWorker', { bypass: true });
    await page.route(HELD, (route) => {
      held += 1;
      return route.abort();
    });
    held = 0;
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect.poll(() => held).toBeGreaterThan(0);
    await expect(page.locator('main')).toHaveCount(0);
    const found = await drawn(page);
    await page.unroute(HELD);
    await page.reload();
    await expect(page.locator('main')).toHaveCount(1);
    return found;
  };
  // Nothing chosen: as the device is.
  expect(await atFirst()).toMatchObject({ look: 'folio', page: FOLIO.page });
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await atFirst()).toMatchObject({ look: 'nocturne', page: NOCTURNE.page });
  // One look for always.
  await wear(page, 'paper');
  expect(await atFirst()).toMatchObject({ look: 'paper', page: PAPER.page });
});

test('the look comes back with the record after the browser’s storage is emptied', async ({
  page,
}) => {
  await installFolder(page);
  await openFresh(page);
  await choose(page, { lookLight: 'paper', lookDark: 'ember', scheme: 'dark' });
  await expect.poll(() => drawn(page)).toMatchObject(EMBER);
  await page.goto('./#/settings/record');
  await page.getByTestId('folder-choose').click();
  await expect(page.getByTestId('folder-status')).toContainText('Kept in the folder “Reprise”');
  await expect
    .poll(
      async () =>
        (await folderRecord(page))?.docs.find((d) => d.kind === 'settings' && d.id === 'prefs')
          ?.data,
    )
    .toMatchObject({ lookLight: 'paper', lookDark: 'ember' });

  await emptyBrowserStorage(page);
  await page.goto('./#/');
  await page.reload();
  await expect(page.getByTestId('home')).toBeVisible();
  // Nothing is left in the browser, so the app is back to the look it starts with.
  expect(await drawn(page)).toMatchObject(FOLIO);

  // The looks are the learner's, so they come back with the record, one for the light and one for the dark.
  await page.getByTestId('folder-restore').click();
  await expect(page.getByTestId('folder-home')).toHaveAttribute('data-state', 'on');
  await expect.poll(() => drawn(page)).toMatchObject(PAPER);
  // "Always dark" was said of the device, and this could be another one: it follows light and dark again.
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => drawn(page)).toMatchObject(EMBER);
});

test('a record from an earlier version keeps a look that was picked, follows light and dark otherwise, and loses nothing else', async ({
  page,
}) => {
  /** Puts the record back to how an earlier version left it: one look, or an even older name for it, or none. */
  const asBefore = (stored: Record<string, unknown>, note: [string, string] | null) =>
    page.evaluate(
      ({ stored, note }) =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('reprise-practice-v1');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction('docs', 'readwrite');
            const docs = tx.objectStore('docs');
            const all = docs.getAll();
            all.onsuccess = () => {
              const rows = all.result as { kind: string; id: string; data: object }[];
              for (const row of rows)
                if (row.kind === 'settings' && row.id === 'prefs')
                  docs.put({ ...row, data: { minutes: 9, ...stored } });
            };
            tx.oncomplete = () => {
              db.close();
              localStorage.removeItem('reprise.look');
              if (note) localStorage.setItem(...note);
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        }),
      { stored, note },
    );
  const noted = () =>
    page.evaluate(() => [
      localStorage.getItem('reprise.look'),
      localStorage.getItem('reprise.theme'),
    ]);
  const opened = async () => {
    await page.reload();
    await expect(page.getByTestId('settings')).toBeVisible();
    // The rest of the record is as it was.
    await expect(page.getByTestId('minutes-value')).toHaveText('9 minutes');
    return drawn(page);
  };
  await openFresh(page);
  await choose(page, { minutes: 9 });
  await page.goto('./#/settings/look');

  // The look under its oldest name, from a set of looks that is gone.
  await asBefore({ theme: 'ember' }, ['reprise.theme', 'ember']);
  expect(await opened()).toMatchObject(FOLIO);
  expect(await noted()).toEqual(['folio nocturne', null]);
  // The starting look, which nobody can say was picked: it follows from now on.
  await asBefore({ look: 'folio' }, ['reprise.look', 'folio']);
  expect(await opened()).toMatchObject(FOLIO);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => drawn(page)).toMatchObject(NOCTURNE);
  // One that was picked: it stays, in a light surrounding and in a dark one.
  await asBefore({ look: 'paper' }, ['reprise.look', 'paper']);
  expect(await opened()).toMatchObject(PAPER);
  await page.emulateMedia({ colorScheme: 'light' });
  await asBefore({ look: 'ember' }, ['reprise.look', 'ember']);
  expect(await opened()).toMatchObject(EMBER);
  await expect(page.getByTestId('scheme-dark')).toHaveAttribute('aria-checked', 'true');
  // And the next choice counts from here on, also after the app is opened again.
  await page.getByTestId('scheme-light').click();
  await expect.poll(() => drawn(page)).toMatchObject(FOLIO);
  await expect.poll(() => keptSettings(page)).toMatchObject({ scheme: 'light' });
  expect(await opened()).toMatchObject(FOLIO);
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
  await page.goto('./#/settings/look');
  await expect(page.getByTestId('rows-look')).toBeVisible();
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
  await expect(page.getByTestId('rows-look')).toBeVisible();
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

/** One page of every kind, and every kind of drill. */
const EVERY_KIND = [
  '',
  'today',
  'week',
  'stuck',
  'songs',
  'song/small-waltz',
  'song/two-hands',
  'add',
  'add/clair%20de%20lune',
  'write',
  'edit/two-hands',
  'drums/two-hands',
  'setup',
  'bring',
  'bring/sing',
  'bring/sing/red-lamp',
  'bring/sing/red-lamp/1',
  'beats',
  'about',
  'time',
  'instruments',
  'guitar',
  'listen',
  'taste',
  'recommend',
  'avaz',
  'avaz/blue-lamp',
  'avaz/blue-lamp/1',
  'ear',
  'ear/own',
  'beat/dark-trap',
  'song/flow-example',
  'tracks/night-bus',
  'freestyle',
  'freestyle/song/small-waltz',
  'freestyle/tracks/night-bus',
  'chords',
  'hits',
  'chart/hit-3',
  'sheet',
  'recording',
  'chords/minor/i-iv-V/A',
  'walk/grey-morning',
  'voice',
  'line/no-reason-to-be-fast/1/say',
  'why',
  'why/octave',
  'why/start',
  'why/way',
  'why/chord',
  'why/gap',
  'why/tahrir',
  'why/avaz-note',
  'why/avaz-breath',
  'why/avaz-poem',
  'why/avaz-whole',
  'signs',
  'skills',
  'skills/keys.treble.60',
  'look/keys.treble.60',
  'settings/sessions',
  'settings/voice',
  'settings/colours',
  'settings/record',
  'practise/reading.treble.60',
  'practise/keys.treble.60',
  'practise/signs.accent',
  'practise/signs.dacapo',
  'practise/rhythm.pulse',
  'practise/hands.hold',
  'practise/song.two-hands.hands.1-2',
  'practise/song.small-waltz.notes.0-4',
  'practise/song.small-waltz.chords.0-4',
  'practise/song.small-waltz.time.0-4',
  'practise/song.small-waltz.sing.0-4',
  'practise/song.small-waltz.through',
  'practise/voice.match',
  'practise/voice.say',
  'practise/ear.interval.3',
  'practise/ear.tempo',
  'practise/ear.tonic',
  'practise/guitar.chord.Em',
  'practise/guitar.strum.d-du-udu',
] as const;

/** Opens the app with a record that has something for every one of these pages. */
async function openWithEverything(page: Page): Promise<void> {
  await installWeb(page);
  await openFresh(page);
  await withDocs(page, [{ kind: 'tracks', id: 'night-bus', data: madeUpTracks() }]);
  await withSolo(page);
}

/** A name that somebody may well look for, and one that no button has room for. */
const LONG_NAME = 'the girl from ipanema garota de ipanema astrud gilberto and stan getz';

/** Walks every kind of page in each setting and says where words are pressed or broken. */
async function pressedWords(
  page: Page,
  settings: readonly (readonly [look: string, textSize: number, width: number])[],
): Promise<string[]> {
  const pressed: string[] = [];
  for (const [look, textSize, width] of settings) {
    await page.setViewportSize({ width, height: 720 });
    await wear(page, look);
    await choose(page, { textSize });
    for (const path of [
      ...EVERY_KIND,
      // While a song is looked for, the way to a newer one stands in a row with two buttons.
      'add/all%20caps',
      `add/${encodeURIComponent(LONG_NAME)}`,
    ]) {
      await page.goto(`./#/${path}`);
      await expect(page.locator('main[data-testid]:not([data-testid="loading"])')).toBeVisible();
      expect(await page.locator('main[data-testid^="missing"]').count(), path).toBe(0);
      await page.evaluate(() => document.fonts.ready);
      for (const what of await squeezed(page))
        pressed.push(`${look} ${textSize}, ${width} px, "${path}": ${what}`);
    }
  }
  return pressed;
}

test('where a page has room, no words are pressed into a narrow column or broken in two: every kind of page, at many widths, in a look with wide letters and in one with narrow ones', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await openWithEverything(page);
  const pressed = await pressedWords(page, [
    // The Folio looks set their buttons in capitals, widely spaced: nothing asks for more room.
    ['nocturne', 100, 600],
    ['nocturne', 100, 900],
    ['nocturne', 100, 1316],
    ['nocturne', 140, 760],
    ['nocturne', 140, 1316],
    ['charcoal', 100, 760],
    ['charcoal', 140, 900],
  ]);
  expect(pressed).toEqual([]);
});

test('on a phone, too, no words are pressed into a narrow column or broken in two: every kind of page, from the narrowest phone up, with ordinary letters and with the largest', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await openWithEverything(page);
  const pressed = await pressedWords(page, [
    ['nocturne', 100, 320],
    ['nocturne', 100, 390],
    // The largest letters on the narrowest phone: a line holds about fourteen of them.
    ['nocturne', 140, 320],
    ['nocturne', 140, 360],
    ['nocturne', 140, 414],
    ['charcoal', 100, 360],
    ['charcoal', 140, 320],
  ]);
  expect(pressed).toEqual([]);
});

test('on a narrow phone nothing runs off the side of any kind of page, however wide the letters', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await openWithEverything(page);
  const cut: string[] = [];
  for (const [look, textSize, width] of [
    ['folio', 100, 360],
    ['folio', 140, 360],
    // The smallest phone with the largest letters.
    ['folio', 140, 320],
    ['charcoal', 140, 320],
  ] as const) {
    await page.setViewportSize({ width, height: 720 });
    await wear(page, look);
    await choose(page, { textSize });
    // Letters that are not the app's own can be much wider on another device than the ones here.
    if (width === 320) await page.addStyleTag({ content: '* { letter-spacing: 0.08em }' });
    for (const path of EVERY_KIND) {
      await page.goto(`./#/${path}`);
      await expect(page.locator('main[data-testid]:not([data-testid="loading"])')).toBeVisible();
      expect(await page.locator('main[data-testid^="missing"]').count(), path).toBe(0);
      await page.evaluate(() => document.fonts.ready);
      const wide = await offTheSide(page);
      if (wide.length > 0)
        cut.push(`${look} ${textSize}, ${width} px, "${path}": ${wide.slice(0, 4).join()}`);
    }
  }
  expect(cut).toEqual([]);
});

test('on the narrowest phone a song can be looked at closely, chosen from, written and saved, with nothing cut off', async ({
  page,
}) => {
  test.setTimeout(120_000);
  // Three players with long names, five flats and seven sharps in turn, chords, words, and a bar that is too long.
  const many = readAbc(`X:1
T:A Title that is Rather Long for the Narrowest of all Phones
C:Somebody with a Long Name and Another One
M:12/8
L:1/8
Q:3/8=100
K:Db
V:1
V:2
V:3 clef=bass
[V:1] "Dbmaj7"DEF GAB cBA GFE | "Ab7sus4"D12 | D3 E3 F3 G3 |]
[V:2] d12 | c12 | d12 |]
[V:3] D,12 | A,,12 | D,12 |]
`);
  const names = [
    'Second Violoncello and Double Bass',
    'Contralto Recorder',
    'Electric Grand Piano',
  ];
  const cut: string[] = [];
  for (const [look, textSize, width] of [
    ['folio', 100, 360],
    ['folio', 140, 320],
    ['charcoal', 140, 320],
  ] as const) {
    await page.setViewportSize({ width, height: 640 });
    await wear(page, look);
    await choose(page, { textSize });
    const check = async (where: string) => {
      await page.evaluate(() => document.fonts.ready);
      const wide = await offTheSide(page);
      if (wide.length > 0)
        cut.push(`${look} ${textSize}, ${width} px, ${where}: ${wide.slice(0, 4).join()}`);
    };
    await page.goto('./#/bring');
    if (width === 320) await page.addStyleTag({ content: '* { letter-spacing: 0.08em }' });
    await page.getByTestId('song-file').setInputFiles({
      name: 'a_file_name_that_goes_on_and_on_without_any_space_in_it.mid',
      mimeType: 'audio/midi',
      buffer: Buffer.from(midiOf(many, { names })),
    });
    await expect(page.getByTestId('offer-part')).toBeVisible();
    await expect(page.locator('.sheet .notation svg')).toBeVisible();
    await check('the notes before it is added');
    await page.getByTestId('to-other').click();
    await check('what is said beside them');
    await page.getByTestId('add-practise').click();
    await expect(page.getByTestId('song')).toBeVisible();
    const song = new URL(page.url()).hash;
    await check('its page');
    await page.getByTestId('change-notes').click();
    await expect(page.getByTestId('editor')).toBeVisible();
    await check('the keys');
    for (const tab of ['signs', 'chords', 'words', 'bars', 'keys']) {
      await page.getByTestId(`tab-${tab}`).click();
      await expect(page.getByTestId(`panel-${tab}`)).toBeVisible();
      await check(tab);
    }
    // One bar with too much in it, so that there is something to say at the end.
    await page.getByTestId('shape-1').click();
    await expect(page.getByTestId('uneven')).toBeVisible();
    // (The second time round they are still open.)
    for (const fold of ['fold-original', 'fold-text'])
      if ((await page.getByTestId(fold).getAttribute('open')) === null)
        await page.getByTestId(fold).locator('summary').click();
    await check('what is folded away');
    await page.getByTestId('finish').click();
    await expect(page.getByTestId('finish-uneven')).toBeVisible();
    await check('the last step');
    await page.getByTestId('sheet-close').click();
    await page.getByTestId('head-open').click();
    await expect(page.getByTestId('head-name')).toBeVisible();
    await check('how it begins');
    // Away with it, for the next look to begin with the same.
    await page.goto(`./${song}`);
    await page.getByTestId('remove-song').click();
    await page.getByTestId('confirm-remove').click();
    await expect(page.getByTestId('removed')).toBeVisible();
    await check('taken out');
  }
  expect(cut).toEqual([]);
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
