// The guitar, heard in a real browser: made-up plucked strings are played into
// the page's microphone, and the page has to say what a learner would be told.
// What the ear makes of every chord and of chains of strums is measured in
// tests/guitar.test.ts: here it is the way from the microphone to the page.

import { expect, test, type Page } from '@playwright/test';
import { CHORD_SHAPES, soundingOf } from '../src/engine/guitar/chords';
import { OPEN_STRINGS } from '../src/engine/guitar/strings';
import { pluck, strum } from '../tests/helpers/pluck';
import {
  answerDrill,
  choose,
  installClock,
  openFresh,
  planned,
  storedEvents,
  travelDays,
} from './helpers';
import { audioNow, installRoom, roomSound } from './room';

/** The made-up guitar needs nothing above the app's hearing, and half the samples are half the load. */
const RATE = 24_000;
const hz = (midi: number, cents = 0) => 440 * 2 ** ((midi - 69 + cents / 100) / 12);
const notesOf = (chord: string) => soundingOf(CHORD_SHAPES[chord]!).map(({ midi }) => midi);

/** A strum that is let ring and then damped, as a hand does before the next one. */
function strummed(notes: readonly number[], seconds: number, seed = 1): Float32Array {
  const sound = strum(notes, seconds, { rate: RATE, level: 0.5, seed });
  const fade = Math.round(0.05 * RATE);
  for (let i = 0; i < fade; i += 1) sound[sound.length - 1 - i]! *= i / fade;
  return sound;
}

/** Plays into the room a moment from now, and says when, on the app's audio clock. */
async function play(page: Page, sound: Float32Array): Promise<number> {
  const at = (await audioNow(page)) + 0.2;
  await roomSound(page, at, sound, RATE);
  return at;
}

async function lastTry(page: Page) {
  const all = (await storedEvents(page)).filter((e) => e.type === 'attempt');
  return all.at(-1)?.data ?? null;
}

/** Opens an exercise and switches the microphone on where the page asks for it. */
async function openGuitar(page: Page, skill: string): Promise<void> {
  await page.goto('./#/');
  await page.goto(`./#/practise/${skill}`);
  await expect(page.getByTestId('practise')).toBeVisible();
}

const listen = async (page: Page) => {
  const gate = page.getByTestId('gate-start');
  if (await gate.isVisible()) await gate.click();
  await expect(page.getByTestId('guitar-gate')).toHaveCount(0);
};

test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(10_000);
  // Headphones: nothing of what the app plays comes back into the microphone.
  await installRoom(page, { gain: 0 });
  await openFresh(page);
});

test('the tuner names the string, says which way to turn its peg, and ticks a string only when it is in tune', async ({
  page,
}) => {
  await page.getByTestId('link-guitar').click();
  await expect(page.getByTestId('guitar')).toBeVisible();
  await page.getByTestId('open-tuner').click();
  await page.getByTestId('gate-start').click();
  await expect(page.getByTestId('tuner-says')).toContainText('Pluck one string');

  // The fifth string, a little flat.
  await play(page, pluck(hz(45, -18), 2.2, { rate: RATE, level: 0.4 }));
  await expect(page.getByTestId('tuner-says')).toContainText(
    /Fifth string, A\. Too low by 1[789] hundredths of a semitone\. Tighten/,
  );
  await expect(page.getByTestId('tuner-string-5')).toHaveClass(/sounding/);
  const cents = Number(await page.getByTestId('tuner-dial').getAttribute('data-cents'));
  expect(Math.abs(cents + 18)).toBeLessThan(2);
  await expect(page.getByTestId('tuner')).toHaveAttribute('data-done', '');
  await expect(page.getByTestId('tuner-which')).toHaveCount(0);

  // The same string far off, as new strings are: it may as well be the string beside it.
  await expect(page.getByTestId('tuner-says')).toContainText('Pluck one string');
  await play(page, pluck(hz(45, -180), 1.5, { rate: RATE, level: 0.4, seed: 3 }));
  await expect(page.getByTestId('tuner-says')).toContainText('Too low by 1.8 semitones');
  await expect(page.getByTestId('tuner-which')).toContainText('Tap the name of the string');
  await expect(page.getByTestId('tuner-says')).toContainText('Pluck one string');

  // As practice: all six, each within five hundredths, and the exercise is done by itself.
  await openGuitar(page, 'guitar.tune');
  await listen(page);
  const from = (await audioNow(page)) + 0.3;
  for (const [i, midi] of OPEN_STRINGS.entries())
    await roomSound(
      page,
      from + i * 1.5,
      pluck(hz(midi, i % 2 ? 3 : -3), 1.3, { rate: RATE, level: 0.4, seed: i + 1 }),
      RATE,
    );
  await expect(page.getByTestId('outcome')).toContainText('All six strings are in tune', {
    timeout: 20_000,
  });
  expect(await lastTry(page)).toMatchObject({ skill: 'guitar.tune', correct: true, source: 'mic' });
});

