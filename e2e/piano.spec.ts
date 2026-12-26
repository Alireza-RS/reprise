import { statSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { readAbc } from '../src/engine/score/abc';
import { sounding } from '../src/engine/score/sheet';
import { installEar, sounded } from './ear';
import { begins, hz, levelAt, loudest, struckIn } from './hearing';
import { openFresh } from './helpers';
import { installRoom, recordedSamples, recordStart, type Recording } from './room';

// These tests hear what comes out of the loudspeakers, sample by sample, and
// hold it against the page of music: is it a piano, is it in tune, and is
// everything there that is printed? A test that only asks which notes the app
// meant to play cannot tell that.

/** How many hundredths of a key the strongest vibration near a pitch lies beside it. */
function centsBeside(recording: Recording, at: number, seconds: number, pitch: number): number {
  const level = (cents: number) => levelAt(recording, at, seconds, pitch * 2 ** (cents / 1200));
  let best = 0;
  for (let cents = -60; cents <= 60; cents += 6) if (level(cents) > level(best)) best = cents;
  const [a, b, c] = [level(best - 6), level(best), level(best + 6)];
  return best + (3 * (a - c)) / (a - 2 * b + c);
}

const abc = (head: string, body: string) => `X:1\nT:Listen\n${head}\n${body}\n`;

/** Opens a page of music as somebody would who has its file, and keeps so many seconds of what is heard. */
async function hear(page: Page, text: string, seconds: number): Promise<Recording> {
  await page.goto('./#/add');
  await page
    .getByTestId('song-file')
    .setInputFiles({ name: 'a.abc', mimeType: 'text/plain', buffer: Buffer.from(text) });
  const button = page.getByTestId('offer-hear');
  // Once for nothing: a recorder can only be put on something that sounds.
  await button.click();
  await expect(button).toHaveText('Stop');
  await button.click();
  await page.waitForTimeout(1600);
  await recordStart(page);
  await button.click();
  await page.waitForTimeout(seconds * 1000);
  const recording = await recordedSamples(page);
  await button.click();
  return recording;
}

test('every part of the keyboard is a piano, and in tune', async ({ page }) => {
  test.setTimeout(60_000);
  await installRoom(page, { gain: 0 });
  await installEar(page);
  await openFresh(page);
  // From one end to the other, and at each of the three distances from a key that was recorded.
  const keys = [
    33, 38, 43, 48, 51, 55, 57, 59, 60, 62, 64, 65, 67, 69, 71, 72, 76, 79, 83, 86, 89, 94,
  ];
  const names = ['C', '^C', 'D', '^D', 'E', 'F', '^F', 'G', '^G', 'A', '^A', 'B'];
  const written = (key: number) => {
    const octave = Math.floor(key / 12) - 5;
    return `${names[key % 12]}${octave < 0 ? ','.repeat(-octave) : "'".repeat(octave)}`;
  };
  const text = abc(
    'M:2/4\nL:1/4\nQ:1/4=100\nK:C',
    // The last bars are played more and more slowly, so there are some more of them.
    `${[...keys, 60, 60, 60].map((key) => `${written(key)} z`).join(' | ')} |]`,
  );
  const recording = await hear(page, text, keys.length * 1.2 + 0.8);
  const start = begins(recording);
  const far: string[] = [];
  let [first, late] = [0, 0];
  for (const [i, key] of keys.entries()) {
    const at = start + i * 1.2;
    // A note is as high as the strongest of its first tones says: in some strings the very first is weak.
    const [, times] = [1, 2, 3]
      .map((n) => [levelAt(recording, at + 0.05, 0.5, n * hz(key)), n] as const)
      .reduce((most, one) => (one[0] > most[0] ? one : most));
    const cents = centsBeside(recording, at + 0.05, 0.5, times * hz(key));
    if (Math.abs(cents) > 6) far.push(`${key}: ${cents.toFixed(1)}`);
    // A string that was struck: many tones above its first one, and all of it dies away.
    const early = levelAt(recording, at + 0.03, 0.15, times * hz(key));
    const over = [1, 2, 3, 4]
      .filter((n) => n !== times)
      .map((n) => levelAt(recording, at + 0.03, 0.15, n * hz(key)));
    expect(early, `${key} sounds`).toBeGreaterThan(0.004);
    if (key < 74) expect(Math.max(...over) / early, `${key} is a string`).toBeGreaterThan(0.08);
    first += early;
    late += levelAt(recording, at + 0.4, 0.15, times * hz(key));
    // The key comes up after half a second, and its damper falls on the string.
    const after = levelAt(recording, at + 0.98, 0.15, times * hz(key));
    if (key < 88) expect(after / early, `${key} is damped`).toBeLessThan(0.12);
  }
  expect(far).toEqual([]);
  expect(late).toBeLessThan(0.75 * first);
  expect(loudest(recording)).toBeGreaterThan(0.1);
  expect(loudest(recording)).toBeLessThan(0.9);
  // And it was the recordings of a real one that were played: the app's own tones are in tune as well.
  const kinds = await page.evaluate(() =>
    (window as unknown as { __sources: { type: string }[] }).__sources.map((s) => s.type),
  );
  expect(kinds.length).toBeGreaterThanOrEqual(keys.length);
  expect(new Set(kinds)).toEqual(new Set(['recording']));
});

test('a piece for two hands is heard whole: every key that is printed, when it is due, and no other', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await installRoom(page, { gain: 0 });
  await openFresh(page);
  const text = abc(
    '%%score {1 2}\nM:3/4\nL:1/8\nQ:1/4=90\nK:Eb\nV:1\nV:2 clef=bass',
    [
      '[V:1] g3 f e2 | [Bg]4 a2 | [ce]3 d c2 | B6 | e2 g2 b2 | a4 f2 | [Bd]6 | [Ge]6 |]',
      '[V:2] E,2 [G,B,]4 | E,2 [B,E]4 | A,,2 [E,A,]4 | B,,2 [F,B,]4 | E,,2 [E,G,]4 | F,,2 [C,F,]4 | B,,2 [F,A,]4 | [E,,E,]6 |]',
    ].join('\n'),
  );
  const pace = 60 / 90;
  const recording = await hear(page, text, 24 * pace + 2.5);
  // Loud enough to be heard, and never so loud that it breaks up.
  expect(loudest(recording)).toBeGreaterThan(0.2);
  expect(loudest(recording)).toBeLessThan(0.98);
  // It slows down in the last bars, so those before are looked at. The pedal is changed with every bar.
  const { moments, struck } = struckIn(recording, sounding(readAbc(text)), pace, {
    until: 18,
    rings: 3.1,
  });
  expect(moments).toBeGreaterThan(14);
  expect(struck).toBeGreaterThan(9);
});

