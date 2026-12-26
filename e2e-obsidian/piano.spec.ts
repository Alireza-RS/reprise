// The piano inside Obsidian. Its recordings are a file beside the plugin's
// code, which is light enough for Obsidian's own sync that way. Obsidian's
// installer carries three files only, and a sync may do the same: on a device
// that got the plugin without the fourth, the recordings are fetched once,
// when a note is first to be heard, and never played from a file that is not
// the very one the code was built with.

import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { installEar } from '../e2e/ear';
import { expect, test, type Obsidian } from './obsidian';

const BESIDE = '.obsidian/plugins/reprise';
const THE_FILE = readFileSync('borrowed/piano/piano.mp3');
const besideThePlugin = (obsidian: Obsidian) => join(obsidian.vault, BESIDE, 'piano.mp3');
const isForThePiano = (url: string) => /piano/i.test(url);
/** Where the app's code is kept: at the state the plugin was built from, or at the newest. */
const KEPT_AT =
  /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/([0-9a-f]{40}|main)\/borrowed\/piano\/piano\.mp3$/;

/** What has sounded since this was last asked: a recording that is played, or a tone the app makes itself. */
const heard = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __sources: { type: string }[] }).__sources
      .splice(0)
      .map((source) => (source.type === 'recording' ? 'recording' : 'tone')),
  );

/** Plays the small waltz until some of it has sounded, and says on what. */
async function played(page: Page): Promise<string[]> {
  const button = page.getByTestId('play-song');
  await heard(page);
  await button.click();
  const all: string[] = [];
  await expect
    .poll(async () => all.push(...(await heard(page))), { timeout: 15_000 })
    .toBeGreaterThan(5);
  await button.click();
  return [...new Set(all)];
}

test('the piano lies beside the plugin’s code, which is light enough for Obsidian’s own sync: it plays, and no site is asked for it', async ({
  obsidian,
}) => {
  const { page, web } = obsidian;
  // What Obsidian's sync carries on its smaller plan is 5 MB a file. The build refuses more than 4.5.
  expect(statSync('dist-obsidian/main.js').size).toBeLessThan(4_500_000);
  expect(obsidian.list(BESIDE)).toEqual(['main.js', 'manifest.json', 'piano.mp3', 'styles.css']);
  expect(readFileSync(besideThePlugin(obsidian)).equals(THE_FILE)).toBe(true);

  await installEar(page, 'now');
  await obsidian.openApp();
  await obsidian.show('song/small-waltz');
  expect(await played(page)).toEqual(['recording']);
  expect(web.asked).toEqual([]);
  await expect(page.locator('.notice')).toHaveCount(0);
});

test('where only the plugin’s three files arrived, the piano is fetched once, when a note is first to be heard, and kept beside the plugin', async ({
  obsidian,
}) => {
  const { page, web } = obsidian;
  rmSync(besideThePlugin(obsidian));
  web.answer = (url) => (isForThePiano(url) ? new Uint8Array(THE_FILE) : 404);
  await installEar(page, 'now');
  await obsidian.openApp();
  await obsidian.show('song/small-waltz');
  // The app looks for its piano soon after it is opened. No other site hears of that.
  await page.waitForTimeout(2500);
  expect(web.asked).toEqual([]);

  // The first note that is wanted brings it, and the piece waits for it: nothing sounds on another instrument.
  expect(await played(page)).toEqual(['recording']);
  expect(web.asked).toHaveLength(1);
  expect(web.asked[0]).toMatch(KEPT_AT);
  expect(readFileSync(besideThePlugin(obsidian)).equals(THE_FILE)).toBe(true);
  // What was fetched and where it was put is said, once.
  await expect(page.locator('.notice')).toHaveText([
    'Reprise has fetched the recordings of its piano and keeps them beside the plugin.',
  ]);

  // From then on it is read from there: also when the app was closed, which gives the room of the piano back.
  await obsidian.closeTabs();
  await obsidian.openApp();
  await obsidian.show('song/small-waltz');
  expect(await played(page)).toEqual(['recording']);
  expect(web.asked).toHaveLength(1);
});