test('a chord from memory: a string that did not sound is named and not counted, another chord is named and counted, the chord itself is right', async ({
  page,
}) => {
  await openGuitar(page, 'guitar.chord.Em');
  await expect(page.getByTestId('chord-box-Em')).toBeVisible();
  await page.getByTestId('try-it').click();
  await listen(page);
  await expect(page.getByTestId('chord-listening')).toBeVisible();
  // From memory: the shape is not on the page while it is asked for.
  await expect(page.getByTestId('chord-box-Em')).toHaveCount(0);

  // The third string is touched by a finger and does not sound: E minor without its G.
  await play(page, strummed([40, 47, 52, 59, 64], 2));
  await expect(page.getByTestId('chord-hint')).toContainText(
    'No G was heard: that is the third string.',
  );
  expect(await lastTry(page)).toBeNull();

  // A finger too many: E major.
  await page.waitForTimeout(600);
  await play(page, strummed(notesOf('E'), 2, 2));
  const outcome = page.getByTestId('outcome');
  await expect(outcome).toHaveAttribute('data-right', 'no');
  await expect(outcome).toContainText(
    'That was E major. E minor has the third string open, not at fret 1.',
  );
  expect(await lastTry(page)).toMatchObject({
    skill: 'guitar.chord.Em',
    correct: false,
    expected: 'Em',
    got: 'E',
  });

  await page.getByTestId('next').click();
  await page.getByTestId('again').click();
  await listen(page);
  await expect(page.getByTestId('chord-listening')).toBeVisible();
  await page.waitForTimeout(600);
  await play(page, strummed(notesOf('Em'), 2, 3));
  await expect
    .poll(() => lastTry(page))
    .toMatchObject({ skill: 'guitar.chord.Em', correct: true, source: 'mic' });
});

test('one-minute changes: the minute begins with the first strum, every change is counted, and the count is kept as the best', async ({
  page,
}) => {
  test.setTimeout(150_000);
  await openGuitar(page, 'guitar.change.Em-Am');
  await listen(page);
  await expect(page.getByTestId('change-waiting')).toBeVisible();

  // Thirty-six strums, one and a half seconds apart: thirty-five changes, and the minute runs out after them.
  const STRUMS = 36;
  const from = (await audioNow(page)) + 0.4;
  for (let i = 0; i < STRUMS; i += 1)
    await roomSound(page, from + i * 1.5, strummed(notesOf(i % 2 ? 'Am' : 'Em'), 1.4, i + 1), RATE);

  const drill = page.getByTestId('drill-guitar-change');
  await expect(drill).toHaveAttribute('data-phase', 'run');
  await expect(page.getByTestId('change-count')).toHaveText('3', { timeout: 15_000 });
  await expect(page.getByTestId('change-result')).toContainText(`${STRUMS - 1} changes`, {
    timeout: 90_000,
  });
  await expect(page.getByTestId('change-result')).toContainText('Thirty is the mark');
  expect(await lastTry(page)).toMatchObject({
    skill: 'guitar.change.Em-Am',
    correct: true,
    grade: 3,
    level: STRUMS - 1,
  });

  await page.getByTestId('next').click();
  await page.goto('./#/guitar');
  await expect(page.getByTestId('change-Em-Am')).toContainText(
    `Best so far: ${STRUMS - 1} in a minute`,
  );
});

