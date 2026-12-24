// Singing, in a real browser. A made-up voice sings in a pretend room: its
// sound reaches the app's microphone late and together with what the app
// plays itself. What is expected is worked out from the app's own songs, and
// the picture is read the way a learner reads it: is the line inside the bar?

import { expect, test, type Page } from '@playwright/test';
import {
  answerDrill,
  choose,
  hz,
  installClock,
  keptSettings,
  openFresh,
  storedDocs,
  storedEvents,
  travelDays,
  withLog,
  type StoredEvent,
} from './helpers';
import {
  audioNow,
  installRoom,
  recordedClicks,
  recordedSound,
  recordStart,
  roomPlay,
  roomSing,
  roomSet,
} from './room';
import {
  lineOverBars,
  markWaits,
  marksOf,
  openSinging,
  partOnPage,
  singNow,
  singPart,
  startOf,
  storedTakes,
  withPrefs,
  withRange,
  yourTurn,
} from './voice';
import { sungAs } from '../tests/helpers/voice';

const TUNE = 'song.morning-round.sing';

test.beforeEach(({ page }) => {
  page.setDefaultTimeout(10_000);
});

/** What the app wrote down about the last try. */
async function lastTry(page: Page) {
  const all = (await storedEvents(page)).filter((e) => e.type === 'attempt');
  return all.at(-1)!.data as Record<string, unknown>;
}

/** Which of the two sounds the app has given since `recordStart`, where nothing else sounded. */
async function soundOf(page: Page): Promise<'right' | 'wrong' | 'none'> {
  await page.waitForTimeout(350);
  const { peak, levels } = await recordedSound(page, [880, 196]);
  return peak < 0.01 ? 'none' : levels[0]! > levels[1]! ? 'right' : 'wrong';
}

/** Leaves the mark behind and takes the same thing once more. */
const again = async (page: Page) => {
  await page.getByTestId('next').click();
  await page.getByTestId('again').click();
  await expect(page.getByTestId('outcome')).toHaveCount(0);
};

// ---- the range -------------------------------------------------------------------------------

test('the range of a voice is found in half a minute, kept, and every tune is moved into it', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await installRoom(page, { gain: 0.4 });
  await openFresh(page);
  await page.goto('./#/voice');
  await expect(page.getByTestId('your-range')).toContainText('Half a minute');
  await expect(page.getByTestId('sing-morning-round')).toBeVisible();
  await page.getByTestId('find-range').click();
  await page.getByTestId('gate-start').click();
  const finder = page.getByTestId('range-finder');
  await expect(finder).toHaveAttribute('data-step', 'easy');
  await singNow(page, [{ at: 0, dur: 1.5, midi: 50 }]);
  await expect(finder).toHaveAttribute('data-step', 'down');

  // One note and no slides is no range: the app says so, and keeps nothing by itself.
  await page.getByTestId('range-next').click();
  await page.getByTestId('range-next').click();
  await expect(page.getByTestId('range-narrow')).toBeVisible();
  expect((await keptSettings(page)).voice ?? null).toBeNull();
  await page.getByTestId('range-again').click();

  // Measuring again begins with nothing: what was sung before is forgotten.
  await page.waitForTimeout(600);
  await expect(finder).toHaveAttribute('data-step', 'easy');
  await singNow(page, [{ at: 0, dur: 1.5, midi: 52 }]);
  await expect(finder).toHaveAttribute('data-step', 'down');
  await expect(finder).toHaveAttribute('data-found', '52');
  await singNow(page, [{ at: 0, dur: 2.6, midi: 43, from: 700, slide: 1 }]);
  await expect(finder).toHaveAttribute('data-found', '43');
  await expect(page.getByTestId('range-next')).toHaveText('G2 is my lowest');
  await page.getByTestId('range-next').click();
  await singNow(page, [{ at: 0, dur: 2.8, midi: 62, from: -1200, slide: 1.2 }]);
  await expect(finder).toHaveAttribute('data-found', '62');
  await page.getByTestId('range-next').click();
  await expect(page.getByTestId('range-words')).toHaveText('G2 to D4, an octave and a half');
  await page.getByTestId('range-keep').click();

  const words = page.getByTestId('your-range-words');
  await expect(words).toHaveText('G2 to D4, an octave and a half');
  await expect(page.getByTestId('range-strip')).toHaveAttribute('data-low', '43');
  expect((await keptSettings(page)).voice).toMatchObject({ low: 43, high: 62 });
  const measured = (await storedEvents(page)).filter((e) => e.type === 'voice-range');
  expect(measured.map((e) => e.data)).toEqual([{ low: 43, high: 62 }]);

  // Written from C4 to G4, which is above this voice: an octave lower it lies within.
  await expect(page.getByTestId('sing-songs')).toContainText('For you from C3 to G3');
  await page.reload();
  await expect(words).toHaveText('G2 to D4, an octave and a half');
  // The microphone has worked once, so the page listens without being asked again.
  await page.getByTestId('sing-morning-round').click();
  await expect(page.getByTestId('drill-sing-chunk')).toHaveAttribute('data-shift', '-12');
  await expect(page.getByTestId('key-words')).toContainText('an octave lower: C3 to G3');
});

// ---- the exercises ---------------------------------------------------------------------------

