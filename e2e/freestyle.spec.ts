// Playing into a song: it starts at once, a gap opens at a bar line, what is
// played in it comes back where it was heard, and what is kept stays.

import { expect, test, type Page } from '@playwright/test';
import { installEar, sounded } from './ear';
import { installMidi, midiSendTimed, openFresh, storedDocs } from './helpers';
import { loudAt } from './hearing';
import { wavOf } from './records';
import { installRoom, recordedSamples, recordStart } from './room';

const turn = (page: Page) => page.getByTestId('whose-turn');

/** The keys that are played into the gap, high above the song. */
const MINE = [84, 86, 88];
/** The two bars of the song before the gap, and the two of the gap, at 88 beats a minute. No hand is a machine, so a hundredth or so is allowed. */
const GOES_ON = (16 * 60) / 88;

test('a gap opens in a song, what is played in it is heard again in its place, and is kept', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installEar(page);
  await installMidi(page);
  await openFresh(page);
  await page.goto('./#/song/stepping-stones');
  await page.getByTestId('to-freestyle').click();
  // There is nothing to choose first: it plays.
  await expect(page.getByTestId('now-playing')).toHaveAttribute(
    'data-piece',
    'freestyle/song/stepping-stones',
  );
  await expect(turn(page)).toHaveText('All of it is yours');
  await expect(page.getByTestId('free-chords')).toContainText('Now C');
  await page.getByTestId('free-as').selectOption('piano');
  await page.getByRole('button', { name: 'Look for a keyboard' }).click();

  // Two silent bars before bar 5, which is chosen by a tap.
  await page.getByTestId('strip-4').click();
  await expect(page.getByTestId('free-says')).toContainText('bars 5 to 8 are yours');
  await page.getByTestId('place-gap').click();
  await page.getByTestId('gap-2').click();
  await sounded(page);
  await page.getByTestId('under-nothing').click();
  await expect(turn(page)).toHaveText('Yours, 1 of 2', { timeout: 10_000 });
  await midiSendTimed(
    page,
    MINE.flatMap((key, i) => [
      { bytes: [0x90, key, 90], at: 200 + 500 * i },
      { bytes: [0x80, key, 0], at: 500 + 500 * i },
    ]),
  );
  await expect(turn(page)).toHaveText('The song goes on', { timeout: 10_000 });
  await page.waitForTimeout(500);
  await page.getByTestId('free-play').click();

  /** When the song goes on after the gap, and the notes that are played into it, from its first note on. */
  const heard = async () => {
    const { tones } = await sounded(page);
    const song = tones.filter(({ midi }) => !MINE.includes(midi)).map(({ at }) => at);
    const mine = tones.filter(({ midi }) => MINE.includes(midi));
    return {
      goesOn: song.find((at) => at > song[0]! + 6)! - song[0]!,
      mine: mine.map(({ midi, at }) => ({ midi, at: at - song[0]! })),
    };
  };
  const live = await heard();
  expect(Math.abs(live.goesOn - GOES_ON)).toBeLessThan(0.02);
  expect(live.mine.map(({ midi }) => midi)).toEqual(MINE);

  // Nobody had to ask for it: it is written down, and is heard again just where it was.
  const take = page.getByTestId('take');
  await expect(take).toContainText('Take 1');
  await expect(take).toContainText('3 notes, a gap of 2 bars before bar 5');
  await take.getByTestId('take-hear').click();
  await expect(turn(page)).toHaveText('The song goes on', { timeout: 15_000 });
  await page.getByTestId('free-play').click();
  const again = await heard();
  expect(Math.abs(again.goesOn - GOES_ON)).toBeLessThan(0.02);
  for (const [i, { midi, at }] of again.mine.entries()) {
    expect(midi).toBe(MINE[i]);
    expect(Math.abs(at - live.mine[i]!.at)).toBeLessThan(0.02);
  }

  // Kept, it is there after the app was closed, and can be found without the song.
  await take.getByTestId('take-keep').click();
  await expect(page.getByTestId('takes-kept')).toContainText('3 notes');
  expect(await storedDocs(page, 'freestyle')).toMatchObject([
    { data: { into: 'song/stepping-stones', as: 'piano', place: { bar: 4, bars: 2 } } },
  ]);
  await page.goto('./#/freestyle');
  await page.reload();
  await page.getByTestId('freestyle-kept').getByRole('link', { name: 'Stepping Stones' }).click();
  await page.getByTestId('takes-kept').getByTestId('take-write').click();
  await expect(page).toHaveURL(/#\/draft\//);
  await expect(page.locator('body')).toContainText('Freestyle into Stepping Stones');
});

test('a song of sound files is cut exactly at its bar lines, and steps back as far as it is told', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await installRoom(page, { gain: 0 });
  await openFresh(page);
  // Seven bars of two seconds, with a click to them.
  const rate = 22_050;
  const samples = (of: (t: number) => number) =>
    wavOf(
      Float32Array.from({ length: 14 * rate }, (_, i) => of(i / rate)),
      rate,
    );
  const wave = (hz: number, t: number) => Math.sin(2 * Math.PI * hz * t);
  const click = (t: number) =>
    t % 0.5 < 0.03 ? 0.5 * wave(Math.floor(t * 2) % 4 === 0 ? 1600 : 1000, t % 0.5) : 0;
  const files = { Click: samples(click), Keys: samples((t) => 0.3 * wave(220, t)) };
  await page.goto('./#/bring');
  await page.getByTestId('tracks-file').setInputFiles(
    Object.entries(files).map(([name, buffer]) => ({
      name: `Night_Bus(${name}_Custom_Backing_Track).wav`,
      mimeType: 'audio/wav',
      buffer,
    })),
  );
  await page.getByTestId('to-freestyle').click();
  await expect(page.getByTestId('now-playing')).toBeVisible();
  await page.getByTestId('strip-2').click();
  await page.getByTestId('place-gap').click();
  await page.getByTestId('gap-2').click();
  await page.getByTestId('under-nothing').click();
  await recordStart(page);
  await page.waitForTimeout(9000);

  const STEP = 0.02;
  /** How loud each moment of what the loudspeaker got is. (The recorder needs a moment to begin.) */
  const levels = async () => {
    const recording = await recordedSamples(page);
    const count = Math.floor(recording.samples.length / recording.rate / STEP) - 1;
    return Array.from({ length: count }, (_, i) => loudAt(recording, i * STEP, STEP)).slice(10);
  };
  const gapped = await levels();
  const loud = Math.max(...gapped.slice(0, 50));
  const ends = gapped.findIndex((level, i) => i > 20 && level < loud / 1000);
  const begins = gapped.findIndex((level, i) => i > ends && level > loud / 10);
  expect(Math.abs((begins - ends) * STEP - 4)).toBeLessThan(0.07);

  // Half the way back is a quarter of the loudness, from the first of the learner's bars on.
  await page.getByTestId('place-bars').click();
  await page.getByTestId('back').fill('50');
  await page.getByTestId('how-many-less').click();
  await recordStart(page);
  await page.waitForTimeout(6000);
  const back = await levels();
  expect(back.at(-20)! / back[20]!).toBeCloseTo(0.25, 2);
});
