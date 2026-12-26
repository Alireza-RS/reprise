// The recorded beats as somebody uses them: one is rapped over and heard again
// under the verse, and a sound file of one's own becomes a beat. What sounds is
// read off what the page gives to the browser's sound machine.

import { expect, test, type Page } from '@playwright/test';
import type { Flow } from '../src/engine/flow/flow';
import { bpmOfLoop, LOOPS, type OwnBeat } from '../src/engine/flow/loops';
import { dice } from '../src/engine/random';
import { installEar, madeAnew, nextPiece, sounded, type Sounded } from './ear';
import { near, sheet, slotsOf, stage, VERSE } from './flow';
import { openFresh, perform, storedDocs, type TimedAction } from './helpers';
import { wavOf } from './records';

type Round = Sounded['rounds'][number];
const SKIP = LOOPS.find(({ id }) => id === 'skip-the-one')!;

/** A recording is handed to the sound card so that nothing of it has to be made anew. */
const untouched = (round: Round) => expect(madeAnew(round)).toEqual([]);

test('a verse is rapped over a recorded beat, which plays untouched, and is heard again over the same bars', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await installEar(page);
  await openFresh(page);
  await page.goto('./#/flow');
  await page.getByTestId('to-drums').click();
  await stage(page, 'ready');
  // The beat that the example was written for comes first, and the page says what it is.
  await expect(page.getByTestId('loop-skip-the-one')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('loop-says')).toContainText('88 beats a minute');
  await expect(page.getByTestId('loop-says')).toHaveAttribute('data-rate', '1.0000');
  // Another one is one press away, and is the one that is there the next time.
  await page.getByTestId('loop-hard-piano').click();
  await expect(page.getByTestId('loop-says')).toContainText('75 beats a minute');
  await page.getByTestId('loop-skip-the-one').click();

  // Only hearing it: the lights count its beats.
  await page.getByTestId('flow-preview').click();
  const heard = (await nextPiece(page)).rounds[0]!;
  untouched(heard);
  near([heard.seconds - heard.start, heard.from - heard.start], [SKIP.long, 0]);
  const lights = page.getByTestId('beat-lights');
  await expect.poll(async () => Number(await lights.getAttribute('data-beat'))).toBeGreaterThan(1);
  await page.getByTestId('flow-preview').click();
  await sounded(page);

  // The verse comes in on the third bar of the beat.
  const bar = SKIP.long / SKIP.bars;
  const slot = (bar * 1000) / 16;
  const taps: TimedAction[] = VERSE.filter((one) => one < 32).map((one, i) => ({
    at: (32 + one) * slot + 20,
    kind: 'press',
    press: i % 2 ? 'k' : 'j',
  }));
  await page.getByTestId('bars-4').click();
  await page.getByTestId('flow-start').click();
  await stage(page, 'known');
  await perform(page, 'flow-take', taps);
  await page.getByTestId('flow-stop').click();
  await expect(sheet(page)).toBeVisible({ timeout: 20_000 });
  expect(await slotsOf(page)).toEqual(VERSE.filter((one) => one < 32));
  const kept = (await storedDocs(page, 'flow'))[0]!.data as Flow;
  expect(kept).toMatchObject({ beat: 'skip-the-one', beatBar: 2, by: 'app', bpm: 88 });
  untouched((await sounded(page)).rounds[0]!);

  // Heard again, the beat is at its third bar when the verse begins, and the syllables keep to its bars.
  const hear = page.getByTestId('flow-hear');
  await expect(page.getByTestId('loop-skip-the-one')).toHaveAttribute('aria-pressed', 'true');
  await expect(hear.getByTestId('beat-picture')).toHaveCount(0);
  await page.getByTestId('hear-flow').click();
  const again = await nextPiece(page);
  untouched(again.rounds[0]!);
  near([again.rounds[0]!.from - again.rounds[0]!.start], [2 * bar]);
  near(
    again.taps.map(({ at }) => at - again.rounds[0]!.at),
    VERSE.filter((one) => one < 32).map((one) => (one * bar) / 16),
  );
  await page.getByTestId('hear-stop').click();

  // Slower, it is the same recording played slower, and it says that it sounds lower then.
  await page.getByTestId('speed-75').click();
  await expect(page.getByTestId('loop-says')).toContainText('slower, and so lower');
  await sounded(page);
  await page.getByTestId('hear-flow').click();
  const slow = (await nextPiece(page)).rounds[0]!;
  // (The sound card keeps a rate to seven figures.)
  expect(slow.rate).toBeCloseTo((88 * 0.75) / bpmOfLoop(SKIP), 6);
  await page.getByTestId('hear-stop').click();

  // A drum pattern can be put under it instead, and then it has that pattern's picture.
  await page.getByTestId('beat-trap').click();
  await expect(hear.getByTestId('beat-picture')).toHaveAttribute('data-beat', 'trap');
  await expect
    .poll(async () => ((await storedDocs(page, 'flow'))[0]!.data as Flow).beatBar)
    .toBeUndefined();
});

