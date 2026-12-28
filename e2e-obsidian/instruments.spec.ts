// The other instruments inside Obsidian. Their recordings do not travel with
// the plugin: each is a file of its own, fetched from where the app's code is
// kept when a piece first needs it, and kept in the plugin's folder from then
// on.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { drummed, installEar, sounded } from '../e2e/ear';
import { withDrums } from '../src/engine/drums/kit';
import { expect, test } from './obsidian';

const BESIDE = '.obsidian/plugins/reprise';
const SOUNDS = `${BESIDE}/sounds`;
/** (Those who sing have folders of their own.) */
const folderOf = (name: string) =>
  ['choir', 'singers'].find((folder) => existsSync(`borrowed/${folder}/${name}.flac`)) ??
  'instruments';
const fileOf = (name: string) => readFileSync(`borrowed/${folderOf(name)}/${name}.flac`);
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
  /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/([0-9a-f]{40}|main)\/borrowed\/(instruments\/flute|choir\/choir|singers\/basso)\.flac$/;

// Made up: a flute over somebody who sings, a choir, and a piano.
const FOUR = [
  'X:1',
  'T:Made up for three',
  'M:4/4',
  'L:1/4',
  'Q:1/4=120',
  '%%score 1 2 3 4',
  'K:C',
  'V:1 name="Flöte"',
  'V:2 name="Bass" clef=bass',
  'V:3 name="Chor"',
  'V:4 name="Klavier" clef=bass',
  '[V:1] c d e g | a g e c | d e d c | c4 |]',
  '[V:2] C,2 G,2 | F,2 C,2 | G,2 G,,2 | C,4 |]',
  '[V:3] [CEG]4 | [CFA]4 | [DGB]4 | [CEG]4 |]',
  '[V:4] C,,4 | F,,4 | G,,4 | C,,4 |]',
  '',
].join('\n');