test('matching a note: the app says which way to go, and staying on it is what counts', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installRoom(page, { gain: 0.4 });
  await openFresh(page);
  await withRange(page);
  await openSinging(page, 'voice.match');
  await expect(page.getByTestId('exercise-how')).toContainText('glide until the two agree');
  const [target] = (await yourTurn(page)) as [number];
  expect(target).toBeGreaterThanOrEqual(43);
  expect(target).toBeLessThanOrEqual(62);
  // A high voice finds it an octave further up, and that is the same note.
  const own = target + 12;
  await recordStart(page);
  await singNow(page, [
    { at: 0, dur: 1.5, midi: own - 2 },
    { at: 1.5, dur: 1.5, midi: own + 2, joined: true },
    { at: 3, dur: 2.9, midi: own + 0.1, joined: true },
  ]);
  const say = page.getByTestId('voice-say');
  await expect(say).toContainText('Higher');
  await expect(say).toContainText('Lower');
  await expect(say).toContainText('On it. Stay there.');
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
  expect(await soundOf(page)).toBe('right');
  await expect(page.getByTestId('outcome')).toContainText('You held');
  await expect(page.getByTestId('outcome')).toContainText('seconds to get there');
  await again(page);
  let tried = await lastTry(page);
  expect(tried).toMatchObject({ skill: 'voice.match', correct: true, grade: 2, source: 'mic' });
  expect(Math.abs((tried.cents as number) - 10)).toBeLessThan(6);

  // Now it is known what to do, so the next one sounds by itself. This time it is never reached.
  const [second] = (await yourTurn(page)) as [number];
  await singNow(page, [{ at: 0, dur: 1.6, midi: second - 3 }]);
  await expect(say).toContainText('Higher');
  await page.waitForTimeout(1500);
  await recordStart(page);
  await page.getByTestId('exercise-stop').click();
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'no');
  expect(await soundOf(page)).toBe('wrong');
  await expect(page.getByTestId('outcome')).toContainText('3 semitones higher');
  await again(page);
  tried = await lastTry(page);
  expect(tried).toMatchObject({ skill: 'voice.match', correct: false, grade: 1 });
  expect(tried.got).not.toBe(tried.expected);

  // Found and let go again too soon.
  const [third] = (await yourTurn(page)) as [number];
  await singNow(page, [{ at: 0, dur: 1, midi: third }]);
  await expect(say).toContainText('On it.');
  await expect(say).toContainText('Hum it back.');
  await page.getByTestId('exercise-stop').click();
  await expect(page.getByTestId('outcome')).toContainText('let go of it too soon');
  await expect(page.getByTestId('outcome')).toContainText('for 2 seconds in one go');
  await again(page);

  // Nobody sings at all. The room rings with the app's own note for a while, and that is not taken for a voice.
  await roomSet(page, { delayMs: 250 });
  await yourTurn(page);
  await expect(say).toContainText('Nothing heard yet.', { timeout: 9000 });
  await page.getByTestId('exercise-stop').click();
  await expect(page.getByTestId('outcome')).toContainText('The microphone heard no voice.');
});

test('a note that is not found does not go on for ever, and afterwards the microphone follows an instrument again', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installRoom(page, { gain: 0.4 });
  await openFresh(page);
  await withRange(page);
  await openSinging(page, 'voice.match');
  const [target] = (await yourTurn(page)) as [number];
  const beyond = page.locator('.voice-beyond');
  await singNow(page, [
    { at: 0, dur: 1.6, midi: target - 5 },
    { at: 1.6, dur: 1.6, midi: target - 7.5, joined: true, slide: 0.4 },
    { at: 3.2, dur: 2.2, midi: target + 7.5, joined: true, slide: 1.2 },
    { at: 5.4, dur: 2.6, midi: target - 5, joined: true, slide: 1 },
  ]);
  // Where the voice leaves the picture, an arrow says which way it went.
  await expect(beyond).toHaveText('▼ you are down here');
  await expect(beyond).toHaveText('▲ you are up here');
  await expect(beyond).toHaveText('');
  // After forty seconds the app takes it as it is, and says how far away it was.
  await page.waitForTimeout(30_000);
  await expect(page.getByTestId('exercise')).toHaveAttribute('data-phase', 'sing');
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'no');
  await expect(page.getByTestId('outcome')).toContainText('5 semitones higher');
  await page.getByTestId('next').click();

  // Stepping Stones begins with a C.
  await page.goto('./#/practise/song.stepping-stones.notes.1-2');
  const chunk = page.getByTestId('drill-wait-chunk');
  await expect(chunk).toHaveAttribute('data-index', '0');
  await roomPlay(page, [
    { at: (await audioNow(page)) + 0.2, hz: hz(60), dur: 0.7, type: 'triangle', decay: true },
  ]);
  await expect(chunk).toHaveAttribute('data-index', '1');
});

test('one breath: its length and its evenness count, and a sinking end is named', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await installRoom(page, { gain: 0.4 });
  await openFresh(page);
  await withRange(page);
  await openSinging(page, 'voice.steady');
  const prompt = page.locator('.prompt');
  const goal = Number(/about (\d+) seconds/.exec(await prompt.innerText())![1]);
  const [note] = (await yourTurn(page)) as [number];
  await singNow(page, [{ at: 0, dur: goal + 0.7, midi: note }]);
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
  await expect(page.getByTestId('outcome')).toContainText('Steady from beginning to end.');
  await again(page);
  expect(await lastTry(page)).toMatchObject({ skill: 'voice.steady', correct: true, level: goal });

  const next = Number(/about (\d+) seconds/.exec(await prompt.innerText())![1]);
  expect(next).toBeGreaterThan(goal);
  await yourTurn(page);
  await singNow(page, [{ at: 0, dur: next + 0.7, midi: note, sag: -130 }]);
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'no');
  await expect(page.getByTestId('outcome')).toContainText('the air was running out');
  await again(page);
  await yourTurn(page);
  await singNow(page, [{ at: 0, dur: 1.6, midi: note }]);
  await expect(page.getByTestId('outcome')).toContainText(/The aim was \d+\. Sing softer/);
});

test('a slide has to land, three notes have to hang together, and the app says what broke', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installRoom(page, { gain: 0.4 });
  await openFresh(page);
  await withRange(page);
  const outcome = page.getByTestId('outcome');
  await openSinging(page, 'voice.slide');
  let [low, high] = (await yourTurn(page)) as [number, number];
  await singNow(page, [{ at: 0, dur: 2.6, midi: high, from: (low - high) * 100, slide: 1 }]);
  await expect(outcome).toHaveAttribute('data-right', 'yes');
  await expect(outcome).toContainText('without going past it');
  await again(page);
  [low, high] = (await yourTurn(page)) as [number, number];
  await singNow(page, [
    { at: 0, dur: 2.6, midi: high - 1.4, from: (low - high + 1.4) * 100, slide: 1 },
  ]);
  await expect(outcome).toHaveAttribute('data-right', 'no');
  await expect(outcome).toContainText('short of');

  await openSinging(page, 'voice.legato');
  const sung = async (hole: number) => {
    const midis = await yourTurn(page);
    expect(midis).toHaveLength(3);
    await singNow(
      page,
      midis.map((midi, i) => ({
        at: i * 0.9 + (i > 0 ? hole : 0),
        dur: 0.9 - (i > 0 ? hole : 0),
        midi,
        ...(i > 0 && hole === 0 ? { joined: true } : {}),
      })),
    );
    return midis;
  };
  const first = await sung(0);
  await expect(outcome).toHaveAttribute('data-right', 'yes');
  await expect(outcome).toContainText('One line, without a break');
  await again(page);
  const second = await sung(0.28);
  // Up by steps, and the next time down.
  expect([first[1]! - first[0]!, second[1]! - second[0]!]).toEqual([2, -2]);
  await expect(outcome).toHaveAttribute('data-right', 'no');
  await expect(outcome).toContainText('The voice stopped twice or more on the way');
});

