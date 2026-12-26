// Two hands: tapped with a finger of each, played at one's own speed, and in
// time; with the keys on the screen, through a cable and through a microphone.

import { expect, test, type Page } from '@playwright/test';
import { handsAbc, HANDS_SETS } from '../src/content/hands';
import { handsPassage, type Moment, type Passage, type Side } from '../src/engine/hands/meet';
import { parseScore } from '../src/engine/score/score';
import { builtInSongs } from '../src/engine/songs/library';
import { RATE as STRINGS_RATE } from '../src/engine/transcribe/picture';
import { strings } from '../tests/helpers/recordings';
import {
  installMidi,
  keptSettings,
  midiSend,
  offTheSide,
  openFresh,
  perform,
  storedEvents,
  type TimedAction,
} from './helpers';
import {
  audioNow,
  installRoom,
  isMicOn,
  pullOutMic,
  recordedSound,
  recordStart,
  roomSound,
} from './room';

const PART = 'song.two-hands.hands.1-2';
const song = builtInSongs().find(({ id }) => id === 'two-hands')!;
const drill = (page: Page) => page.locator('.drill');
const attr = async (page: Page, name: string) => (await drill(page).getAttribute(name))!;

/** The bars of the song as the page lays them out at the speed it is set to. */
const barsAt = (bpm: number): Passage => handsPassage(song.score, 1, 2, bpm);
/** The two bars that the tapping drill has drawn. */
async function patternOn(page: Page): Promise<Passage> {
  const set = HANDS_SETS.find(({ id }) => id === 'hold')!;
  const pattern = set.patterns[Number(await attr(page, 'data-pattern'))]!;
  const score = parseScore(handsAbc(set.meter, pattern));
  return handsPassage(score, 1, 2, Number(await attr(page, 'data-bpm')));
}

const tapsOf = (moments: readonly Moment[], how: (side: Side) => Partial<TimedAction> | null) =>
  moments.flatMap(({ ms, notes }) =>
    notes.flatMap(({ side }): TimedAction[] => {
      const one = how(side);
      return one ? [{ kind: 'tap', ...one, at: ms + (one.at ?? 0) }] : [];
    }),
  );
/** Keys down and up again on the pretend keyboard, at the moments of the passage. */
const cableOf = (moments: readonly Moment[], sides: readonly Side[] = ['right', 'left']) =>
  moments.flatMap(({ ms, notes }) =>
    notes
      .filter(({ side }) => sides.includes(side))
      .flatMap(({ midi }): TimedAction[] => [
        { kind: 'midi', at: ms, bytes: [0x90, midi, 80] },
        { kind: 'midi', at: ms + 150, bytes: [0x80, midi, 0] },
      ]),
  );

async function openPart(page: Page, way: 'wait' | 'time' = 'wait'): Promise<void> {
  await page.goto(`./#/practise/${PART}`);
  await expect(drill(page)).toBeVisible();
  if ((await attr(page, 'data-way')) !== way) await page.getByTestId(`way-${way}`).click();
  await expect(drill(page)).toHaveAttribute('data-way', way);
}
async function plugIn(page: Page): Promise<void> {
  await page.goto('./#/setup');
  await page.getByTestId('midi-start').click();
  await expect(page.getByTestId('midi-inputs')).toContainText('Test Keyboard');
}
const right = (page: Page) => page.getByTestId('outcome');
const score = async (page: Page, side: Side) => {
  const at = page.getByTestId(`score-${side}`);
  return `${await at.getAttribute('data-right')} of ${await at.getAttribute('data-total')}`;
};