test('strumming is held against the beat, a note is found by tapping the fretboard, and nothing played is nothing counted', async ({
  page,
}) => {
  test.setTimeout(90_000);
  // Down on every beat, at eighty: sixteen strums after a bar of clicks.
  await openGuitar(page, 'guitar.strum.downs');
  const drill = page.getByTestId('drill-guitar-strum');
  await expect(drill).toHaveAttribute('data-bpm', '80');
  await listen(page);
  await page.getByTestId('start-run').click();
  await expect(drill).not.toHaveAttribute('data-origin-audio', '');
  const origin = Number(await drill.getAttribute('data-origin-audio'));
  for (let beat = 0; beat < 16; beat += 1)
    await roomSound(page, origin + beat * 0.75, strummed(notesOf('Em'), 0.7, beat + 1), RATE);
  await expect
    .poll(() => lastTry(page), { timeout: 30_000 })
    .toMatchObject({ skill: 'guitar.strum.downs', correct: true, wrong: 0, total: 16 });

  // The same exercise with the guitar left in its case: no strum, no failed try.
  await openGuitar(page, 'guitar.strum.down-up');
  await listen(page);
  await page.getByTestId('start-run').click();
  await expect(page.getByTestId('uncounted')).toBeVisible({ timeout: 30_000 });
  expect(await lastTry(page)).toMatchObject({ skill: 'guitar.strum.downs' });

  // Middle C lies on the second string at the first fret. Tapping needs no guitar.
  await openGuitar(page, 'guitar.note.60');
  await expect(page.getByTestId('teach')).toContainText('the second string at fret 1');
  await expect(page.getByTestId('find-octave')).toContainText('sounds as C4');
  await page.getByTestId('try-it').click();
  await page.getByTestId('place-3-0').click();
  await expect(page.getByTestId('outcome')).toContainText('You tapped G3');
  expect(await lastTry(page)).toMatchObject({
    skill: 'guitar.note.60',
    correct: false,
    expected: 'C4',
    got: 'G3',
    source: 'screen',
  });
  await page.getByTestId('next').click();
  await page.getByTestId('again').click();
  await page.getByTestId('place-2-1').click();
  await expect
    .poll(() => lastTry(page))
    .toMatchObject({ skill: 'guitar.note.60', correct: true, got: 'C4' });
});

test('a chord that is due comes into a session, and “Skip guitar” leaves it out for now without a failed try', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installClock(page);
  await choose(page, { lessonSeconds: 0, secondLooks: 0 });
  await openGuitar(page, 'guitar.chord.Em');
  await page.getByTestId('try-it').click();
  await listen(page);
  await expect(page.getByTestId('chord-listening')).toBeVisible();
  await play(page, strummed(notesOf('Em'), 2));
  await expect.poll(() => lastTry(page)).toMatchObject({ skill: 'guitar.chord.Em', correct: true });

  // Nothing of the guitar comes by itself, and what has been tried comes back when it is due.
  const title = 'Play the Em chord from memory';
  await page.goto('./#/');
  expect(await planned(page)).not.toContain(title);
  await travelDays(page, 30);
  expect(await planned(page)).toContain(title);

  const drill = page.getByTestId('drill');
  const skill = () => drill.getAttribute('data-skill');
  await page.goto('./#/');
  await page.getByTestId('start-session').click();
  await expect(drill).toBeVisible();
  for (let i = 0; i < 20 && (await skill()) !== 'guitar.chord.Em'; i += 1) {
    await expect(page.getByTestId('skip-guitar')).toHaveCount(0);
    const now = (await skill())!;
    if (await answerDrill(page, now, (await drill.getAttribute('data-drill'))!, true))
      await page.getByTestId('next').click();
    await expect(page.getByTestId('outcome')).toHaveCount(0);
  }
  await expect(page.getByTestId('drill-guitar-chord')).toBeVisible();

  // The guitar is in another room.
  const tries = (await storedEvents(page)).filter((e) => e.type === 'attempt').length;
  await page.getByTestId('skip-guitar').click();
  await expect(page.getByTestId('drill-guitar-chord')).toHaveCount(0);
  expect((await storedEvents(page)).filter((e) => e.type === 'attempt')).toHaveLength(tries);
  await page.goto('./#/');
  expect(await planned(page)).not.toContain(title);
});