test('a jump is found by ear: from the second time on neither the note nor the line is shown until it is sung', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await installRoom(page, { gain: 0.4 });
  await openFresh(page);
  await withRange(page);
  await openSinging(page, 'voice.interval');
  const outcome = page.getByTestId('outcome');
  const line = () => page.locator('.vg-voice').getAttribute('d');
  /** How far the page asks for, in semitones, and which way. */
  const asked = async () => {
    const text = await page.locator('.prompt').innerText();
    const [, way, wide] = /(up|down): (\d+) semitones/.exec(text)!;
    return way === 'up' ? Number(wide) : -Number(wide);
  };
  const drawn = await yourTurn(page);
  let width = await asked();
  expect(drawn[1]! - drawn[0]!).toBe(width);
  // The song in hand has one kind of jump, a major third down. Then come those that are common in all songs.
  expect(width).toBe(-4);
  await singNow(page, [
    { at: 0, dur: 0.9, midi: drawn[0]! },
    { at: 1.4, dur: 1.2, midi: drawn[1]! },
  ]);
  await expect.poll(line).toMatch(/^M/);
  await expect(outcome).toHaveAttribute('data-right', 'yes');
  await again(page);

  const [from, ...more] = (await yourTurn(page)) as [number];
  expect(more).toEqual([]);
  width = await asked();
  expect(width).toBe(7);
  const short = width - Math.sign(width) * 1.4;
  await singNow(page, [
    { at: 0, dur: 0.9, midi: from },
    { at: 1.4, dur: 1.2, midi: from + short },
  ]);
  await expect(page.getByTestId('voice-say')).toContainText('Hear it first, then sing it.');
  expect((await line()) ?? '').toBe('');
  await expect(outcome).toHaveAttribute('data-right', 'no');
  await expect(outcome).toContainText('cents too short');
  await expect.poll(line).toMatch(/^M/);
  await expect(page.locator('.vg-band')).toHaveCount(2);
});

test('coming in on the beat: in time counts, and a third of a second late does not', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await installRoom(page, { gain: 0.4 });
  await openFresh(page);
  await withRange(page);
  // Here the clicks go on all the way, also for somebody who has chosen a click that only counts in.
  await choose(page, { clickThrough: false });
  await openSinging(page, 'voice.onset');
  await expect(page.getByTestId('onset-how')).toContainText(
    'the “d” belongs just before the click',
  );
  const bar = (4 * 60) / 76;
  const dahs = (late: number) =>
    [0, 1, 2, 3].map((i) => ({ at: i * bar + late, dur: 0.6, midi: 50 }));
  const outcome = page.getByTestId('outcome');
  await recordStart(page);
  await roomSing(page, await startOf(page), dahs(0));
  await expect(outcome).toHaveAttribute('data-right', 'yes', { timeout: 25_000 });
  expect((await recordedClicks(page)).length).toBeGreaterThan(17);
  await expect(outcome).toContainText('4 of 4 times');
  await again(page);
  await roomSing(page, await startOf(page), dahs(0.33));
  await expect(outcome).toHaveAttribute('data-right', 'no', { timeout: 25_000 });
  await again(page);
  const both = (await storedEvents(page)).filter((e) => e.type === 'attempt').map((e) => e.data);
  expect(both).toMatchObject([
    { skill: 'voice.onset', correct: true, wrong: 0, total: 4 },
    { skill: 'voice.onset', correct: false, total: 4 },
  ]);
});

// ---- a part of a song ------------------------------------------------------------------------

test('the plan’s test: sing the first four bars and read your pitch line', async ({ page }) => {
  test.setTimeout(80_000);
  await installRoom(page, { gain: 0.4 });
  await openFresh(page);
  await withRange(page);
  await openSinging(page, `${TUNE}.1-4`);
  const drill = page.getByTestId('drill-sing-chunk');
  await expect(page.getByTestId('sing-how')).toContainText('Your voice is the dark line');
  await page.getByTestId('tempo-up').click();
  const asked = await partOnPage(page);
  const drawn = page
    .locator('.vg-bar')
    .evaluateAll((all) => all.map((el) => Number(el.getAttribute('data-midi'))));
  expect(await drawn).toEqual(asked.map((t) => t.midi));
  await expect(page.locator('.vg-word').first()).toBeVisible();
  // A line wherever a bar of the music begins, which is where a note begins in this tune.
  const places = (what: string) =>
    page
      .locator(what)
      .evaluateAll((all) =>
        all.map((el) => Math.round(Number(el.getAttribute('x') ?? el.getAttribute('x1')))),
      );
  const lefts = await places('.vg-bar rect');
  expect(await places('.vg-stroke')).toEqual([4, 7, 11].map((first) => lefts[first]));

  // Every note a quarter of a semitone high: inside the bars, and above the middle of every one.
  const HIGH = 25;
  const origin = await startOf(page);
  const sung = asked.map((t, i) => ({
    at: t.ms / 1000,
    dur: t.lengthMs / 1000,
    midi: t.midi + HIGH / 100,
    ...(i > 0 ? { joined: true } : {}),
  }));
  await roomSing(page, origin, sung);
  // The line grows while it sounds, over the notes and in time with them.
  await expect(drill).toHaveAttribute('data-phase', 'play', { timeout: 12_000 });
  const inTime = origin + (asked[4]!.ms + asked[4]!.lengthMs) / 1000 + 0.35;
  await page.waitForTimeout((inTime - (await audioNow(page))) * 1000);
  await expect(page.locator('.vg-bar.now')).toHaveAttribute('data-bar', '5');
  const soFar = await lineOverBars(page);
  for (const [i, off] of soFar.slice(0, 5).entries())
    expect(Math.abs(off! - HIGH), `note ${i + 1} while it is sung`).toBeLessThan(14);
  expect(soFar.slice(7).every((off) => off === null)).toBe(true);
  expect(await marksOf(page)).toEqual(asked.map(() => ''));

  const outcome = page.getByTestId('outcome');
  await expect(outcome).toHaveAttribute('data-right', 'yes', { timeout: 25_000 });
  await expect(outcome).toContainText(`${asked.length} of ${asked.length} notes on pitch`);
  expect(await marksOf(page)).toEqual(asked.map(() => 'right'));
  for (const [i, off] of (await lineOverBars(page)).entries())
    expect(Math.abs(off! - HIGH), `note ${i + 1} afterwards`).toBeLessThan(14);
  const title = await page.locator('.vg-bar title').first().textContent();
  expect(title).toMatch(/^C3: \d+ cents high$/);

  // It can be heard, with the picture following: what sounds is the voice, and no click.
  await recordStart(page);
  // The recording begins a moment before the first note, and the mark waits for that.
  const waited = await markWaits(page, 'hear-self');
  expect(waited).toBeGreaterThan(450);
  expect(waited).toBeLessThan(950);
  await page.waitForTimeout(1900);
  const heard = await recordedSound(page, [
    hz(asked[0]!.midi + HIGH / 100),
    hz(asked[0]!.midi + 6),
  ]);
  expect(heard.levels[0]).toBeGreaterThan(0.002);
  expect(heard.levels[0]).toBeGreaterThan(8 * heard.levels[1]!);
  await page.getByTestId('hear-self').click();
  await expect(page.getByTestId('hear-self')).toHaveText('Hear yourself');

  const bpm = Number(await drill.getAttribute('data-bpm'));
  await again(page);
  const tried = await lastTry(page);
  expect(tried).toMatchObject({
    skill: `${TUNE}.1-4`,
    correct: true,
    // Slower than the tune is marked, so there is a step to come.
    grade: 2,
    wrong: 0,
    total: asked.length,
    level: bpm,
    source: 'mic',
  });
  expect(Math.abs((tried.cents as number) - HIGH)).toBeLessThan(8);
});