test('the button says so for as long as a piece is played, and no longer', async ({ page }) => {
  await installRoom(page, { gain: 0 });
  await openFresh(page);
  await page.goto('./#/add');
  await page.getByTestId('song-file').setInputFiles({
    name: 'a.abc',
    mimeType: 'text/plain',
    buffer: Buffer.from(abc('M:4/4\nL:1/4\nQ:1/4=150\nK:C', 'c d e f | g4 |]')),
  });
  const button = page.getByTestId('offer-hear');
  await button.click();
  const begun = Date.now();
  await page.waitForTimeout(1300);
  await expect(button).toHaveText('Stop');
  await expect(button).toHaveText('Hear it');
  // Five strokes, of which the last ones come a little later than they are due, and the last bar.
  expect(Date.now() - begun).toBeGreaterThan(1900);
  expect(Date.now() - begun).toBeLessThan(7000);
});

test('the recordings are one file beside the page: nobody else is asked for it, and it is there with no connection', async ({
  page,
  context,
  baseURL,
}) => {
  await installRoom(page, { gain: 0 });
  await installEar(page);
  const asked: string[] = [];
  const files: { url: string; status: number; bytes: number }[] = [];
  page.on('request', (request) => asked.push(request.url()));
  page.on('response', async (response) => {
    if (!/piano/.test(response.url())) return;
    const bytes = (await response.body().catch(() => Buffer.alloc(0))).length;
    files.push({ url: response.url(), status: response.status(), bytes });
  });
  await openFresh(page);
  await page.goto('./#/song/small-waltz');
  // It is fetched without anybody having to press anything, from the page's own address, as it lies in the repository.
  await expect.poll(() => files.length).toBe(1);
  const [file] = files;
  expect(file!.status).toBe(200);
  expect(new URL(file!.url).pathname).toMatch(/^\/reprise\/assets\/piano-[\w-]+\.mp3$/);
  expect(file!.bytes).toBe(statSync('borrowed/piano/piano.mp3').size);
  expect(asked.filter((url) => new URL(url).origin !== new URL(baseURL!).origin)).toEqual([]);

  // The copy of the app that the browser keeps has it too.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await page.getByTestId('play-song').click();
  const types = () =>
    page.evaluate(() =>
      (window as unknown as { __sources: { type: string }[] }).__sources.map((s) => s.type),
    );
  await expect.poll(async () => (await types()).length).toBeGreaterThan(3);
  expect(new Set(await types())).toEqual(new Set(['recording']));
  await page.getByTestId('play-song').click();
  await context.setOffline(false);
});

