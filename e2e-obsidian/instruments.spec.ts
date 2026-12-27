// The other instruments inside Obsidian. Their recordings do not travel with
// the plugin: each is a file of some hundreds of kilobytes, fetched from where
// the app's code is kept when a piece first needs it, and kept beside the
// plugin from then on.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { drummed, installEar, sounded } from '../e2e/ear';
import { withDrums } from '../src/engine/drums/kit';
import { expect, test } from './obsidian';

const BESIDE = '.obsidian/plugins/reprise';
/** (The choir has a folder of its own.) */
const folderOf = (name: string) => (name === 'choir' ? 'choir' : 'instruments');
const fileOf = (name: string) => readFileSync(`borrowed/${folderOf(name)}/${name}.mp3`);
const listIn = (folder: string) =>
  JSON.parse(readFileSync(`borrowed/${folder}/notes.json`, 'utf8')) as Record<
    string,
    { seconds: number; short?: unknown }
  >;
const LIST = { ...listIn('instruments'), ...listIn('choir') };
/** Whether a sound of so many samples is an instrument's file. (An orchestra's are unpacked at 32,000 a second, the others at 48,000.) */
const isFileOf = (name: string, samples: number) =>
  Math.abs(samples / (LIST[name]!.short ? 32000 : 48000) - LIST[name]!.seconds) < 0.5;
/** Where the app's code is kept: at the state the plugin was built from, or at the newest. */
const KEPT_AT =
  /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/([0-9a-f]{40}|main)\/borrowed\/(instruments\/flute|choir\/choir)\.mp3$/;

// Made up: a flute over somebody who sings, and a piano.
const TRIO = [
  'X:1',
  'T:Made up for three',
  'M:4/4',
  'L:1/4',
  'Q:1/4=120',
  '%%score 1 2 3',
  'K:C',
  'V:1 name="Flöte"',
  'V:2 name="Gesang" clef=bass',
  'V:3 name="Klavier" clef=bass',
  '[V:1] c d e g | a g e c | d e d c | c4 |]',
  '[V:2] C,2 G,2 | F,2 C,2 | G,2 G,,2 | C,4 |]',
  '[V:3] C,,4 | F,,4 | G,,4 | C,,4 |]',
  '',
].join('\n');