test('too low, too high and not sung are told apart, note by note, and the reason is named', async ({
  page,
}) => {
  test.setTimeout(80_000);
  await installRoom(page, { gain: 0 });
  await openFresh(page);
  await withRange(page);
  await openSinging(page, `${TUNE}.1-4`);
  await page.getByTestId('tempo-up').click();
  const [low, high, without] = [[2, 6], [3, 9], [7]];
  const asked = await singPart(page, {
    off: (i) => (low!.includes(i) ? -90 : high!.includes(i) ? 120 : 0),
    without: without!,
  });
  const expected = asked.map((_, i) =>
    low!.includes(i)
      ? 'low'
      : high!.includes(i)
        ? 'high'
        : without!.includes(i)
          ? 'missing'
          : 'right',
  );
  expect(await marksOf(page)).toEqual(expected);
  const over = await lineOverBars(page);
  for (const [i, mark] of expected.entries()) {
    if (mark === 'missing') expect(over[i], `note ${i + 1}`).toBeNull();
    else if (mark === 'low') expect(over[i], `note ${i + 1}`).toBeLessThan(-60);
    else if (mark === 'high') expect(over[i], `note ${i + 1}`).toBeGreaterThan(80);
    else expect(Math.abs(over[i]!), `note ${i + 1}`).toBeLessThan(25);
  }
  // Where nothing was sung there is no line.
  const line = await page.locator('.vg-voice').getAttribute('d');
  expect(line!.match(/M/g)).toHaveLength(2);
  // A sign beside the colour: ▼ above a bar that was missed from below, ▲ under one missed from above.
  expect(await page.locator('.vg-bar.low .vg-sign').allTextContents()).toEqual(['▼', '▼']);
  expect(await page.locator('.vg-bar.high .vg-sign').allTextContents()).toEqual(['▲', '▲']);
  const outcome = page.getByTestId('outcome');
  await expect(outcome).toHaveAttribute('data-right', 'no');
  await expect(outcome).toContainText(`7 of ${asked.length} notes on pitch`);
  await expect(outcome.getByTestId('finding')).toHaveAttribute('data-finding', 'jumps');
  await again(page);
  const tried = await lastTry(page);
  expect(tried).toMatchObject({ correct: false, wrong: asked.length - 7, total: asked.length });
});

test('nothing sung is nothing right, and nothing of it is kept', async ({ page }) => {
  test.setTimeout(60_000);
  await installRoom(page, { gain: 0.5 });
  await openFresh(page);
  await withRange(page);
  await openSinging(page, `${TUNE}.1-2`);
  // With loudspeakers: the clicks and the first note that the app gives come back in, and are not taken for a voice.
  const [first] = await partOnPage(page);
  await recordStart(page);
  const over = singPart(page, null);
  await expect(page.getByTestId('drill-sing-chunk')).toHaveAttribute('data-phase', 'play', {
    timeout: 12_000,
  });
  const given = await recordedSound(
    page,
    [0, 1, -1].map((by) => hz(first!.midi + by)),
  );
  expect(given.levels[0]).toBeGreaterThan(0.01);
  expect(given.levels[0]).toBeGreaterThan(4 * Math.max(given.levels[1]!, given.levels[2]!));
  const asked = await over;
  expect(await marksOf(page)).toEqual(asked.map(() => 'missing'));
  await expect(page.getByTestId('outcome')).toContainText(`0 of ${asked.length} notes on pitch`);
  await page.waitForTimeout(500);
  expect(await storedTakes(page)).toEqual([]);
  await page.goto('./#/voice');
  await expect(page.getByTestId('no-takes')).toBeVisible();
});

test('a microphone that runs late is allowed for, once it has been measured', async ({ page }) => {
  test.setTimeout(80_000);
  await installRoom(page, { gain: 0, delayMs: 260 });
  await openFresh(page);
  await withRange(page);
  /** How long after the beginning of the first bar the line begins, in ms. */
  const lineBegins = async (beatMs: number) =>
    page.getByTestId('voice-graph').evaluate((graph, beat) => {
      const line = /^M(-?[\d.]+)/.exec(graph.querySelector('.vg-voice')!.getAttribute('d') ?? '');
      const [one, two] = [...graph.querySelectorAll('.vg-bar rect')].map((el) =>
        Number(el.getAttribute('x')),
      ) as [number, number];
      return line ? ((Number(line[1]) - one) / (two - one)) * beat : null;
    }, beatMs);
  const seen: number[][] = [];
  for (const offset of [0, 260]) {
    await withPrefs(page, {
      timing: { mic: { offset, spread: 4, n: 12, at: 0, how: 'loopback' } },
    });
    await openSinging(page, `${TUNE}.1-2`);
    const drill = page.getByTestId('drill-sing-chunk');
    while (Number(await drill.getAttribute('data-bpm')) < 100)
      await page.getByTestId('tempo-up').click();
    const asked = await partOnPage(page);
    const beat = asked[0]!.lengthMs;
    const origin = await startOf(page);
    await roomSing(page, origin, sungAs(asked, {}, 0));
    await page.waitForTimeout((origin + 1.5 - (await audioNow(page))) * 1000);
    const live = await lineBegins(beat);
    await expect(page.getByTestId('outcome')).toBeVisible({ timeout: 25_000 });
    seen.push([live!, (await lineBegins(beat))!]);
    // Without it everything seems to come in late. With it nothing does.
    const late = page.locator('[data-finding="late"]');
    await expect(late).toHaveCount(offset === 0 ? 1 : 0);
  }
  const [without, with_] = seen as [number[], number[]];
  for (const i of [0, 1]) {
    expect(without[i]).toBeGreaterThan(200);
    expect(Math.abs(without[i]! - with_[i]! - 260)).toBeLessThan(30);
  }
});

