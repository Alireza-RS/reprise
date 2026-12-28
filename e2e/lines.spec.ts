// A song line by line: said, sung with the band, and sung to a record that only
// the learner hears. A made-up voice sings in a pretend room, at moments worked
// out from the app's own songs.

import { expect, test, type Page } from '@playwright/test';
import { builtInSongs } from '../src/engine/songs/library';
import { lineInTime, linesOf } from '../src/engine/voice/lines';
import { sungAs, type Manner, type SungTone } from '../tests/helpers/voice';
import { openFresh, storedEvents, tapTimed } from './helpers';
import { audioNow, installRoom, roomSing } from './room';
import { startOf, withRange } from './voice';

/** The singer is there so long before the line begins, in seconds: a line may come before the bar line. */
const LEAD = 2;
/** A consonant before every syllable, and its vowel on the beat. */
const IN_TIME: Manner = { apart: () => 70, lateBy: () => -70 };

const songOf = (id: string) => builtInSongs().find((song) => song.id === id)!;
const attempt = (page: Page) => page.getByTestId('line-try');

async function openLine(page: Page, path: string): Promise<void> {
  await page.goto(`./#/line/${path}`);
  const gate = page.getByTestId('gate-start');
  await expect(gate.or(attempt(page))).toBeVisible();
  if (await gate.isVisible()) await gate.click({ timeout: 1500 }).catch(() => {});
  await expect(attempt(page)).toBeVisible();
}

/** The first line of a song as somebody sings it in the key that the page has chosen. */
async function firstLine(page: Page, id: string, manner: Manner, slower = 1) {
  const { score } = songOf(id);
  const { timeline } = lineInTime(score, linesOf(score)[0]!, score.tempoBpm);
  const shift = Number(await attempt(page).getAttribute('data-shift'));
  const beatMs = timeline.beatMs * slower;
  const targets = timeline.onsets.map(({ ms, beats, midi }) => ({
    ms: ms * slower,
    lengthMs: beats * beatMs,
    midi: midi! + shift,
  }));
  const { ms, lengthMs } = targets.at(-1)!;
  const tones: SungTone[] = sungAs(targets, manner, LEAD);
  return { tones, beatMs, beatsPerBar: timeline.beatsPerBar, beats: (ms + lengthMs) / beatMs };
}

/** Sings it when the app has counted in, and gives what the app said of it. */
async function singLine(page: Page, id: string, manner: Manner, press?: string) {
  const { tones } = await firstLine(page, id, manner);
  await roomSing(page, (await startOf(page, press)) - LEAD, tones);
  await expect(attempt(page)).not.toHaveAttribute('data-said', '', { timeout: 20_000 });
  return page.getByTestId('line-said');
}

const lastTry = async (page: Page) =>
  (await storedEvents(page)).filter(({ type }) => type === 'attempt').at(-1)!.data;

test('a line is said on the beat: each syllable is drawn where it came, and the next way follows', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await installRoom(page);
  await openFresh(page);
  await page.goto('./#/song/no-reason-to-be-fast');
  await page.getByTestId('to-lines').click();
  await page.getByTestId('gate-start').click();
  // The third word comes a quarter of a second late.
  const said = await singLine(page, 'no-reason-to-be-fast', {
    ...IN_TIME,
    lateBy: (i) => (i === 2 ? 180 : -70),
  });
  await expect(said).toContainText('Only “the” strayed');
  await expect(page.locator('.line-threads .off title')).toHaveText([/^“the”: 2[2-8]0 ms late$/]);
  expect(await lastTry(page)).toMatchObject({
    skill: 'voice.say',
    correct: true,
    on: 'no-reason-to-be-fast@0',
  });
  await page.getByTestId('hear-self').click();
  await expect(page.getByTestId('hear-self')).toHaveAccessibleName('Stop');
  await page.getByTestId('next').click();
  await expect(page.getByTestId('way-breath')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('way-say')).toHaveText('Say it ✓');
});

test('the band plays only into headphones, and comes to the key in which a line was sung', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installRoom(page, { gain: 0 });
  await openFresh(page);
  await withRange(page);
  await openLine(page, 'no-reason-to-be-fast/1/band');
  const low = await singLine(page, 'no-reason-to-be-fast', { ...IN_TIME, by: -3 });
  await expect(low).toContainText('3 semitones lower than the band plays it');
  await page.getByTestId('move-to-me').click();
  await expect(page.getByTestId('move-to-me')).toHaveText('They have moved');
  const said = await singLine(page, 'no-reason-to-be-fast', IN_TIME, 'next');
  await expect(said).toContainText('Together with the band, and 8 of 8 notes on pitch.');
});

test('where the microphone hears the band, the app says so and offers the click', async ({
  page,
}) => {
  await installRoom(page);
  await openFresh(page);
  await withRange(page);
  await openLine(page, 'no-reason-to-be-fast/1/band');
  await page.getByTestId('start-run').click();
  await expect(page.getByTestId('hears-itself')).toBeVisible();
  await page.getByTestId('with-click').click();
  await expect(page.getByTestId('hears-itself')).toHaveCount(0);
});

test('to a record that the app cannot hear a line is sung by the beat that the learner taps', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await installRoom(page, { gain: 0 });
  await openFresh(page);
  await withRange(page);
  await openLine(page, 'morning-round/1/late');
  await page.getByTestId('with-record').click();
  // The record is a tenth slower than the page, and the second syllable comes after its beat.
  const line = await firstLine(
    page,
    'morning-round',
    { ...IN_TIME, lateBy: (i) => (i === 1 ? 180 : -70) },
    1.1,
  );
  await page.getByTestId('start-run').click();
  await expect(attempt(page)).toHaveAttribute('data-phase', 'tapping');
  const bar = (line.beatsPerBar * line.beatMs) / 1000;
  const taps = 2 * line.beatsPerBar + Math.ceil(line.beats);
  const start = (await audioNow(page)) + 0.1;
  await Promise.all([
    tapTimed(page, 'tap-pad', taps, line.beatMs),
    roomSing(page, start + bar - LEAD, line.tones),
  ]);
  await expect(attempt(page)).not.toHaveAttribute('data-said', '', { timeout: 20_000 });
  await expect(
    page.getByText(/By your taps the record runs at 7[5-7] beats a minute/),
  ).toBeVisible();
  await expect(page.locator('.line-threads .off title')).toHaveText([/: 2[1-9]0 ms late$/]);
});