test('a piece for a flute and a singer fetches the recordings of the flute and the choir when it is first played, says so once, and plays from them, as a key of the screen does then', async ({
  obsidian,
}) => {
  const { page, web } = obsidian;
  web.answer = (url) => {
    const name = /(?:instruments|choir)\/([a-z]+)\.mp3$/.exec(url)?.[1];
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
  const asked = () => web.asked.filter((url) => url.endsWith('.mp3'));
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
          for (const name of ['flute', 'choir'])
            if (strokes.some((one) => isFileOf(name, one.samples))) heard.add(name);
          return [...heard].sort();
        },
        { timeout: 15_000 },
      )
      .toEqual(['choir', 'flute']);
  };
  await sounded(page);
  await button.click();
  await expect(button).toHaveText('Stop');
  await bothSound();
  await button.click();
  expect(asked()).toHaveLength(2);
  for (const url of asked()) expect(url).toMatch(KEPT_AT);
  for (const name of ['flute', 'choir'])
    expect(
      readFileSync(join(obsidian.vault, BESIDE, `instrument-${name}.mp3`)).equals(fileOf(name)),
    ).toBe(true);
  // What was fetched and where it was put is said in one notice for both.
  await expect(page.locator('.notice')).toHaveText([
    /^Reprise has fetched the recordings of the (flute and the choir|choir and the flute) and keeps them beside the plugin\.$/,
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

// Made up: a tune over a kick on one and three and a snare on two and four.
const BEATEN = withDrums(
  ['X:1', 'T:Made up with drums', 'M:4/4', 'L:1/4', 'Q:1/4=120', 'K:C'].join('\n') +
    '\nc d e g | a g e c | d e d c | c4 |]\n',
  Array<{ at: number; key: number; loud: number }[]>(4).fill(
    [36, 38, 36, 38].map((key, beat) => ({ at: beat * 20160, key, loud: 100 })),
  ),
);

test('the drums of a song are fetched like an instrument: without a connection the song plays without them and says so, and with one they are fetched once and kept', async ({
  obsidian,
}) => {
  const { page, web } = obsidian;
  let isConnected = false;
  web.answer = (url) =>
    isConnected && /instruments\/drums\.mp3$/.test(url) ? new Uint8Array(fileOf('drums')) : 404;
  await installEar(page, 'now');
  await obsidian.openApp();
  await obsidian.show('add');
  await page
    .getByTestId('song-file')
    .setInputFiles({ name: 'beaten.abc', mimeType: 'text/plain', buffer: Buffer.from(BEATEN) });
  const button = page.getByTestId('offer-hear');
  await expect(page.getByTestId('offer-players')).toContainText('the piano and the drums');
  const asked = () => web.asked.filter((url) => url.includes('/instruments/'));
  const kept = () =>
    readdirSync(join(obsidian.vault, BESIDE)).filter((name) => name.includes('drums'));

  /** Plays it until its tune is heard, and says how many notes and strokes went to the sound card. */
  const hear = async () => {
    const all = { tones: 0, strokes: 0 };
    const take = async () => {
      const heard = await sounded(page);
      all.tones += heard.tones.length;
      all.strokes += drummed(heard).length;
      return all.tones;
    };
    await sounded(page);
    await button.click();
    await expect(button).toHaveText('Stop');
    await expect.poll(take, { timeout: 15_000 }).toBeGreaterThan(0);
    await page.waitForTimeout(400);
    await take();
    await button.click();
    await expect(button).not.toHaveText('Stop');
    return all;
  };

  // No connection: the tune plays, the drums are silent, and one notice says why.
  expect((await hear()).strokes).toBe(0);
  await expect(page.locator('.notice')).toHaveText([
    /^Reprise could not fetch the recordings of the drums\. A song plays without them until there is a connection\.$/,
  ]);
  expect(kept()).toEqual([]);

  // With one they are fetched when the song is played again, and kept beside the plugin.
  isConnected = true;
  expect((await hear()).strokes).toBeGreaterThan(0);
  expect(kept()).toEqual(['instrument-drums.mp3']);
  expect(
    readFileSync(join(obsidian.vault, BESIDE, 'instrument-drums.mp3')).equals(fileOf('drums')),
  ).toBe(true);
  await expect(page.locator('.notice').filter({ hasText: 'has fetched' })).toHaveText(
    /^Reprise has fetched the recordings of the drums and keeps them beside the plugin\.$/,
  );
  // From then on they are read from there.
  const before = asked().length;
  expect((await hear()).strokes).toBeGreaterThan(0);
  expect(asked()).toHaveLength(before);
});

test('the instruments of a beat are fetched once, when it is first heard, and kept beside the plugin', async ({
  obsidian,
}) => {
  const { page, web } = obsidian;
  let isConnected = false;
  const parts = readdirSync('borrowed/beats').filter((name) => /^skip-the-one-.*mp3$/.test(name));
  web.answer = (url) => {
    const name = /borrowed\/beats\/([a-z-]+\.mp3)$/.exec(url)?.[1];
    return isConnected && name ? new Uint8Array(readFileSync(`borrowed/beats/${name}`)) : 404;
  };
  await installEar(page, 'now');
  await obsidian.openApp();
  await obsidian.show('beat/skip-the-one');
  const button = page.getByTestId('play-round');
  await expect(button).toBeVisible();
  const asked = () => web.asked.filter((url) => url.includes('/beats/'));
  // Looking at the page fetches nothing.
  expect(asked()).toEqual([]);

  // No connection: nothing plays, and the page and one notice say why.
  await button.click();
  await expect(page.getByTestId('sounds-line')).toContainText('could not be fetched');
  await expect(page.locator('.notice')).toHaveText([
    /^Reprise could not fetch the beat “Skip the one”\. It plays once there is a connection\.$/,
  ]);
  expect((await sounded(page)).rounds).toEqual([]);

  // With one all of it is fetched, kept beside the plugin, and played as it was recorded.
  isConnected = true;
  const rounds = async () =>
    (await sounded(page)).rounds.filter(({ until }) => until === Infinity).map(({ rate }) => rate);
  await page.getByTestId('now-pause').click();
  await expect.poll(rounds).toEqual(parts.map(() => 1));
  const kept = (name: string) =>
    readFileSync(join(obsidian.vault, BESIDE, `instrument-beat-${name}`));
  for (const name of parts)
    expect(kept(name).equals(readFileSync(`borrowed/beats/${name}`))).toBe(true);
  await expect(page.locator('.notice').filter({ hasText: 'has fetched' })).toHaveText(
    /^Reprise has fetched the beat “Skip the one” and keeps it beside the plugin\.$/,
  );
  // From then on it is read from there.
  const before = asked().length;
  await page.getByTestId('now-stop').click();
  await button.click();
  await expect.poll(rounds).toHaveLength(parts.length);
  expect(asked()).toHaveLength(before);
});