test('sung in another key it is measured from there, and the tune can be moved to the voice for good', async ({
  page,
}) => {
  test.setTimeout(80_000);
  await installRoom(page, { gain: 0 });
  await openFresh(page);
  await withRange(page);
  await openSinging(page, `${TUNE}.1-2`);
  const drill = page.getByTestId('drill-sing-chunk');
  const asked = await singPart(page, { by: -3 });
  const outcome = page.getByTestId('outcome');
  await expect(outcome).toHaveAttribute('data-right', 'yes');
  await expect(outcome).toContainText('3 semitones lower than the app gave it');
  expect(await marksOf(page)).toEqual(asked.map(() => 'right'));
  await page.getByTestId('move-to-me').click();
  await expect(page.getByTestId('move-to-me')).toBeDisabled();
  await expect(drill).toHaveAttribute('data-shift', '-15');
  // What was sung stays as it was.
  expect(await marksOf(page)).toEqual(asked.map(() => 'right'));
  await again(page);
  expect(await lastTry(page)).toMatchObject({ correct: true, grade: 2 });

  // The whole song has moved, also its other parts, and also after the app is opened again.
  await page.goto(`./#/practise/${TUNE}.3-4`);
  await page.reload();
  await expect(drill).toHaveAttribute('data-shift', '-15');
  await expect(page.getByTestId('key-words')).toContainText('In A major, 15 semitones lower');
  await expect(page.getByTestId('key-words')).toContainText('All of it lies in your easy range.');
  for (let i = 0; i < 3; i += 1) await page.getByTestId('key-lower').click();
  await expect(page.getByTestId('key-words')).toContainText(
    'Its lowest note is 1 semitone below your easy range.',
  );
  await page.getByTestId('key-fitting').click();
  await expect(drill).toHaveAttribute('data-shift', '-12');
  await expect(page.getByTestId('key-fitting')).toHaveCount(0);
});

test('lower and higher move the bars, the words and the staff together', async ({ page }) => {
  await installRoom(page, { gain: 0 });
  await openFresh(page);
  await withRange(page);
  await openSinging(page, `${TUNE}.1-4`);
  const drawn = () =>
    page
      .locator('.vg-bar')
      .evaluateAll((all) => all.map((el) => Number(el.getAttribute('data-midi'))));
  const before = await drawn();
  await page.getByTestId('show-staff').click();
  const staff = page.getByTestId('sing-staff');
  await expect(staff).toHaveAttribute('data-written', '0');
  await expect(staff).toContainText('You sing it an octave lower than it is written here');
  await expect(staff.locator('.abcjs-note')).toHaveCount(before.length);
  await expect(staff.locator('.abcjs-key-signature')).toHaveCount(0);
  await page.getByTestId('key-higher').click();
  await page.getByTestId('key-higher').click();
  expect(await drawn()).toEqual(before.map((midi) => midi + 2));
  await expect(page.getByTestId('key-words')).toContainText('In D major, 10 semitones lower');
  // D major has two sharps, and it is written a tone higher and sung an octave below that.
  await expect(staff).toHaveAttribute('data-written', '2');
  await expect(staff.locator('.abcjs-key-signature').first()).toBeVisible();
  await expect(staff).toContainText('You sing it an octave lower than it is written here');
  for (let i = 0; i < 3; i += 1) await page.getByTestId('key-lower').click();
  expect(await drawn()).toEqual(before.map((midi) => midi - 1));
  await expect(page.getByTestId('key-words')).toContainText('In B major');
  const kept = await storedDocs(page, 'sing-key');
  expect(kept.map((doc) => [doc.id, doc.data])).toEqual([['morning-round', { shift: -13 }]]);

  // A bar is as high as what counts as on the note, so it shrinks when that is to be strict.
  const height = async () =>
    Number(await page.locator('.vg-bar rect').first().getAttribute('height'));
  const usual = await height();
  await choose(page, { singWithin: 20 });
  await openSinging(page, `${TUNE}.1-4`);
  expect((await height()) / usual).toBeCloseTo(0.4, 2);
});

test('the tune can be stopped in the middle, and the clicks and the microphone are there at once', async ({
  page,
}) => {
  test.setTimeout(80_000);
  await page.addInitScript(() => {
    const all: MediaRecorder[] = [];
    const Real = MediaRecorder;
    window.MediaRecorder = class extends Real {
      constructor(...given: ConstructorParameters<typeof Real>) {
        super(...given);
        all.push(this);
      }
    };
    Object.assign(window, { __recorders: () => all.map((one) => one.state) });
  });
  const recorders = () =>
    page.evaluate(() => (window as unknown as { __recorders: () => string[] }).__recorders());
  await installRoom(page, { gain: 0.4 });
  await openFresh(page);
  await withRange(page);
  await openSinging(page, `${TUNE}.1-4`);
  const [first] = await partOnPage(page);
  await page.getByTestId('hear-run').click();
  await recordStart(page);
  const drill = page.getByTestId('drill-sing-chunk');
  await expect(drill).toHaveAttribute('data-phase', 'play', { timeout: 12_000 });
  await page.waitForTimeout(900);
  const tune = await recordedSound(page, [hz(first!.midi)]);
  expect(tune.levels[0]).toBeGreaterThan(0.002);
  await page.getByTestId('stop-run').click();
  await expect(drill).toHaveAttribute('data-phase', 'ready');
  await page.waitForTimeout(300);
  await recordStart(page);
  await page.waitForTimeout(500);
  expect((await recordedSound(page)).peak).toBeLessThan(0.001);
  expect(await recorders()).toEqual([]);

  // A stop in the middle of singing ends the recording too, and nothing of it is kept.
  await startOf(page);
  await expect(drill).toHaveAttribute('data-phase', 'play', { timeout: 12_000 });
  await expect.poll(recorders).toEqual(['recording']);
  await page.getByTestId('stop-run').click();
  await expect.poll(recorders).toEqual(['inactive']);
  expect(await storedTakes(page)).toEqual([]);

  // Sung an octave higher than the app has it: the same tune, and it is drawn over the notes.
  await recordStart(page);
  await page.getByTestId('tempo-up').click();
  const asked = await singPart(page, { by: 12 });
  await expect(page.getByTestId('outcome')).toContainText(
    `${asked.length} of ${asked.length} notes on pitch`,
  );
  for (const [i, off] of (await lineOverBars(page)).entries())
    expect(Math.abs(off!), `note ${i + 1}`).toBeLessThan(15);
  expect((await recordedClicks(page)).length).toBeGreaterThan(8);
});

