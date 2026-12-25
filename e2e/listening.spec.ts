// The app's own ear in the Listening lab: it hears a record beside the learner,
// or a whole side by itself, or reads a sound file, and measures what it
// heard. The records are invented (tests/helpers/records.ts), so what the app
// ought to find is known. How often it is right is measured without a page
// (tests/sound.test.ts and TESTLOG.md); here is what the learner sees of it,
// and what is kept.

import { expect, test, type Page } from '@playwright/test';
import type { TrackVerdicts } from '../src/engine/listen/verdicts';
import { choose, openFresh, storedDocs, withDocs } from './helpers';
import {
  asText,
  clips,
  groove,
  installPlayer,
  joined,
  play,
  pressed,
  PRESSED,
  shelved,
  wavOf,
} from './records';
import { audioNow, installRoom } from './room';

const TITLES = ['First Pretend Song', 'Second Pretend Song', 'Third Pretend Song'];

const verdicts = async (page: Page) =>
  (await storedDocs(page, 'verdict')).map((doc) => doc.data as TrackVerdicts);

/** The beat, or the one twice or half as fast: which of them is the beat is a matter of opinion. */
const isBeat = (heard: number | undefined, bpm: number) =>
  heard !== undefined && [0.5, 1, 2].some((x) => Math.abs(heard / (bpm * x) - 1) < 0.04);

/** Nothing the app measured stands anywhere on the page. */
async function expectNoNumbers(page: Page): Promise<void> {
  await expect(page.getByTestId('heard-card')).toHaveCount(0);
  expect(await page.locator('main').innerText()).not.toMatch(/\d+ (beats a minute|Hz|a second)/);
}

const mmss = (text: string) => {
  const [minutes, seconds] = text.split(':').map(Number) as [number, number];
  return minutes * 60 + seconds;
};

test('a whole side: it finds the songs, shows their lengths, and measures each', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await installPlayer(page);
  await openFresh(page);
  await withDocs(page, shelved('liked', TITLES));
  await page.goto('./#/listen');
  await page.getByTestId('sides').locator('summary').click();
  await expect(page.getByTestId('side-1A')).toContainText('Pretend Record 1. 3 songs.');
  await page.getByTestId('side-1A').click();
  await expect(page.getByTestId('listen-side')).toHaveAttribute('data-phase', 'ready');
  await expect(page.getByTestId('side-fresh')).toHaveCount(0);
  await expect(page.getByTestId('side-ready')).toContainText('finds the 3 songs');

  const songs = [
    { seed: 11, bpm: 84, pc: 5, seconds: 62 },
    { seed: 12, bpm: 126, pc: 10, seconds: 78 },
    { seed: 13, bpm: 100, pc: 2, seconds: 70 },
  ];
  // Pressed before the app begins to listen: that takes a few seconds, and the app would hear them as silence.
  const whole = joined([
    groove(5, 1),
    ...songs.flatMap(({ seed, seconds, bpm, pc }, i) => [
      pressed(seed, seconds, { bpm, pc, mode: 'major', drums: 'beat', chords: 'strum' }),
      groove(4, i + 2),
    ]),
  ]);
  await page.getByTestId('side-start').click();
  await expect(page.getByTestId('listen-side')).toHaveAttribute('data-phase', 'running');
  await play(page, whole);
  await expect(page.getByTestId('along-state')).toHaveText('The app is listening.');
  await page.getByTestId('side-ended').click();

  await expect(page.getByTestId('side-check')).toBeVisible();
  const rows = await page
    .getByTestId('side-song')
    .evaluateAll((all) =>
      all.map((row) => [...row.querySelectorAll('td')].map((cell) => cell.textContent)),
    );
  let at = 5;
  for (const [i, { seconds }] of songs.entries()) {
    const [title, begun, length] = rows[i] as [string, string, string];
    expect(title).toBe(TITLES[i]);
    expect(Math.abs(mmss(begun) - at), `${title} began at ${begun}`).toBeLessThanOrEqual(2);
    expect(Math.abs(mmss(length) - seconds), `${title} lasted ${length}`).toBeLessThanOrEqual(3);
    at += seconds + 4;
  }
  // Nothing is kept before the learner has said that this looks right.
  expect(await verdicts(page)).toEqual([]);

  await page.getByTestId('side-keep').click();
  await expect(page.getByTestId('side-saved')).toContainText('3 songs measured');
  const kept = await verdicts(page);
  expect(kept.map((track) => track.key).sort()).toEqual(['1A1', '1A2', '1A3']);
  for (const [i, { bpm }] of songs.entries()) {
    const [listening, ...more] = kept.find((track) => track.key === `1A${i + 1}`)!.listenings;
    expect(more).toEqual([]);
    expect(listening).toMatchObject({ gut: null, final: null, heard: { by: 'mic' } });
    const { opening, whole } = listening!.heard!;
    expect(isBeat(whole?.tempo?.bpm, bpm), `${bpm}: ${whole?.tempo?.bpm}`).toBe(true);
    expect(opening!.seconds).toBeCloseTo(15, 0);
  }
  // The sound itself is gone, as nobody has asked for it.
  expect(await clips(page)).toEqual([]);

  // The list knows that they are measured, and counts no verdict for it.
  await page.getByRole('link', { name: 'Back to the list' }).click();
  await expect(page.getByTestId('no-verdicts')).toBeVisible();
  for (const title of TITLES)
    await expect(page.getByRole('listitem').filter({ hasText: title }).last()).toContainText(
      'Measured.',
    );
  await page.getByTestId('sides').locator('summary').click();
  await expect(page.getByTestId('side-1A')).toContainText('3 songs, all measured.');
  // Each song's own page has the numbers, since the list came with a verdict on it.
  await page.goto('./#/listen/1A2');
  await expect(page.getByTestId('heard-card')).toBeVisible();
});

