// The drums of a file: they come along when it is added, are heard with its
// notes on a kit of recorded drums, rest when the learner says so, and are
// put right on a grid of steps. The file is made up.

import { expect, test } from '@playwright/test';
import { drumsIn } from '../src/engine/drums/kit';
import type { SongRecord } from '../src/engine/songs/library';
import { meta, midiFile, track, type Happening } from '../tests/helpers/midi';
import { drummed, installEar, sounded } from './ear';
import { openFresh, storedDocs } from './helpers';

const BEAT = 480;
const on = (at: number, midi: number, channel = 0, force = 80): Happening => ({
  at,
  bytes: [0x90 | channel, midi, force],
  rank: 2,
});
const off = (at: number, midi: number, channel = 0): Happening => ({
  at,
  bytes: [0x80 | channel, midi, 0],
  rank: 1,
});
const struck = (at: number, key: number, force: number) => [
  on(at, key, 9, force),
  off(at + 60, key, 9),
];
/**
 * Five bars at 120 beats a minute. The drums play all five: a kick on one and three, the snare on
 * two and four, the closed hi-hat on every half beat. The tune comes in a bar later, a whole note
 * to a bar.
 */
const FILE = Buffer.from(
  midiFile([
    track([
      { at: 0, bytes: meta(0x51, [0x07, 0xa1, 0x20]) },
      ...[60, 62, 64, 65].flatMap((key, b) => [
        on((b + 1) * 4 * BEAT, key),
        off((b + 2) * 4 * BEAT, key),
      ]),
    ]),
    track(
      [0, 1, 2, 3, 4].flatMap((bar) => [
        ...struck(bar * 4 * BEAT, 36, 100),
        ...struck((bar * 4 + 1) * BEAT, 38, 100),
        ...struck((bar * 4 + 2) * BEAT, 36, 100),
        ...struck((bar * 4 + 3) * BEAT, 38, 100),
        ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap((half) =>
          struck(bar * 4 * BEAT + (half * BEAT) / 2, 42, 80),
        ),
      ]),
    ),
  ]),
);

/** When each stroke on one drum came, in half beats after the first stroke of all. */
const halves = (all: { sound: string; at: number }[], drum: RegExp) =>
  all
    .filter(({ sound }) => drum.test(sound))
    .map(({ at }) => Math.round(((at - all[0]!.at) / 0.25) * 100) / 100);