test('the tune along with the voice: with headphones, and with a word instead of a wrong mark without them', async ({
  page,
}) => {
  test.setTimeout(80_000);
  await installRoom(page, { gain: 0.5 });
  await openFresh(page);
  await withRange(page);
  await choose(page, { singWith: 'tune' });
  await openSinging(page, `${TUNE}.1-2`);
  const drill = page.getByTestId('drill-sing-chunk');
  await page.getByTestId('start-run').click();
  await expect(page.getByTestId('hears-itself')).toContainText('Put headphones on');
  await expect(drill).toHaveAttribute('data-phase', 'ready');
  // Without headphones there is still a way to go on.
  let asked = await singPart(page, {}, { press: 'sing-with-click' });
  await expect(page.getByTestId('hears-itself')).toHaveCount(0);
  await expect(page.getByTestId('outcome')).toContainText(
    `${asked.length} of ${asked.length} notes on pitch`,
  );
  await again(page);

  await roomSet(page, { gain: 0 });
  await recordStart(page);
  asked = await singPart(page, { by: 0, off: () => 20 });
  await expect(page.getByTestId('outcome')).toContainText(
    `${asked.length} of ${asked.length} notes on pitch`,
  );
  const heard = await recordedSound(page, [hz(asked[1]!.midi), hz(asked[1]!.midi + 0.5)]);
  expect(heard.levels[0]).toBeGreaterThan(4 * heard.levels[1]!);
});

test('on a phone the notes, the voice and the button are in view together, and afterwards the picture and the result', async ({
  page,
}) => {
  test.setTimeout(110_000);
  await installRoom(page, { gain: 0 });
  await openFresh(page);
  /** The part of an element that is on the screen, and whether a finger would meet its middle. */
  const seen = (id: string) =>
    page.getByTestId(id).evaluate((el) => {
      const box = el.getBoundingClientRect();
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      const share = (Math.min(box.bottom, innerHeight) - Math.max(box.top, 0)) / box.height;
      const met = el.contains(document.elementFromPoint(x, y));
      // Less than a pixel over the edge is not over it.
      return { share: share > 0.995 ? 1 : Math.max(0, share), met };
    });
  const whole = { share: 1, met: true };
  for (const [width, height, textSize] of [
    [360, 640, 100],
    [360, 640, 140],
  ] as const) {
    const where = `at ${textSize} percent`;
    await page.setViewportSize({ width, height });
    await withPrefs(page, { voice: { low: 43, high: 62, measuredAt: 0 }, textSize });
    await openSinging(page, `${TUNE}.1-2`);
    const drill = page.getByTestId('drill-sing-chunk');
    expect(await seen('start-run'), where).toEqual(whole);
    while (Number(await drill.getAttribute('data-bpm')) < 110)
      await page.getByTestId('tempo-up').click();
    const asked = await partOnPage(page);
    await roomSing(page, await startOf(page), sungAs(asked, { off: () => 10 }, 0));
    await expect(drill).toHaveAttribute('data-phase', 'play');
    await page.waitForTimeout(500);
    // The very first lines of the picture are empty and may be cut off.
    expect((await seen('voice-graph')).share, `the notes ${where}`).toBeGreaterThan(0.96);
    expect(await seen('stop-run'), `the way out ${where}`).toEqual(whole);
    // The passage is wider than the screen, so the picture moves along with the voice.
    const strip = page.locator('.voice-scroll');
    await expect.poll(() => strip.evaluate((el) => el.scrollLeft)).toBeGreaterThan(60);
    const [mark, box] = [await page.locator('.vg-now').boundingBox(), await strip.boundingBox()];
    expect(mark!.x, where).toBeGreaterThan(box!.x);
    expect(mark!.x, where).toBeLessThan(box!.x + box!.width);
    await expect(page.getByTestId('outcome')).toBeVisible({ timeout: 25_000 });
    await page.waitForTimeout(800);
    // With letters of the usual size there is room for both. With large ones the picture comes first.
    expect(await seen('voice-graph'), `the picture ${where}`).toEqual(whole);
    if (textSize === 100) expect(await seen('next'), where).toEqual(whole);
    else expect((await seen('outcome')).share, where).toBeGreaterThan(0.2);

    await openSinging(page, 'voice.match');
    const [note] = (await yourTurn(page)) as [number];
    await page.waitForTimeout(500);
    for (const id of ['voice-graph', 'voice-say', 'exercise-stop'])
      expect((await seen(id)).share, `${id} ${where}`).toBeGreaterThan(0.93);
    await singNow(page, [{ at: 0, dur: 2.6, midi: note }]);
    await expect(page.getByTestId('outcome')).toBeVisible();
    await page.waitForTimeout(800);
    expect(await seen('voice-graph'), where).toEqual(whole);
    expect(await seen('next'), where).toEqual(whole);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      where,
    ).toBeLessThanOrEqual(0);
  }
});

// ---- what is kept ----------------------------------------------------------------------------

