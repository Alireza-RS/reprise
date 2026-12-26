// A song in separate sound files, one for each instrument: taken in all at
// once, played side by side with a switch for each, and kept with the record.

import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { DATABASE, openFresh, storedDocs } from './helpers';
import { wavOf } from './records';
import { installRoom, recordedSamples, recordedSound, recordStart } from './room';

test.use({ serviceWorkers: 'block' });

/** The parts of one of the app's own beats, under a made-up name: real MP3 files that belong together. */
const PLAYED = { Keys: 'sample', Bass: 'bass', Clap: 'clap', 'Hi-hats': 'hats', Kick: 'kick' };
const [BPM, FIRST, SECONDS] = [73.075, 0.4, 26.92];
const files = Object.entries(PLAYED).map(([name, part]) => ({
  name: `Night_Bus(${name}_Custom_Backing_Track).mp3`,
  mimeType: 'audio/mpeg',
  buffer: readFileSync(`borrowed/beats/soul-sample-${part}.mp3`),
}));

/** The click that they could have been recorded to: the first of every four strokes is higher. */
function click(): Buffer {
  const rate = 22_050;
  const samples = new Float32Array(Math.round(SECONDS * rate));
  for (let beat = 0; FIRST + (beat * 60) / BPM < SECONDS - 0.1; beat += 1)
    for (let i = 0; i < 0.03 * rate; i += 1)
      samples[Math.round((FIRST + (beat * 60) / BPM) * rate) + i] =
        0.5 * Math.sin((2 * Math.PI * (beat % 4 === 0 ? 1600 : 1000) * i) / rate);
  return wavOf(samples, rate);
}

/** All of the files at once, as the browser unpacks them whole: the first channel of their sum. */
async function whole(page: Page, rate: number): Promise<Float32Array> {
  const packed = await page.evaluate(
    async ({ given, hz }) => {
      const all = new Float32Array(9 * hz);
      for (const text of given) {
        const bytes = Uint8Array.from(atob(text), (sign) => sign.charCodeAt(0));
        const sound = await new OfflineAudioContext(2, 1, hz).decodeAudioData(bytes.buffer);
        const one = sound.getChannelData(0);
        for (let i = 0; i < all.length; i += 1) all[i]! += one[i]!;
      }
      let text = '';
      const bytes = new Uint8Array(all.buffer);
      for (let i = 0; i < bytes.length; i += 0x8000)
        text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(text);
    },
    { given: files.map(({ buffer }) => buffer.toString('base64')), hz: rate },
  );
  return new Float32Array(Uint8Array.from(Buffer.from(packed, 'base64')).buffer);
}

/** How many sound files the record holds. */
const held = (page: Page) =>
  page.evaluate(
    (name) =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const all = open.result.transaction('blobs').objectStore('blobs').count();
          all.onsuccess = () => {
            open.result.close();
            resolve(all.result);
          };
        };
      }),
    DATABASE,
  );

test('a song in separate sound files is added in one go, plays in step, has a switch for each, and stays', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await installRoom(page, { gain: 0 });
  // On which moment of the sound card the song would have begun.
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when = 0, offset = 0, ...rest) {
      const w = window as unknown as { __zero?: number };
      w.__zero ??= when - offset;
      start.call(this, when, offset, ...rest);
    };
  });
  await openFresh(page);
  await page.goto('./#/add');
  await page
    .getByTestId('tracks-file')
    .setInputFiles([
      { name: 'Night_Bus(Click_Custom_Backing_Track).wav', mimeType: 'audio/wav', buffer: click() },
      ...files,
    ]);

  // The files say what the song is called and who plays, and the click where its bars are.
  const tracks = page.getByTestId('tracks');
  await expect(tracks).toContainText('Night Bus', { timeout: 30_000 });
  await expect(page.getByTestId('tracks-about')).toContainText(
    'The click among them tells the bars: 73 beats a minute.',
  );
  const row = (name: string) => page.getByTestId('part-rows').getByRole('button', { name });
  await expect(page.locator('[data-testid="part-rows"] [aria-pressed]')).toHaveText([
    'Keys',
    'Bass',
    'Clap',
    'Hi-hats',
    'Kick',
    'Click',
  ]);
  await expect(row('Click')).toHaveAttribute('aria-pressed', 'false');
  await expect(row('Kick')).toHaveAttribute('aria-pressed', 'true');

  // What the loudspeaker gets is the sum of the files, to the sample, also where one piece follows on another.
  await page.getByTestId('play-round').click();
  await expect(page.getByTestId('now-clock')).toContainText('0:01');
  await recordStart(page);
  await page.waitForTimeout(6000);
  const { rate, from, samples } = await recordedSamples(page);
  const zero = await page.evaluate(() => (window as unknown as { __zero: number }).__zero);
  const all = await whole(page, rate);
  const [first, long] = [Math.round((from - zero) * rate), Math.floor(5.5 * rate)];
  // (The recorder needs a moment to begin.)
  const skip = Math.round(0.1 * rate);
  let [both, square] = [0, 0];
  for (let i = skip; i < long; i += 1) {
    both += samples[i]! * all[first + i]!;
    square += all[first + i]! ** 2;
  }
  let most = 0;
  for (let i = skip; i < long; i += 1)
    most = Math.max(most, Math.abs(samples[i]! - (both / square) * all[first + i]!));
  expect(first / rate).toBeLessThan(5.12);
  expect(both / square).toBeGreaterThan(0.2);
  expect(most).toBeLessThan(0.001);

  // Each has a switch that works at once.
  await page.getByTestId('parts-none').click();
  await page.waitForTimeout(300);
  await recordStart(page);
  await page.waitForTimeout(700);
  expect((await recordedSound(page)).peak).toBe(0);
  await row('Kick').click();
  await expect.poll(async () => (await recordedSound(page)).peak).toBeGreaterThan(0.05);
  await page.getByTestId('now-stop').click();

  // It stands among the songs, with its files and its switches, and can be called something else.
  await page.goto('./#/songs');
  await page.reload();
  await page.getByRole('link', { name: 'Night Bus' }).click();
  await expect(row('Kick')).toHaveAttribute('aria-pressed', 'true');
  await expect(row('Keys')).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('track-files').locator('summary').click();
  await page.getByTestId('tracks-title').fill('Slow hands');
  await page.getByTestId('tracks-title').press('Tab');
  await expect(page.locator('h1')).toHaveText('Slow hands');

  // One of the instruments can be had as notes.
  await page.getByTestId('learn-one').getByRole('button', { name: 'Bass' }).click();
  await expect(page.getByTestId('take-name')).toHaveValue('Slow hands, Bass');
  await page.goBack();

  // Removed, it leaves nothing behind.
  expect(await held(page)).toBe(6);
  await page.getByTestId('track-files').locator('summary').click();
  await page.getByTestId('remove-song').click();
  await page.getByTestId('confirm-remove').click();
  await expect(page.getByTestId('songs')).toBeVisible();
  await expect.poll(() => held(page)).toBe(0);
  expect(await storedDocs(page, 'tracks')).toEqual([]);
  expect(errors).toEqual([]);
});