test('the drums of a file come along, are heard with its notes, rest when told to, and are put right on a grid', async ({
  page,
}) => {
  await installEar(page);
  await openFresh(page);
  await page.goto('./#/add');
  await page
    .getByTestId('song-file')
    .setInputFiles({ name: 'With drums.mid', mimeType: 'audio/midi', buffer: FILE });

  // Before it is added: what its drums are, and that they will be heard.
  await expect(page.getByTestId('drums-about')).toHaveText(
    '60 strokes: kick, snare and closed hi-hat',
  );
  await expect(page.getByTestId('offer-players')).toContainText('the piano and the drums');
  await expect(page.getByTestId('comes-drums')).toBeChecked();
  await sounded(page);
  await page.getByTestId('hear-drums').click();
  await page.waitForTimeout(1600);
  const alone = await sounded(page);
  await page.getByTestId('hear-drums').click();
  expect(alone.tones).toEqual([]);
  expect(halves(drummed(alone), /^kick/).slice(0, 2)).toEqual([0, 4]);
  expect(halves(drummed(alone), /^snare/).slice(0, 2)).toEqual([2, 6]);
  expect(halves(drummed(alone), /^hat/).slice(0, 5)).toEqual([0, 1, 2, 3, 4]);

  // Added, the song keeps them in its text, and its page says who plays.
  await page.getByTestId('add-practise').click();
  await expect(page.getByTestId('song')).toBeVisible();
  const [kept] = (await storedDocs(page, 'song')).map((row) => row.data as SongRecord);
  expect(drumsIn(kept!.abc).map((bar) => bar?.length)).toEqual([12, 12, 12, 12, 12]);
  await expect(page.getByTestId('song-players')).toHaveText('Played by the piano and the drums.');
  await expect(page.getByTestId('song-part-0')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('song-drums')).toHaveAttribute('aria-pressed', 'true');

  /** Plays the song for a while and says what was handed to the sound card. */
  const hear = async (ms: number) => {
    await sounded(page);
    await page.getByTestId('play-song').click();
    await expect(page.getByTestId('play-song')).toHaveText('Stop');
    await page.waitForTimeout(ms);
    const heard = await sounded(page);
    await page.getByTestId('play-song').click();
    return heard;
  };
  // It begins with its drums, and the tune comes in a bar later: two seconds at this speed.
  const both = await hear(1500);
  const [first] = drummed(both);
  // (A piece as short as this one is handed over whole.)
  expect(both.tones.map(({ midi }) => midi)).toEqual([60, 62, 64, 65]);
  expect(drummed(both)).toHaveLength(60);
  expect(both.tones[0]!.at - first!.at).toBeGreaterThan(1.97);
  expect(both.tones[0]!.at - first!.at).toBeLessThan(2.03);

  // The drums rest: the tune begins at once, and nothing is struck. That is kept with the song.
  await page.getByTestId('song-drums').click();
  await expect(page.getByTestId('song-drums')).toHaveAttribute('aria-pressed', 'false');
  const without = await hear(700);
  expect(drummed(without)).toEqual([]);
  expect(without.tones.map(({ midi }) => midi)).toEqual([60, 62, 64, 65]);
  await page.reload();
  await expect(page.getByTestId('song-drums')).toHaveAttribute('aria-pressed', 'false');

  // The tune rests and the drums play: what a learner does who plays the tune.
  await page.getByTestId('song-drums').click();
  await page.getByTestId('song-part-0').click();
  await expect(page.getByTestId('song-part-0')).toHaveAttribute('aria-pressed', 'false');
  const minusOne = await hear(700);
  expect(minusOne.tones).toEqual([]);
  expect(drummed(minusOne)).toHaveLength(60);
  await page.getByTestId('song-part-0').click();

  // On the grid a bar is sixteen steps. A kick is put on the second beat, here and in the four bars like it.
  await page.getByTestId('change-drums').click();
  await expect(page.getByTestId('drum-grid')).toBeVisible();
  await expect(page.getByTestId('drum-bar-name')).toHaveText('Bar 1 of 5');
  await expect(page.getByTestId('drum-table')).toHaveAttribute('data-steps', '16');
  await expect(page.getByTestId('drum-step-36-0')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('drum-step-36-4')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('drum-alike')).toBeChecked();
  await page.getByTestId('drum-step-36-4').click();
  await expect(page.getByTestId('drum-step-36-4')).toHaveAttribute('data-loud', '100');
  await sounded(page);
  await page.getByTestId('drum-hear-bar').click();
  await page.waitForTimeout(1300);
  const bar = await sounded(page);
  expect(halves(drummed(bar), /^kick/)).toEqual([0, 2, 4]);
  await page.getByTestId('drum-save').click();
  await expect(page.getByTestId('drum-saved')).toBeVisible();
  const [changed] = (await storedDocs(page, 'song')).map((row) => row.data as SongRecord);
  expect(
    drumsIn(changed!.abc).map((hits) =>
      hits!.filter(({ key }) => key === 36).map(({ at }) => at / 20160),
    ),
  ).toEqual(Array(5).fill([0, 1, 2]));
  // And the song plays them so.
  await page.getByTestId('drum-back').click();
  await expect(page.getByTestId('song')).toBeVisible();
  const after = await hear(1500);
  expect(halves(drummed(after), /^kick/).slice(0, 3)).toEqual([0, 2, 4]);
});