test('nothing is played from a file that is not the piano’s own, and the first press that finds the file itself brings the piano', async ({
  obsidian,
}) => {
  const { page, web } = obsidian;
  // Beside the plugin lies the beginning of the file, as after a copy that was broken off.
  const cutShort = THE_FILE.subarray(0, 200_000);
  writeFileSync(besideThePlugin(obsidian), cutShort);
  // And in place of the file comes a page that asks to sign in to a network, as in a hotel.
  web.answer = (url) => (isForThePiano(url) ? '<html>Sign in to this network first</html>' : 404);
  await installEar(page, 'now');
  await obsidian.openApp();
  await obsidian.show('song/small-waltz');

  // The piece is played all the same, on the app's own tones, and it is said why.
  expect(await played(page)).toEqual(['tone']);
  await expect(page.locator('.notice')).toHaveText([
    'Reprise could not fetch the recordings of its piano. Its own plain tones play until there is a connection.',
  ]);
  // Every place that may have the file was asked, once and not with every note, and what came was not kept.
  const asked = web.asked.filter(isForThePiano);
  expect(asked.length).toBeGreaterThan(0);
  for (const url of asked) expect(url).toMatch(KEPT_AT);
  expect(new Set(asked).size).toBe(asked.length);
  expect(readFileSync(besideThePlugin(obsidian)).equals(cutShort)).toBe(true);

  // With no answer at all it is the same, and it is not said a second time.
  web.answer = () => 'silence';
  expect(await played(page)).toEqual(['tone']);
  await expect(page.locator('.notice')).toHaveCount(1);
  expect(readFileSync(besideThePlugin(obsidian)).equals(cutShort)).toBe(true);

  // The first press that finds the file itself brings the piano, and puts the file where the broken one was.
  web.answer = (url) => (isForThePiano(url) ? new Uint8Array(THE_FILE) : 404);
  expect(await played(page)).toEqual(['recording']);
  expect(readFileSync(besideThePlugin(obsidian)).equals(THE_FILE)).toBe(true);
  await expect(
    page.locator('.notice').filter({ hasText: 'has fetched the recordings' }),
  ).toBeVisible();
});

test('a place that keeps another piano is asked once in a sitting: its file is neither played from nor kept, nor fetched again', async ({
  obsidian,
}) => {
  const { page, web } = obsidian;
  rmSync(besideThePlugin(obsidian));
  // A file of the right length in which one note is another: the piano of another version.
  const another = new Uint8Array(THE_FILE);
  another[700_000] = another[700_000]! ^ 1;
  web.answer = (url) => (isForThePiano(url) ? another : 404);
  await installEar(page, 'now');
  await obsidian.openApp();
  await obsidian.show('song/small-waltz');

  expect(await played(page)).toEqual(['tone']);
  const places = web.asked.filter(isForThePiano);
  expect(places.length).toBeGreaterThan(0);
  expect(new Set(places).size).toBe(places.length);
  expect(existsSync(besideThePlugin(obsidian))).toBe(false);

  // It is a lot to fetch for nothing. Whatever is pressed, and whatever those places have by now: they are left alone.
  web.answer = (url) => (isForThePiano(url) ? new Uint8Array(THE_FILE) : 404);
  expect(await played(page)).toEqual(['tone']);
  expect(await played(page)).toEqual(['tone']);
  expect(web.asked.filter(isForThePiano)).toEqual(places);
  expect(existsSync(besideThePlugin(obsidian))).toBe(false);

  // Until the plugin is started anew, as it is with every start of Obsidian.
  await obsidian.closeTabs();
  await obsidian.switchPlugin('off');
  await obsidian.switchPlugin('on');
  await obsidian.openApp();
  await obsidian.show('song/small-waltz');
  expect(await played(page)).toEqual(['recording']);
  expect(web.asked.filter(isForThePiano)).toHaveLength(places.length + 1);
  expect(readFileSync(besideThePlugin(obsidian)).equals(THE_FILE)).toBe(true);
});