test('a side stops by itself once nothing more comes', async ({ page }) => {
  test.setTimeout(120_000);
  await page.clock.install();
  await installPlayer(page);
  await openFresh(page);
  await withDocs(page, shelved('not_liked', TITLES.slice(0, 2)));
  await page.goto('./#/listen/side/1A');
  await page.getByTestId('side-start').click();
  const told = { drums: 'beat', bpm: 110 } as const;
  await play(
    page,
    joined([groove(3), pressed(21, 55, told), groove(3, 2), pressed(22, 58, told), groove(30, 3)]),
  );
  await page.clock.runFor(50_000);
  // Half a minute of quiet can be a slow passage. The app waits a little longer.
  await expect(page.getByTestId('listen-side')).toHaveAttribute('data-phase', 'running');
  await play(page, groove(15, 4));
  await page.clock.runFor(3000);
  await expect(page.getByTestId('listen-side')).toHaveAttribute('data-phase', 'check');
  await expect(page.getByTestId('side-song')).toHaveCount(2);

  // Thrown away is thrown away.
  await page.getByTestId('side-drop').click();
  await expect(page.getByTestId('listen-side')).toHaveAttribute('data-phase', 'ready');
  expect(await verdicts(page)).toEqual([]);
});

test('songs that nobody has judged are named first, so that no first impression is lost', async ({
  page,
}) => {
  await installPlayer(page);
  await openFresh(page);
  const [a, b, c] = shelved('unheard', TITLES);
  await withDocs(page, [
    a!,
    { ...b!, data: { ...b!.data, label: 'liked' } },
    c!,
    {
      // This one was unheard when the list was made, and has been judged since.
      kind: 'verdict',
      id: '1A3',
      data: {
        key: '1A3',
        title: TITLES[2],
        artist: 'The Lamps',
        source: 'vinyl',
        listenings: [
          { at: 1, gut: 'like', sureness: 3, final: 'liked', instruments: [], note: '' },
        ],
      },
    },
  ]);
  await page.goto('./#/listen/side/1A');
  await expect(page.getByTestId('side-fresh')).toContainText(
    'You have not judged 1 song of this side yet: First Pretend Song.',
  );
  await expect(page.getByTestId('side-start')).toHaveText('Listen all the same');
  await page.goto('./#/listen/side/9Z');
  await expect(page.getByTestId('side-missing')).toBeVisible();
});

test('two songs that run into each other: the app says that it is lost, and keeps nothing', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installPlayer(page);
  await openFresh(page);
  await withDocs(page, shelved('liked', TITLES.slice(0, 2)));
  await page.goto('./#/listen/side/1A');
  await page.getByTestId('side-start').click();
  await play(
    page,
    joined([groove(3), pressed(31, 100, { drums: 'beat', chords: 'pad' }), groove(6, 2)]),
  );
  await page.getByTestId('side-ended').click();
  await expect(page.getByTestId('side-lost')).toContainText(
    'It was looking for 2 songs with a second or two of quiet between them.',
  );
  expect(await verdicts(page)).toEqual([]);
  // The way to try again is on the same page.
  await page.getByTestId('side-start').click();
  await expect(page.getByTestId('listen-side')).toHaveAttribute('data-phase', 'running');
});

