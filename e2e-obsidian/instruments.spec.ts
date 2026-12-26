// The other instruments inside Obsidian. Their recordings do not travel with
// the plugin: each is a file of some hundreds of kilobytes, fetched from where
// the app's code is kept when a piece first needs it, and kept beside the
// plugin from then on.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { installEar, sounded } from '../e2e/ear';
import { expect, test } from './obsidian';

const BESIDE = '.obsidian/plugins/reprise';
const fileOf = (name: string) => readFileSync(`borrowed/instruments/${name}.mp3`);
const LIST = JSON.parse(readFileSync('borrowed/instruments/notes.json', 'utf8')) as Record<
  string,
  { seconds: number }
>;
/** Where the app's code is kept: at the state the plugin was built from, or at the newest. */
const KEPT_AT =
  /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/([0-9a-f]{40}|main)\/borrowed\/instruments\/(flute|cello)\.mp3$/;

// Made up: a flute over a cello and a piano.
const TRIO = [
  'X:1',
  'T:Made up for three',
  'M:4/4',
  'L:1/4',
  'Q:1/4=120',
  '%%score 1 2 3',
  'K:C',
  'V:1 name="Flöte"',
  'V:2 name="Violoncello" clef=bass',
  'V:3 name="Klavier" clef=bass',
  '[V:1] c d e g | a g e c | d e d c | c4 |]',
  '[V:2] C,2 G,2 | F,2 C,2 | G,2 G,,2 | C,4 |]',
  '[V:3] C,,4 | F,,4 | G,,4 | C,,4 |]',
  '',
].join('\n');

test('a piece for a flute and a cello fetches the recordings of the two when it is first played, says so once, and plays from them, as a key of the screen does then', async ({
  obsidian,
}) => {
  const { page, web } = obsidian;
  web.answer = (url) => {
    const name = /instruments\/([a-z]+)\.mp3$/.exec(url)?.[1];
    return name ? new Uint8Array(fileOf(name)) : 404;
  };
  await installEar(page, 'now');
  await obsidian.openApp();
  await obsidian.show('add');
  await page
    .getByTestId('song-file')
    .setInputFiles({ name: 'trio.abc', mimeType: 'text/plain', buffer: Buffer.from(TRIO) });
  const button = page.getByTestId('offer-hear');
  await expect(button).toBeVisible();
  // (Opening "Add a song" looks for a newer list of free pieces, which is another matter.)
  const asked = () => web.asked.filter((url) => url.includes('/instruments/'));
  // Looking at a piece fetches nothing.
  await page.waitForTimeout(1500);
  expect(asked()).toEqual([]);

  /** Waits until notes of both have sounded: which file a note came from is told by the file's length. */
  const bothSound = async () => {
    const heard = new Set<string>();
    await expect
      .poll(
        async () => {
          const { strokes } = await sounded(page);
          for (const name of ['flute', 'cello'])
            if (strokes.some((one) => Math.abs(one.samples / 48000 - LIST[name]!.seconds) < 0.5))
              heard.add(name);
          return [...heard].sort();
        },
        { timeout: 15_000 },
      )
      .toEqual(['cello', 'flute']);
  };
  await sounded(page);
  await button.click();
  await expect(button).toHaveText('Stop');
  await bothSound();
  await button.click();
  expect(asked()).toHaveLength(2);
  for (const url of asked()) expect(url).toMatch(KEPT_AT);
  for (const name of ['flute', 'cello'])
    expect(
      readFileSync(join(obsidian.vault, BESIDE, `instrument-${name}.mp3`)).equals(fileOf(name)),
    ).toBe(true);
  // What was fetched and where it was put is said in one notice for both.
  await expect(page.locator('.notice')).toHaveText([
    /^Reprise has fetched the recordings of the (flute and the cello|cello and the flute) and keeps them beside the plugin\.$/,
  ]);

  // From then on they are read from there.
  await button.click();
  await bothSound();
  await button.click();
  expect(asked()).toHaveLength(2);

  // The same flute under a key of the screen: it is blown for as long as the key is down.
  await obsidian.show('instruments/flute');
  await expect(page.getByTestId('instruments-choice')).toHaveAttribute('data-state', 'there');
  const key = page.getByTestId('key-72');
  await key.scrollIntoViewIfNeeded();
  const box = (await key.boundingBox())!;
  await sounded(page);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.85);
  await page.mouse.down();
  await expect(key).toHaveClass(/sounds/);
  await page.waitForTimeout(600);
  await page.mouse.up();
  await expect(key).not.toHaveClass(/sounds/);
  const blown = await sounded(page);
  expect(blown.tones).toEqual([]);
  expect(blown.rounds).toHaveLength(1);
  expect(blown.rounds[0]!.until - blown.rounds[0]!.at).toBeGreaterThan(0.6);
  expect(asked()).toHaveLength(2);
});