test('the first recording and the latest are kept side by side, can be heard, and can be deleted', async ({
  page,
}) => {
  test.setTimeout(110_000);
  await installRoom(page, { gain: 0 });
  await openFresh(page);
  await withRange(page);
  await openSinging(page, `${TUNE}.1-2`);
  const drill = page.getByTestId('drill-sing-chunk');
  // The first time half of it is too low, then a little better, and then all of it is right.
  const lows = [[0, 2, 4, 6], [1, 3], []];
  let total = 0;
  for (const [i, wrong] of lows.entries()) {
    while (Number(await drill.getAttribute('data-bpm')) < 110)
      await page.getByTestId('tempo-up').click();
    const asked = await singPart(page, { off: (n) => (wrong.includes(n) ? -90 : 0) });
    total = asked.length;
    const first = page.getByTestId('first-take');
    if (i === 0) await expect(first).toHaveCount(0);
    else await expect(first).toContainText(`${total - 4} of ${total}`);
    await again(page);
  }
  // At the marked speed, in the key that was given and without a slip: that is all there is to it.
  expect(await lastTry(page)).toMatchObject({ correct: true, grade: 3 });
  expect(await storedTakes(page)).toHaveLength(2);
  await page.goto('./#/voice');
  const [take, first, latest] = ['take', 'take-first', 'take-latest'].map((id) =>
    page.getByTestId(id),
  ) as [
    ReturnType<Page['getByTestId']>,
    ReturnType<Page['getByTestId']>,
    ReturnType<Page['getByTestId']>,
  ];
  await expect(take).toHaveCount(1);
  await expect(take).toContainText('Morning Round, bars 1 to 2');
  await expect(first).toContainText(`${total - 4} of ${total}`);
  await expect(latest).toContainText(`${total} of ${total}`);
  await expect(latest).toHaveAttribute('aria-pressed', 'true');
  expect(await marksOf(page)).toEqual(Array(total).fill('right'));
  await page.reload();
  await expect(latest).toHaveAttribute('aria-pressed', 'true');
  await first.click();
  expect(await marksOf(page)).toEqual(
    Array.from({ length: total }, (_, i) => (lows[0]!.includes(i) ? 'low' : 'right')),
  );
  const over = await lineOverBars(page);
  for (const i of lows[0]!) expect(over[i], `note ${i + 1}`).toBeLessThan(-60);

  // To be heard after the app was opened again, it has to have been kept.
  const listen = page.getByTestId('take-play');
  const waited = await markWaits(page, 'take-play');
  expect(waited).toBeGreaterThan(450);
  expect(waited).toBeLessThan(950);
  await expect(listen).toHaveAttribute('data-playing', 'yes');
  await recordStart(page);
  await page.waitForTimeout(2000);
  expect((await recordedSound(page)).peak).toBeGreaterThan(0.02);
  await expect(listen).toHaveAttribute('data-playing', 'no', { timeout: 15_000 });
  await expect(page.getByTestId('take-broken')).toHaveCount(0);

  // Going over to the other one stops this one.
  await listen.click();
  await expect(listen).toHaveAttribute('data-playing', 'yes');
  await page.waitForTimeout(1200);
  await latest.click();
  await expect(listen).toHaveAttribute('data-playing', 'no', { timeout: 1500 });
  await page.waitForTimeout(100);
  await recordStart(page);
  await page.waitForTimeout(400);
  expect((await recordedSound(page)).peak).toBeLessThan(0.001);

  // It is drawn as it was judged, whatever counts as near enough today.
  const height = () => page.locator('.vg-bar rect').first().getAttribute('height');
  const usual = await height();
  await choose(page, { singWithin: 100 });
  await page.goto('./#/voice');
  await expect(latest).toHaveAttribute('aria-pressed', 'true');
  expect(await height()).toBe(usual);

  await page.getByTestId('take-remove').click();
  await page.getByRole('button', { name: 'Keep it' }).click();
  await expect(page.getByTestId('take-remove-sure')).toHaveCount(0);
  // What was meant for one recording does not wait for the other.
  await page.getByTestId('take-remove').click();
  await first.click();
  await expect(page.getByTestId('take-remove-sure')).toHaveCount(0);
  await latest.click();
  await page.getByTestId('take-remove').click();
  await page.getByTestId('take-remove-sure').click();
  await expect(latest).toHaveCount(0);
  await expect(take).toContainText(`${total - 4} of ${total} notes on pitch`);
  await page.getByTestId('take-remove').click();
  await page.getByTestId('take-remove-sure').click();
  await expect(page.getByTestId('no-takes')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('no-takes')).toBeVisible();
});

test('the page says what there is to sing, where it lies in the voice, and how far it has come', async ({
  page,
}) => {
  await installClock(page);
  await openFresh(page);
  const learned = ['song.stepping-stones.sing.1-2', 'voice.match'];
  const events = [3, 2, 1].flatMap((back) => [
    ...learned.map((skill, i) => tryOn(back, i, { skill, correct: true })),
    ...(back > 1 ? [tryOn(back, 9, { skill: 'voice.steady', correct: back === 3, level: 6 })] : []),
  ]);
  await withLog(page, events, new Date(2027, 2, 31, 12));
  await withRange(page, 50, 57);
  await page.goto('./#/voice');
  const songs = page.getByTestId('sing-songs').locator('li');
  // The song in hand first, and then those with words.
  await expect(songs.nth(0)).toContainText('Stepping Stones');
  await expect(songs.nth(0)).toContainText(/1 of \d+ parts known/);
  await expect(songs.nth(0).locator('a')).toHaveText('Sing bars 3 to 4');
  await expect(songs.nth(1)).toContainText('With words.');
  await expect(songs.nth(1)).toContainText(/0 of \d+ parts known/);
  await expect(songs.nth(1)).toContainText('For you from D3 to A3.');
  await expect(songs.filter({ hasText: 'more than your easy range' })).not.toHaveCount(0);
  await expect(page.getByTestId('exercise-voice.match')).toContainText('known');
  await expect(page.getByTestId('exercise-voice.steady')).toContainText('learning, best 6 s');
  await expect(page.getByTestId('exercise-voice.slide')).toContainText('new');
});

test('just look: the page names the note that is sung, and nothing is marked or kept', async ({
  page,
}) => {
  await installRoom(page, { gain: 0.4 });
  await openFresh(page);
  await withRange(page);
  await page.goto('./#/voice');
  await page.getByTestId('look').click();
  await page.getByTestId('gate-start').click();
  const note = page.getByTestId('free-note');
  await expect(note).toContainText('Sing or hum anything.');
  const before = (await storedEvents(page)).length;
  await singNow(page, [
    { at: 0, dur: 1.6, midi: 55.3 },
    { at: 1.6, dur: 1.6, midi: 59, joined: true },
  ]);
  await expect(note).toHaveAttribute('data-midi', '55');
  await expect(note).toContainText(/(2|3)\d cents high/);
  await expect(note).toHaveAttribute('data-midi', '59');
  await expect(note).toContainText('Sing or hum anything.');
  expect(await storedEvents(page)).toHaveLength(before);
  await page.getByTestId('look').click();
  await expect(note).toHaveCount(0);
});

test('a microphone that is refused is no dead end: it says what to do, and asks again', async ({
  page,
}) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
  });
  await openFresh(page);
  await withRange(page);
  await page.goto('./#/practise/voice.match');
  const gate = page.getByTestId('mic-gate');
  await expect(gate).toHaveAttribute('data-state', 'off');
  await page.getByTestId('gate-start').click();
  await expect(gate).toHaveAttribute('data-state', 'denied');
  await expect(gate.locator('.note-box')).toBeVisible();
  await expect(page.getByTestId('gate-start')).toBeEnabled();
});

// ---- sessions --------------------------------------------------------------------------------