/** Eight bars of a beat that never was: something low on one and three, a burst of noise on two and four, a tick on every eighth. */
function madeUpBeat(bpm: number, rate = 22_050): Float32Array {
  const beat = 60 / bpm;
  const sound = new Float32Array(Math.round(32 * beat * rate));
  const roll = dice(7);
  const put = (at: number, long: number, of: (t: number) => number) => {
    const from = Math.round(at * rate);
    for (let k = 0; k < long * rate && from + k < sound.length; k += 1)
      sound[from + k]! += of(k / rate);
  };
  for (let k = 0; k < 32; k += 1) {
    if (k % 2 === 0)
      put(k * beat, 0.16, (t) => 0.8 * Math.sin(2 * Math.PI * 55 * t) * Math.exp(-t * 22));
    else put(k * beat, 0.1, (t) => 0.5 * (roll() * 2 - 1) * Math.exp(-t * 35));
    for (const half of [0, 0.5])
      put((k + half) * beat, 0.02, (t) => 0.12 * (roll() * 2 - 1) * Math.exp(-t * 200));
  }
  return sound;
}

const beatPage = (page: Page) => page.getByTestId('beat-page');
const counted = async (page: Page) => [
  Number(await beatPage(page).getAttribute('data-bpm')),
  Number(await beatPage(page).getAttribute('data-first')),
];
const stepsOf = (page: Page, line: string) =>
  page.locator(`[data-testid=beat-heard] [data-line=${line}]`).getAttribute('data-steps');

test('a sound file of one’s own becomes a beat: its speed and its bars are found, can be put right, and it is kept with the record', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await installEar(page);
  await openFresh(page);
  await page.goto('./#/add');
  await page.getByTestId('from-beat').click();
  await expect(page.getByTestId('beat-shelf')).toBeVisible();
  // The four that came with the app are there to be heard.
  await page.getByTestId('hear-dark-trap').click();
  untouched((await nextPiece(page)).rounds[0]!);
  await expect(page.getByTestId('hear-dark-trap')).toHaveText('Stop');

  // What is no sound is not taken, and the page says why.
  const file = page.getByTestId('beat-file');
  await file.setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('These are words, not sound.'),
  });
  await expect(page.getByTestId('beat-said')).toContainText('could not be read as sound');

  // Eight bars at 100, cut to the sample: the file is the loop.
  await file.setInputFiles({
    name: 'my_first beat.wav',
    mimeType: 'audio/wav',
    buffer: wavOf(madeUpBeat(100), 22_050),
  });
  await expect(beatPage(page)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('beat-title')).toHaveValue('my first beat');
  expect(await counted(page)).toEqual([100, 0]);
  await expect(page.getByTestId('beat-count')).toContainText('8 bars go round, from its beginning');
  // One bar as it was heard: the low sound on one and three, the sharp stroke on two and four.
  expect(await stepsOf(page, 'low')).toMatch(/^[89]...0...[89]...0...$/);
  expect(await stepsOf(page, 'snare')).toMatch(/^0...[89]...0...[89]...$/);
  const [doc] = await storedDocs(page, 'beat');
  const own = doc!.data as OwnBeat;
  expect(own).toMatchObject({ title: 'my first beat', bpm: 100, first: 0 });
  expect(own.sure).toBeGreaterThan(0.8);
  expect(own.seconds).toBeCloseTo(19.2, 3);
  expect(own.shape).toHaveLength(240);

  // Said to be a beat later, the picture shows the sharp stroke on the one: so it is seen when a count is off.
  await page.getByTestId('one-later').click();
  await expect.poll(() => counted(page)).toEqual([100, 0.6]);
  expect(await stepsOf(page, 'snare')).toMatch(/^[89]...0...[89]...0...$/);
  await expect(page.getByTestId('beat-count')).toContainText('put this count right yourself');
  await page.getByTestId('half-as-fast').click();
  await expect.poll(() => counted(page)).toEqual([50, 0.6]);
  await page.getByTestId('twice-as-fast').click();
  await expect.poll(() => counted(page)).toEqual([100, 0.6]);
  await page.getByTestId('listen-again').click();
  await expect.poll(() => counted(page)).toEqual([100, 0]);
  await expect(page.getByTestId('beat-count')).toContainText('heard this by listening');

  // It plays round from its first sample to its last, untouched.
  await sounded(page);
  await page.getByTestId('beat-hear').click();
  const round = (await nextPiece(page)).rounds[0]!;
  untouched(round);
  near([round.start, round.seconds, round.from], [0, 19.2, 0]);
  await expect(page.getByTestId('beat-bar')).toContainText('of 8');
  await page.getByTestId('beat-hear').click();

  // A verse can be rapped over it like over any other.
  await page.getByTestId('beat-rap').click();
  await stage(page, 'ready');
  await expect(page.getByTestId(`loop-own-${doc!.id}`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('loop-says')).toContainText('100 beats a minute');

  // Removed, it is gone from the shelf and from the record.
  await page.goto(`./#/beats/${doc!.id}`);
  await page.getByTestId('beat-remove').click();
  await page.getByTestId('beat-remove-yes').click();
  await expect(page.getByTestId('beat-shelf')).toBeVisible();
  await expect(page.getByTestId(`shelf-own-${doc!.id}`)).toHaveCount(0);
  expect(await storedDocs(page, 'beat')).toEqual([]);
});