test('one song: no number is shown before the verdict, and all of them after it', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installPlayer(page);
  await openFresh(page);
  await choose(page, { listenAlong: true });
  await withDocs(page, shelved('unheard', TITLES.slice(0, 1)));
  await page.goto('./#/listen/1A1');
  await expect(page.getByTestId('along-switch')).toBeChecked();
  await page.getByTestId('along-mic').click();
  await expect(page.getByTestId('along-level')).toBeVisible();
  await expectNoNumbers(page);
  await page.getByTestId('listen-start').click();
  await expect(page.getByTestId('along-state')).toHaveText(
    'The app is waiting for the microphone.',
  );
  await play(
    page,
    joined([
      pressed(41, 80, { bpm: 92, pc: 7, mode: 'major', drums: 'beat', chords: 'strum' }),
      groove(2),
    ]),
  );
  await expect(page.getByTestId('along-state')).toHaveText('The app is listening along.');
  await expectNoNumbers(page);
  await page.getByTestId('song-ended').click();
  await expect(page.getByTestId('final-prompt')).toBeVisible();
  await expectNoNumbers(page);
  await page.getByTestId('final-not').click();

  const heard = page.getByTestId('heard-card');
  await expect(heard).toBeVisible();
  const [track] = await verdicts(page);
  expect(track!.listenings).toHaveLength(1);
  const { opening, whole } = track!.listenings[0]!.heard!;
  expect(track!.listenings[0]!.final).toBe('not_liked');
  expect(isBeat(opening!.tempo?.bpm, 92)).toBe(true);
  expect(isBeat(whole!.tempo?.bpm, 92)).toBe(true);
  expect(Math.abs(whole!.seconds - 80)).toBeLessThan(3);
  await expect(heard).toContainText(`${Math.round(whole!.tempo!.bpm)}`);

  // On the next visit the numbers are there, because the verdict is.
  await page.getByTestId('listen-back').click();
  await expect(page.getByTestId('listen')).toBeVisible();
  await page.goto('./#/listen/1A1');
  await expect(page.getByTestId('listen-track')).toHaveAttribute('data-phase', 'ready');
  await expect(page.getByTestId('heard-card')).toBeVisible();
});

test('one song in real time, through the air of a pretend room', async ({ page }) => {
  test.setTimeout(90_000);
  await installRoom(page, { gain: 0.5 });
  await openFresh(page);
  await choose(page, { listenAlong: true });
  await page.goto('./#/listen/x-made-up/A%20Made-up%20Song/Nobody');
  await page.getByTestId('along-mic').click();
  await expect(page.getByTestId('along-level')).toBeVisible();
  const sound = pressed(51, 24, { bpm: 104, pc: 0, mode: 'major', drums: 'beat', chords: 'strum' });
  const at = (await audioNow(page)) + 0.5;
  await page.evaluate(
    ([text, rate, from]) =>
      (
        window as unknown as { __roomSound: (text: string, rate: number, at: number) => void }
      ).__roomSound(text, rate, from),
    [asText(sound), PRESSED, at] as const,
  );
  await page.waitForTimeout(400);
  await page.getByTestId('listen-start').click();
  await page.getByTestId('gut-like').click({ timeout: 25_000 });
  await page.getByTestId('sure-3').click();
  await page.waitForTimeout(2500);
  await page.getByTestId('song-ended').click();
  await page.getByTestId('final-liked').click();
  await expect(page.getByTestId('heard-card')).toBeVisible();
  const [track] = await verdicts(page);
  const { opening, whole } = track!.listenings[0]!.heard!;
  expect(isBeat(opening!.tempo?.bpm, 104), `${opening!.tempo?.bpm}`).toBe(true);
  expect(opening!.key?.pc).toBe(0);
  // Seventeen seconds are no whole song.
  expect(whole).toBeNull();
});