test.describe('without its recordings', () => {
  // (The copy that a browser keeps of the app would have them.)
  test.use({ serviceWorkers: 'block' });

  test('whoever presses at once hears no bar on another instrument', async ({ page }) => {
    await installRoom(page, { gain: 0 });
    await installEar(page);
    await page.route(/assets\/piano-.*\.mp3/, async (route) => {
      await new Promise((done) => setTimeout(done, 1200));
      return route.continue();
    });
    await openFresh(page);
    await page.goto('./#/song/small-waltz');
    await page.getByTestId('play-song').click();
    const types = () =>
      page.evaluate(() =>
        (window as unknown as { __sources: { type: string }[] }).__sources.map((s) => s.type),
      );
    await expect.poll(async () => (await types()).length).toBeGreaterThan(3);
    expect(new Set(await types())).toEqual(new Set(['recording']));
  });

  test('a piece waits a moment for the piano, and is played without it where it cannot be had', async ({
    page,
  }) => {
    await installRoom(page, { gain: 0 });
    await installEar(page);
    let answer: 'later' | 'never' = 'never';
    let asked = 0;
    await page.route(/assets\/piano-.*\.mp3/, async (route) => {
      asked += 1;
      if (answer === 'never') return route.abort();
      await new Promise((done) => setTimeout(done, 900));
      return route.continue();
    });
    await openFresh(page);
    await page.goto('./#/song/small-waltz');
    // It is asked for without anybody having to press anything.
    await expect.poll(() => asked).toBeGreaterThan(0);
    const types = () =>
      page.evaluate(() => [
        ...new Set(
          (window as unknown as { __sources: { type: string }[] }).__sources.map((s) => s.type),
        ),
      ]);
    await page.getByTestId('play-song').click();
    await expect.poll(async () => (await sounded(page)).tones.length).toBeGreaterThan(5);
    await page.getByTestId('play-song').click();
    await sounded(page);
    // It was asked for when the app was opened and when the piece was begun, and not with every note.
    expect(asked).toBeLessThanOrEqual(2);

    answer = 'later';
    await page.getByTestId('play-song').click();
    // The first press that finds a connection brings it: from the next one on the piano plays.
    await page.waitForTimeout(1500);
    await page.getByTestId('play-song').click();
    await sounded(page);
    await page.getByTestId('play-song').click();
    await expect.poll(types).toEqual(['recording']);
    expect((await sounded(page)).tones.length).toBeGreaterThan(5);
    await page.getByTestId('play-song').click();
  });
});