test('tapping with two fingers: the two buttons or two keys, how far apart the hands are, and a hand that is left out', async ({
  page,
}) => {
  await openFresh(page);
  await page.goto('./#/time');
  await expect(page.getByTestId('two-hands-card').locator('.tile')).toHaveCount(7);
  await page.getByTestId('hands-hold').click();
  await expect(page.getByTestId('hands-how')).toBeVisible();
  // Before it has begun the buttons do nothing.
  await expect(page.getByTestId('pad-left')).toBeDisabled();

  // On the keys F and J, and the left hand is a little late each time.
  let bars = await patternOn(page);
  // (Two of its five rhythms have only two places for both hands: too few to speak of a habit.)
  while (bars.moments.filter(({ turn }) => turn === 'both').length < 3) {
    await page.goto('./#/time');
    await page.getByTestId('hands-hold').click();
    await expect(drill(page)).toBeVisible();
    bars = await patternOn(page);
  }
  const both = tapsOf(bars.moments, (side) =>
    side === 'right' ? { kind: 'press', press: 'j' } : { kind: 'press', press: 'f', at: 55 },
  );
  const playing = perform(page, 'drill-hands-tap', both);
  await page.getByTestId('start-run').click();
  await playing;
  await expect(right(page)).toHaveAttribute('data-right', 'yes');
  const count = (side: Side) =>
    bars.moments.flatMap(({ notes }) => notes).filter((note) => note.side === side).length;
  expect(await score(page, 'right')).toBe(`${count('right')} of ${count('right')}`);
  expect(await score(page, 'left')).toBe(`${count('left')} of ${count('left')}`);
  const apart = Number(await page.getByTestId('apart').getAttribute('data-apart'));
  expect(apart).toBeGreaterThan(40);
  expect(apart).toBeLessThan(70);
  await expect(page.getByTestId('apart')).toContainText('the left one usually comes');

  // Once more, and only one hand taps: that is not enough, however well it does.
  await page.getByTestId('next').click();
  await page.getByTestId('again').click();
  await expect(drill(page)).toHaveAttribute('data-phase', 'ready');
  await expect(page.getByTestId('hands-how')).toHaveCount(0);
  bars = await patternOn(page);
  const alone = perform(
    page,
    'drill-hands-tap',
    tapsOf(bars.moments, (side) => (side === 'right' ? { pad: 'pad-right' } : null)),
  );
  await page.getByTestId('start-run').click();
  await alone;
  await expect(right(page)).toHaveAttribute('data-right', 'no');
  expect(await score(page, 'left')).toBe(`0 of ${count('left')}`);
  expect(await score(page, 'right')).toBe(`${count('right')} of ${count('right')}`);
  const tries = (await storedEvents(page)).filter(({ type }) => type === 'attempt');
  expect(tries.map(({ data }) => (data as { correct: boolean }).correct)).toEqual([true, false]);
});

test('hearing it first is no try, and the two hands are two notes far apart', async ({ page }) => {
  await installRoom(page, { gain: 0 });
  await openFresh(page);
  await page.goto('./#/practise/hands.hold');
  await page.getByTestId('hear-run').click();
  await expect(drill(page)).toHaveAttribute('data-demo', 'yes');
  await recordStart(page);
  await expect(page.getByTestId('pad-right')).toBeDisabled();
  // Both begin together, so both of their notes are to be heard: E5 and E3.
  await expect(drill(page)).toHaveAttribute('data-phase', 'play');
  await expect
    .poll(async () => (await recordedSound(page, [659.26, 164.81])).levels.map((x) => x > 0.01))
    .toEqual([true, true]);
  await page.getByTestId('stop-run').click();
  await expect(drill(page)).toHaveAttribute('data-phase', 'ready');
  await expect(right(page)).toHaveCount(0);
  expect((await storedEvents(page)).filter(({ type }) => type === 'attempt')).toEqual([]);
});

test('the app waits: every key of a place in any order, a wrong one is named, and next time it is in time', async ({
  page,
}) => {
  await openFresh(page);
  await openPart(page);
  await expect(page.getByTestId('hands-input')).toHaveAttribute('data-by', 'screen');
  const { moments } = barsAt(80);
  await expect(drill(page)).toHaveAttribute('data-total', String(moments.length));
  for (const [i, { notes }] of moments.entries()) {
    await expect(drill(page)).toHaveAttribute('data-index', String(i));
    // First the lowest one and then the others. At one place a strange key comes in between.
    const keys = notes.map(({ midi }) => midi).sort((a, b) => a - b);
    if (i === 1) {
      // (Right behind a right key it would count as having come along with that one.)
      await page.waitForTimeout(120);
      await page.getByTestId(`key-${keys[0]! + 1}`).click();
      await expect(page.getByTestId('slip')).toContainText('Still to come:');
    }
    for (const [n, midi] of keys.entries()) {
      await page.getByTestId(`key-${midi}`).click();
      if (n < keys.length - 1) await expect(drill(page)).toHaveAttribute('data-index', String(i));
    }
  }
  await expect(right(page)).toHaveAttribute('data-right', 'yes');
  await expect(right(page)).toContainText('with 1 wrong key on the way');
  await expect(right(page)).toContainText('Next time it is played in time.');
  await page.getByTestId('next').click();
  await openFresh(page);
  await page.goto(`./#/practise/${PART}`);
  await expect(drill(page)).toHaveAttribute('data-way', 'time');
});