test('a microphone that is not allowed, or hears nothing, is said to be so', async ({ page }) => {
  await installPlayer(page);
  await openFresh(page);
  await choose(page, { listenAlong: true });
  await page.goto('./#/listen/x-made-up/A%20Made-up%20Song/Nobody');
  // It hears, but there is nothing to hear.
  await page.getByTestId('along-mic').click();
  await expect(page.getByTestId('along-level')).toBeVisible();
  await page.getByTestId('listen-start').click();
  await play(page, new Float32Array(20 * PRESSED));
  await expect(page.getByTestId('along-state')).toContainText('The app hardly hears the record.');
  await page.getByTestId('song-ended').click();
  await page.getByTestId('final-liked').click();
  await expect(page.getByTestId('heard-nothing')).toBeVisible();
  await expect(page.getByTestId('heard-card')).toHaveCount(0);

  // It is not let hear. The song is judged as well without it, and nothing claims to listen.
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException('no', 'NotAllowedError'));
  });
  await page.reload();
  await expect(page.getByTestId('listen-along')).toHaveAttribute('data-mic', 'denied');
  await page.getByTestId('listen-start').click();
  await expect(page.getByTestId('listen-clock')).toBeVisible();
  await expect(page.getByTestId('along-state')).toHaveCount(0);
  await page.getByTestId('song-ended').click();
  await page.getByTestId('final-liked').click();
  await expect(page.getByTestId('listen-saved')).toBeVisible();
  await expect(page.getByTestId('heard-nothing')).toHaveCount(0);
});

test('a sound file is measured without a microphone', async ({ page }) => {
  test.setTimeout(90_000);
  await openFresh(page);
  await withDocs(page, shelved('unheard', TITLES.slice(0, 1)));
  await page.goto('./#/listen/1A1');
  await page.getByTestId('file-card').locator('summary').first().click();
  await expect(page.getByTestId('file-card')).toContainText('Judge the song first');
  const file = page.getByTestId('sound-file');

  // What is not sound, and sound with nothing in it.
  await file.setInputFiles({ name: 'a.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('no') });
  await expect(page.getByTestId('file-said')).toContainText('cannot read the file as sound');
  await file.setInputFiles({
    name: 'quiet.wav',
    mimeType: 'audio/wav',
    buffer: wavOf(new Float32Array(20 * PRESSED)),
  });
  await expect(page.getByTestId('file-said')).toContainText('no music in this file');
  expect(await verdicts(page)).toEqual([]);

  const song = pressed(61, 70, { bpm: 118, pc: 9, mode: 'minor', drums: 'beat', through: 'file' });
  await file.setInputFiles({ name: 'song.wav', mimeType: 'audio/wav', buffer: wavOf(song) });
  await expect(page.getByTestId('file-card').getByTestId('heard-card')).toBeVisible();
  await expect(page.getByTestId('file-said')).toHaveCount(0);
  const [track] = await verdicts(page);
  const { by, opening, whole } = track!.listenings[0]!.heard!;
  expect(by).toBe('file');
  expect(isBeat(whole!.tempo?.bpm, 118), `${whole!.tempo?.bpm}`).toBe(true);
  expect(opening!.seconds).toBeCloseTo(15, 0);
  expect(await clips(page)).toEqual([]);

  // The learner chose to see the numbers now. Coming back, they wait for the verdict again.
  await page.goto('./#/listen');
  await expect(page.getByTestId('listen')).toBeVisible();
  await page.goto('./#/listen/1A1');
  await expect(page.getByTestId('listen-track')).toHaveAttribute('data-phase', 'ready');
  await expectNoNumbers(page);
});

test('a sound file of twenty-one minutes is measured, once it is said to be one song', async ({
  page,
}) => {
  test.setTimeout(150_000);
  await openFresh(page);
  await withDocs(page, shelved('liked', TITLES.slice(0, 1)));
  await page.goto('./#/listen/1A1');
  await page.getByTestId('file-card').locator('summary').first().click();
  // The same minute over and over, 118 beats of it, with a third of the usual samples.
  const minute = pressed(61, 60, {
    bpm: 118,
    pc: 9,
    mode: 'minor',
    drums: 'beat',
    through: 'file',
  });
  const long = new Float32Array(21 * 20 * PRESSED);
  for (let i = 0; i < long.length; i += 1) long[i] = minute[(3 * i) % (60 * PRESSED)]!;
  const buffer = wavOf(long, PRESSED / 3);
  await page
    .getByTestId('sound-file')
    .setInputFiles({ name: 'long.wav', mimeType: 'audio/wav', buffer });
  const asks = page.getByTestId('file-long');
  await expect(asks).toContainText('This file is 21 minutes long.', { timeout: 100_000 });
  await expect(page.getByTestId('file-said')).toHaveCount(0);
  expect((await verdicts(page))[0]?.listenings ?? []).toEqual([]);
  await page.getByTestId('file-one').click();
  await expect(asks).toHaveCount(0);
  await expect(page.getByTestId('file-card').getByTestId('heard-card')).toBeVisible();
  const { by, whole } = (await verdicts(page))[0]!.listenings[0]!.heard!;
  expect(by).toBe('file');
  expect(isBeat(whole!.tempo?.bpm, 118), `${whole!.tempo?.bpm}`).toBe(true);
});