test('a piece for a flute, a singer and a choir fetches the recordings of all three when it is first played, says so once, and plays from them, as a key of the screen does then', async ({
  obsidian,
}) => {
  const { page, web } = obsidian;
  web.answer = (url) => {
    const name = /(?:instruments|choir|singers)\/([a-z]+)\.flac$/.exec(url)?.[1];
    return name ? new Uint8Array(fileOf(name)) : 404;
  };
  await installEar(page, 'now');
  await obsidian.openApp();
  await obsidian.show('bring');
  await page
    .getByTestId('song-file')
    .setInputFiles({ name: 'four.abc', mimeType: 'text/plain', buffer: Buffer.from(FOUR) });
  const button = page.getByTestId('now-pause');
  const stop = page.getByTestId('now-stop');
  await expect(button).toBeVisible();
  const asked = () => web.asked.filter((url) => url.endsWith('.flac'));
  // Looking at a piece fetches nothing.
  await page.waitForTimeout(1500);
  expect(asked()).toEqual([]);

  /**
   * Waits until notes of all three have sounded. The flute is told by the length of its file, the choir
   * by how it was unpacked. (What one person sings is made shortly before it is due, and is as long as
   * it lasts: a half note here.)
   */
  const allSound = async () => {
    const heard = new Set<string>();
    await expect
      .poll(
        async () => {
          const { strokes, rounds } = await sounded(page);
          if (strokes.some(({ samples }) => isFileOf('flute', samples))) heard.add('flute');
          if (rounds.some(({ perSecond }) => perSecond === 48000)) heard.add('choir');
          if (strokes.some(({ samples }) => samples > 0.9 * 44100 && samples < 1.2 * 44100))
            heard.add('singer');
          return [...heard].sort();
        },
        { timeout: 15_000 },
      )
      .toEqual(['choir', 'flute', 'singer']);
  };
  await sounded(page);
  await button.click();
  await expect(button).toHaveAccessibleName('Pause');
  await allSound();
  await stop.click();
  expect(asked()).toHaveLength(3);
  for (const url of asked()) expect(url).toMatch(KEPT_AT);
  for (const name of ['flute', 'choir', 'basso'])
    expect(readFileSync(join(obsidian.vault, SOUNDS, `${name}.flac`)).equals(fileOf(name))).toBe(
      true,
    );
  // What was fetched and where it was put is said in one notice for all of them.
  const notice = page.locator('.notice');
  await expect(notice).toHaveCount(1);
  for (const who of ['the flute', 'the bass', 'the choir', 'keeps them beside the plugin.'])
    await expect(notice).toContainText(who);

  // From then on they are read from there.
  await button.click();
  await allSound();
  await stop.click();
  expect(asked()).toHaveLength(3);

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
  expect(asked()).toHaveLength(3);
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
    isConnected && /instruments\/drums\.flac$/.test(url) ? new Uint8Array(fileOf('drums')) : 404;
  await installEar(page, 'now');
  await obsidian.openApp();
  await obsidian.show('bring');
  await page
    .getByTestId('song-file')
    .setInputFiles({ name: 'beaten.abc', mimeType: 'text/plain', buffer: Buffer.from(BEATEN) });
  const button = page.getByTestId('now-pause');
  const stop = page.getByTestId('now-stop');
  await expect(page.getByTestId('offer-players')).toContainText('the piano and the drums');
  const asked = () => web.asked.filter((url) => url.includes('/instruments/'));
  const kept = () => obsidian.list(SOUNDS).filter((name) => name.includes('drums'));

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
    await expect(button).toHaveAccessibleName('Pause');
    await expect.poll(take, { timeout: 15_000 }).toBeGreaterThan(0);
    await page.waitForTimeout(400);
    await take();
    await stop.click();
    await expect(button).toHaveAccessibleName('Hear it');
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
  expect(kept()).toEqual(['drums.flac']);
  expect(readFileSync(join(obsidian.vault, SOUNDS, 'drums.flac')).equals(fileOf('drums'))).toBe(
    true,
  );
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
  const kept = (name: string) => readFileSync(join(obsidian.vault, SOUNDS, `beat-${name}`));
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

test('what an older version left beside the code is brought over, no old file goes before its new one has come, and one press fetches all', async ({
  obsidian,
}) => {
  test.setTimeout(150_000);
  const { page, web } = obsidian;
  const at = (path: string) => join(obsidian.vault, BESIDE, path);
  const beats = readdirSync('borrowed/beats').filter((name) => name.endsWith('.mp3'));
  // As the folder looked in version 1.22.7: the piano, the instruments that were asked for, a beat, and its owner's own.
  const old = ['flute', 'violins', 'violins-soft', 'choir', 'drums'].map(
    (name) => `instrument-${name}.mp3`,
  );
  const gone = ['instrument-saxophone.mp3', 'instrument-beat-soul-sample.mp3'];
  const own = ['instrument-theremin.mp3', 'my notes.txt', 'data.json'];
  mkdirSync(at(''), { recursive: true });
  for (const name of [...old, ...gone, ...own, 'piano.mp3'])
    writeFileSync(at(name), `Old: ${name}`);
  writeFileSync(at('data.json'), '{"isPinned":true}');
  for (const name of beats.slice(0, 3))
    writeFileSync(at(`instrument-beat-${name}`), readFileSync(`borrowed/beats/${name}`));
  // One of them was cut off on its way.
  writeFileSync(at(`instrument-beat-${beats[3]}`), 'Old: the beginning of a beat');
  const own4 = `instrument-beat-${beats[3]}`;
  const before = readFileSync(at('data.json'), 'utf8');

  let isConnected = false;
  web.answer = (url) => {
    const path = /\/(borrowed\/[a-z]+\/[a-z0-9-]+\.(?:flac|mp3))$/.exec(url)?.[1];
    return isConnected && path && existsSync(path) ? new Uint8Array(readFileSync(path)) : 404;
  };
  await installEar(page, 'now');
  await obsidian.openApp();

  // Without a connection: what is the same today is in the new folder, what the app has no more is gone, the rest waits.
  const code = ['main.js', 'manifest.json', 'parts', 'sounds', 'styles.css'];
  await expect
    .poll(() => obsidian.list(BESIDE))
    .toEqual([...code, ...old, ...own, own4, 'piano.mp3'].sort());
  expect(obsidian.list(SOUNDS)).toEqual(
    [...beats.slice(0, 3).map((name) => `beat-${name}`), 'piano.flac'].sort(),
  );
  expect(web.asked.filter((url) => url.includes('/borrowed/'))).toEqual([]);

  // A piece that needs the flute cannot have it, and nothing is taken away for that.
  await obsidian.show('instruments/flute');
  await expect(page.getByTestId('instruments-missing')).toBeVisible();
  expect(obsidian.list(BESIDE)).toContain('instrument-flute.mp3');

  // With one it comes, and only then its old file goes.
  isConnected = true;
  await page.getByTestId('instruments-again').click();
  await expect(page.getByTestId('instruments-choice')).toHaveAttribute('data-state', 'there');
  await expect.poll(() => obsidian.list(BESIDE)).not.toContain('instrument-flute.mp3');
  expect(readFileSync(at('sounds/flute.flac')).equals(fileOf('flute'))).toBe(true);
  expect(obsidian.list(BESIDE)).toContain('instrument-violins.mp3');

  // Everything at once, from the settings.
  await obsidian.show('settings/sound');
  await expect(page.getByTestId('all-sounds')).toContainText('in the plugin’s folder');
  await page.getByTestId('all-sounds-fetch').click();
  await expect(page.getByTestId('all-sounds-here')).toBeVisible({ timeout: 90_000 });
  const all = ['instruments', 'choir', 'singers', 'piano'].flatMap((folder) =>
    readdirSync(`borrowed/${folder}`).filter((name) => name.endsWith('.flac')),
  );
  const his = readdirSync('borrowed/motamedi').filter((name) => name.endsWith('.mp3'));
  expect(obsidian.list(SOUNDS)).toEqual(
    [
      ...all,
      ...beats.map((name) => `beat-${name}`),
      ...his.map((name) => `motamedi-${name}`),
    ].sort(),
  );
  for (const name of all)
    expect(
      readFileSync(at(`sounds/${name}`)).equals(
        name === 'piano.flac'
          ? readFileSync('borrowed/piano/piano.flac')
          : fileOf(name.replace('.flac', '')),
      ),
    ).toBe(true);
  // Nothing that the plugin had not put there itself was touched, and nothing was said forty times.
  expect(obsidian.list(BESIDE)).toEqual([...code, ...own].sort());
  for (const name of ['instrument-theremin.mp3', 'my notes.txt'])
    expect(readFileSync(at(name), 'utf8')).toBe(`Old: ${name}`);
  expect(readFileSync(at('data.json'), 'utf8')).toBe(before);
  expect(await page.locator('.notice').count()).toBeLessThan(4);
});