test('through the cable: at one’s own speed, in time, and with a hand that is left out', async ({
  page,
}) => {
  await installMidi(page);
  await openFresh(page);
  await plugIn(page);
  await openPart(page);
  await expect(page.getByTestId('hands-input')).toHaveAttribute('data-by', 'cable');
  await expect(page.getByTestId('hands-ear')).toHaveCount(0);
  for (const { notes } of barsAt(80).moments)
    for (const { midi } of notes) {
      await midiSend(page, [0x90, midi, 80]);
      await midiSend(page, [0x80, midi, 0]);
    }
  await expect(right(page)).toHaveAttribute('data-right', 'yes');
  await expect(right(page)).toContainText('came down together');
  await page.getByTestId('next').click();

  await openFresh(page);
  await plugIn(page);
  await openPart(page, 'time');
  for (const [sides, isRight] of [
    [['right', 'left'], 'yes'],
    [['right'], 'no'],
  ] as const) {
    const { moments } = barsAt(Number(await attr(page, 'data-bpm')));
    const playing = perform(page, 'drill-hands-chunk', cableOf(moments, sides));
    await page.getByTestId('start-run').click();
    await playing;
    await expect(right(page)).toHaveAttribute('data-right', isRight);
    await expect(page.getByTestId('by-ear')).toHaveCount(0);
    const left = moments.flatMap(({ notes }) => notes).filter(({ side }) => side === 'left').length;
    expect(await score(page, 'left')).toBe(`${isRight === 'yes' ? left : 0} of ${left}`);
    await page.getByTestId('next').click();
    if (isRight === 'yes') await page.getByTestId('again').click();
  }
});