/** A try written into the record by hand: so many days before the last day of March 2027. */
const tryOn = (
  back: number,
  i: number,
  data: { skill: string; correct: boolean } & Record<string, unknown>,
): StoredEvent => ({
  id: `hand-${back}-${i}`,
  deviceId: 'by-hand',
  t: new Date(2027, 2, 31 - back, 12, 0, i).getTime(),
  type: 'attempt',
  data: { drill: 'by-hand', ms: 1500, day: `2027-03-${31 - back}`, ...data },
});

/** Somebody who can play the beginning of a song, so that singing it is what comes next. */
function played(): StoredEvent[] {
  const skills = [
    ...[60, 62, 64].flatMap((key) => [`reading.treble.${key}`, `keys.treble.${key}`]),
    'song.stepping-stones.notes.1-2',
    'rhythm.pulse',
    'rhythm.one-two',
    'song.stepping-stones.time.1-2',
  ];
  return [3, 2, 1].flatMap((back) =>
    skills.map((skill, i) => tryOn(back, i, { skill, correct: true })),
  );
}

test('sessions bring singing in once a voice has been heard, and it can be skipped for two hours', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installClock(page);
  await installRoom(page, { gain: 0.4 });
  await openFresh(page);
  await withLog(page, played(), new Date(2027, 2, 31, 12));
  /** What a session would hold that began now. */
  const inSession = async () => {
    await page.goto('./#/roadmap');
    await page.goto('./#/settings/sessions');
    await expect(page.getByTestId('next-session')).toBeVisible();
    return page
      .locator('[data-testid="next-session"] .strip-item[title]')
      .evaluateAll((all) => all.map((el) => el.getAttribute('title')!));
  };
  const [match, part] = ['Match a note and hold it', 'Sing bars 1 to 2 of Stepping Stones'];
  // Nobody has sung yet, so nobody is asked to.
  expect(await inSession()).not.toContain(match);
  await withPrefs(page, { micOk: true, voice: { low: 43, high: 62, measuredAt: 0 } });
  expect(await inSession()).toContain(match);

  const drill = page.getByTestId('drill');
  const skill = () => drill.getAttribute('data-skill');
  await page.goto('./#/');
  await page.getByTestId('start-session').click();
  await expect(drill).toBeVisible();
  for (let i = 0; i < 20 && (await skill()) !== 'voice.match'; i += 1) {
    await expect(page.getByTestId('skip-singing')).toHaveCount(0);
    const now = (await skill())!;
    if (await answerDrill(page, now, (await drill.getAttribute('data-drill'))!, true))
      await page.getByTestId('next').click();
    await expect(page.getByTestId('outcome')).toHaveCount(0);
  }
  await expect(page.getByTestId('exercise')).toBeVisible();
  // With one button more, the top of a session still keeps to one row and to the screen, on the smallest phone with the largest letters too.
  const before = page.viewportSize()!;
  for (const [width, size] of [
    [390, 100],
    [320, 140],
  ] as const) {
    await page.setViewportSize({ width, height: 640 });
    await page.evaluate((percent) => {
      const root = document.documentElement;
      root.style.fontSize = '';
      const usual = parseFloat(getComputedStyle(root).fontSize);
      root.style.fontSize = percent === 100 ? '' : `${(usual * percent) / 100}px`;
    }, size);
    const boxes = await page
      .locator('.topbar > *')
      .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
    const where = `${width} wide, letters at ${size} percent`;
    const [line, ...buttons] = boxes;
    expect(buttons.length, where).toBe(3);
    // How far the session has come is shown over the whole width.
    expect(line!.width, where).toBeGreaterThan(width * 0.8);
    for (const [i, box] of buttons.entries()) {
      expect(box.left, where).toBeGreaterThanOrEqual(i > 0 ? buttons[i - 1]!.right : 0);
      expect(box.right, where).toBeLessThanOrEqual(width);
      expect(box.top + box.height / 2, where).toBeCloseTo(
        buttons[0]!.top + buttons[0]!.height / 2,
        0,
      );
    }
  }
  await page.evaluate(() => (document.documentElement.style.fontSize = ''));
  await page.setViewportSize(before);
  const tries = (await storedEvents(page)).filter((e) => e.type === 'attempt').length;
  await page.getByTestId('skip-singing').click();
  await expect(page.getByTestId('exercise')).toHaveCount(0);
  await expect(page.getByTestId('skip-singing')).toHaveCount(0);
  if (await drill.count()) expect(await skill()).not.toMatch(/^voice\.|\.sing\./);
  // It is not held against anybody: nothing was tried, so nothing is written down.
  expect((await storedEvents(page)).filter((e) => e.type === 'attempt')).toHaveLength(tries);
  expect(await inSession()).not.toContain(match);
  // For two hours, also when the app is closed in between, and no longer.
  const later = async (minutes: number) => {
    const before = await page.evaluate(() => Number(localStorage.getItem('test.clockOffsetMs')));
    await travelDays(page, before / 86_400_000 + minutes / 1440);
    return inSession();
  };
  expect(await later(115)).not.toContain(match);
  expect(await later(10)).toContain(match);

  // Whoever has skipped it and then sings of their own accord can sing where they are.
  await page.goto('./#/');
  await page.getByTestId('start-session').click();
  await expect(drill).toBeVisible();
  for (let i = 0; i < 20 && (await skill()) !== 'voice.match'; i += 1) {
    const now = (await skill())!;
    if (await answerDrill(page, now, (await drill.getAttribute('data-drill'))!, true))
      await page.getByTestId('next').click();
    await expect(page.getByTestId('outcome')).toHaveCount(0);
  }
  await page.getByTestId('skip-singing').click();
  expect(await inSession()).not.toContain(match);
  await page.goto('./#/practise/voice.match');
  const [note] = (await yourTurn(page)) as [number];
  await singNow(page, [{ at: 0, dur: 2.6, midi: note }]);
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
  await page.getByTestId('next').click();
  expect(await inSession()).toContain(part);
  await choose(page, { areasOff: ['voice'] });
  expect(await inSession()).not.toContain(part);

  // Now that it has been begun, sessions may also be made of singing and of nothing else.
  await page.goto('./#/settings/sessions');
  for (const area of ['voice', 'keys', 'reading', 'rhythm', 'theory', 'song'])
    await page.getByTestId(`area-${area}`).click();
  await expect(page.getByTestId('area-voice')).toBeDisabled();
  await expect(page.getByTestId('row-areasOff')).toContainText('Voice stays on');
  const left = await inSession();
  expect(left).toEqual(['Hold one note steady on a single breath']);
});