test.describe('through the microphone', () => {
  /** Somebody at an instrument in the room strikes these keys together. */
  const strike = async (page: Page, midis: readonly number[]) =>
    roomSound(
      page,
      (await audioNow(page)) + 0.15,
      strings(
        midis.map((midi) => ({ midi, from: 0, to: 0.7 })),
        0.9,
      ),
      STRINGS_RATE,
    );

  test('the app waits and hears both hands, names a wrong key, and is not taken in by its own sound', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await installRoom(page, { gain: 0.5 });
    await openFresh(page);
    await openPart(page);
    await page.getByTestId('hands-ear').click();
    await expect(page.getByTestId('hands-input')).toHaveAttribute('data-by', 'microphone');
    expect(await isMicOn(page)).toBe(true);
    await expect.poll(async () => (await keptSettings(page)).micKeys).toBe(true);

    // The app plays the bars itself, and hears itself do so: that is nobody's playing.
    await page.getByTestId('hear-both').click();
    await expect
      .poll(async () => await page.getByTestId('ear-strip').getAttribute('data-heard'))
      .not.toBe('');

    await page.waitForTimeout(3000);
    await expect(drill(page)).toHaveAttribute('data-index', '0');
    await page.getByTestId('hear-stop').click();
    await expect(page.getByTestId('hear-stop')).toHaveCount(0);
    await page.waitForTimeout(500);

    const { moments } = barsAt(80);
    for (const [i, { notes }] of moments.entries()) {
      await expect(drill(page)).toHaveAttribute('data-index', String(i));
      const keys = notes.map(({ midi }) => midi);
      if (i === 1) {
        // A key that nobody asked for, by itself.
        await strike(page, [78]);
        await expect(page.getByTestId('slip')).toContainText('Still to come:');
      }
      await strike(page, keys);
      if (i < moments.length - 1)
        await expect(drill(page)).toHaveAttribute('data-index', String(i + 1));
    }
    await expect(right(page)).toHaveAttribute('data-right', 'yes');
    const [last] = (await storedEvents(page)).filter(({ type }) => type === 'attempt').slice(-1);
    expect(last!.data).toMatchObject({ skill: PART, source: 'mic', wrong: 1 });
  });

  test('in time, with the metronome coming back through the room, and with a hand that is left out', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await installRoom(page, { gain: 0.4, delayMs: 90 });
    await openFresh(page);
    await openPart(page, 'time');
    await page.getByTestId('hands-ear').click();
    await expect(page.getByTestId('hands-input')).toHaveAttribute('data-by', 'microphone');
    for (const [sides, isRight] of [
      [['right', 'left'], 'yes'],
      [['left'], 'no'],
    ] as const) {
      const { moments, timeline } = barsAt(Number(await attr(page, 'data-bpm')));
      await page.getByTestId('start-run').click();
      await expect(drill(page)).toHaveAttribute('data-phase', 'count');
      await expect(drill(page)).not.toHaveAttribute('data-origin-audio', '');
      const origin = Number(await attr(page, 'data-origin-audio'));
      const sound = strings(
        moments.flatMap(({ ms, notes }) =>
          notes
            .filter(({ side }) => (sides as readonly Side[]).includes(side))
            .map(({ midi, beats }) => ({
              midi,
              from: ms / 1000,
              to: ms / 1000 + (beats * timeline.beatMs * 0.8) / 1000,
            })),
        ),
        timeline.lengthMs / 1000 + 0.3,
      );
      await roomSound(page, origin, sound, STRINGS_RATE);
      await expect(right(page)).toHaveAttribute('data-right', isRight, {
        timeout: timeline.lengthMs + 12_000,
      });
      await expect(page.getByTestId('by-ear')).toContainText('The microphone listened.');
      const total = moments
        .flatMap(({ notes }) => notes)
        .filter(({ side }) => side === 'right').length;
      const got = Number(await page.getByTestId('score-right').getAttribute('data-right'));
      if (isRight === 'yes') expect(got).toBe(total);
      else expect(got).toBeLessThanOrEqual(1);
      await page.getByTestId('next').click();
      if (isRight === 'yes') await page.getByTestId('again').click();
    }
  });

  test('is switched off again, is said to be gone when it is pulled out, and is no dead end where it is refused', async ({
    page,
  }) => {
    await installRoom(page, { gain: 0 });
    await openFresh(page);
    await openPart(page);
    const input = page.getByTestId('hands-input');
    await page.getByTestId('hands-ear').click();
    await expect(input).toHaveAttribute('data-by', 'microphone');
    await page.getByTestId('hands-ear').click();
    await expect(input).toHaveAttribute('data-by', 'screen');
    await expect(page.getByTestId('ear-strip')).toHaveCount(0);
    await expect.poll(async () => (await keptSettings(page)).micKeys).toBe(false);

    await page.getByTestId('hands-ear').click();
    await expect(input).toHaveAttribute('data-by', 'microphone');
    await pullOutMic(page);
    await expect(page.getByTestId('ear-trouble')).toBeVisible();
    await expect(input).toHaveAttribute('data-by', 'screen');

    // Refused: said in words, and the keys on the screen are still there.
    await page.evaluate(() => {
      navigator.mediaDevices.getUserMedia = () =>
        Promise.reject(new DOMException('no', 'NotAllowedError'));
    });
    await page.getByTestId('hands-ear').click();
    await expect(page.getByTestId('ear-trouble')).toContainText(/microphone/i);
    for (const { notes } of barsAt(80).moments)
      for (const { midi } of notes) await page.getByTestId(`key-${midi}`).click();
    await expect(right(page)).toHaveAttribute('data-right', 'yes');
  });
});

test('nothing hangs over the side of a small phone, and the keys and both rows are in sight at once', async ({
  page,
}) => {
  await installRoom(page, { gain: 0 });
  await page.setViewportSize({ width: 320, height: 640 });
  await openFresh(page);
  await page.goto('./#/practise/hands.hold');
  await expect(page.getByTestId('pad-left')).toBeVisible();
  expect(await offTheSide(page)).toEqual([]);
  await openPart(page);
  expect(await offTheSide(page)).toEqual([]);
  await page.getByTestId('hands-ear').click();
  await expect(page.getByTestId('ear-strip')).toBeVisible();
  expect(await offTheSide(page)).toEqual([]);
  await page.getByTestId('way-time').click();
  await expect(drill(page)).toHaveAttribute('data-way', 'time');
  expect(await offTheSide(page)).toEqual([]);
  await page.getByTestId('start-run').click();
  await expect(drill(page)).toHaveAttribute('data-phase', 'count');
  expect(await offTheSide(page)).toEqual([]);
  // On a phone of the usual size the tiles and the keys stand on one screen while it is played.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByTestId('braid')).toBeInViewport({ ratio: 0.98 });
  await expect(page.locator('.keys').first()).toBeInViewport({ ratio: 0.98 });
});
