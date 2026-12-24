// Slice 3, Time. The plan's test: play the full page at 80, then at 116.
//
// Everything here runs on simulated input. Taps and keys are made at exact
// moments inside the page; the keyboard cable is a pretend one that stamps
// each key with its time, as a real one does; and the microphone listens to
// a pretend room, in which the app's own clicks come back from the speakers
// after a delay. The tunes are made up for these tests.

import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { parseChord } from '../src/engine/music/chords';
import { loadSong } from '../src/engine/songs/library';
import { passageTimeline, patternTimeline, type Timeline } from '../src/engine/time/timeline';
import {
  hz,
  installMidi,
  leftHand,
  perform,
  runMs,
  skillTimeline,
  storedDocs,
  storedEvents,
  tapTimed,
  type TimedAction,
} from './helpers';
import { installRoom, recordStart, recordedClicks, roomPlay, roomSet } from './room';

/** A small, repeatable unevenness, as a person has: between -spread and +spread milliseconds. */
const wobble = (i: number, spread = 10) => (((i * 37) % 21) - 10) * (spread / 10);

async function timingOnDevice(
  page: Page,
): Promise<Record<string, { offset: number; how: string }>> {
  const docs = await storedDocs(page, 'device');
  return ((docs[0]?.data as { timing?: Record<string, { offset: number; how: string }> })?.timing ??
    {}) as Record<string, { offset: number; how: string }>;
}

async function openRhythm(page: Page, id: string): Promise<Timeline> {
  await page.goto(`./#/practise/rhythm.${id}`);
  const root = page.getByTestId('drill-tap-rhythm');
  await expect(root).toHaveAttribute('data-set', id);
  return patternTimeline(
    (await root.getAttribute('data-meter'))!,
    (await root.getAttribute('data-pattern'))!,
    Number(await root.getAttribute('data-bpm')),
  );
}

/** Starts the rhythm on the screen, does what `actions` says, and waits for the result. */
async function tapRun(page: Page, timeline: Timeline, actions: TimedAction[]): Promise<void> {
  await page.getByTestId('start-run').click();
  await perform(page, 'drill-tap-rhythm', actions);
  await expect(page.getByTestId('outcome')).toBeVisible({ timeout: runMs(timeline) });
}

async function report(page: Page) {
  const strip = page.getByTestId('timing-strip');
  const run = page.getByTestId('run-report');
  const number = async (name: string) => Number(await strip.getAttribute(name));
  return {
    hits: await number('data-hits'),
    missed: await number('data-missed'),
    extras: await number('data-extras'),
    wrongPitch: await number('data-wrong-pitch'),
    total: await number('data-total'),
    median: await number('data-median'),
    spread: await number('data-spread'),
    basis: await run.getAttribute('data-basis'),
    source: await run.getAttribute('data-source'),
    offset: Number(await run.getAttribute('data-offset')),
  };
}

/** How each note of the result is drawn, read from the browser: the shapes, which do not depend on the colours. */
function stripShapes(
  page: Page,
): Promise<{ state: string; dot: string; track: string; label: string }[]> {
  return page.locator('[data-testid="timing-strip"] .timing-cell').evaluateAll((cells) =>
    cells.map((cell) => {
      const dot = cell.querySelector('.timing-dot');
      const style = dot ? getComputedStyle(dot) : null;
      return {
        state: cell.getAttribute('data-state') ?? '',
        dot: !style
          ? 'none'
          : parseFloat(style.borderTopLeftRadius) === 0
            ? 'square'
            : style.backgroundColor === 'rgba(0, 0, 0, 0)'
              ? 'ring'
              : 'round',
        track: getComputedStyle(cell.querySelector('.timing-track')!).borderTopStyle,
        label: cell.querySelector('.timing-label')!.textContent ?? '',
      };
    }),
  );
}

/** Leaves the result of a practice round and starts the same skill again. */
async function again(page: Page): Promise<void> {
  await page.getByTestId('next').click();
  await page.getByTestId('again').click();
  await expect(page.getByTestId('outcome')).toHaveCount(0);
}

test('the metronome clicks on the exact sample, higher on the first beat, and follows the tempo', async ({
  page,
}) => {
  await installRoom(page);
  await page.goto('./#/time');
  await page.getByTestId('metro-slider').fill('120');
  await expect(page.getByTestId('metro-bpm')).toHaveAttribute('data-bpm', '120');
  await page.getByTestId('metro-bar-3').click();
  await page.getByTestId('metro-toggle').click();
  await expect(page.getByTestId('metronome')).toHaveAttribute('data-running', 'yes');
  await recordStart(page);
  await page.waitForTimeout(5200);
  // The first and last clicks may have been cut by the start and end of the recording.
  const heard = (await recordedClicks(page)).slice(1, -1);
  expect(heard.length).toBeGreaterThanOrEqual(7);
  const gaps = heard.slice(1).map((c, i) => (c.at - heard[i]!.at) * 1000);
  // 120 beats a minute is one click every 500 ms. A timer-driven metronome would be out by several ms.
  // (Measured when this test was written: no gap was out by more than one sample, 0.023 ms.)
  for (const gap of gaps) expect(Math.abs(gap - 500)).toBeLessThan(0.1);
  const span = (heard[heard.length - 1]!.at - heard[0]!.at) * 1000;
  expect(Math.abs(span - (heard.length - 1) * 500)).toBeLessThan(0.1);
  // Three beats in a bar: every third click is the higher one.
  const high = heard.map((c) => c.hz > 4950);
  for (const c of heard) expect(Math.abs(c.hz - (c.hz > 4950 ? 5500 : 4400))).toBeLessThan(150);
  const first = high.indexOf(true);
  expect(first).toBeGreaterThanOrEqual(0);
  high.forEach((isHigh, i) => expect(isHigh).toBe((i - first) % 3 === 0));
  // The lights follow the beat.
  await expect(page.getByTestId('metronome').getByTestId('beat-lights')).not.toHaveAttribute(
    'data-beat',
    '',
  );

  // A new tempo takes over without a stumble.
  await page.getByTestId('metro-slider').fill('90');
  await page.waitForTimeout(700);
  await recordStart(page);
  await page.waitForTimeout(3600);
  const slower = (await recordedClicks(page)).slice(1, -1);
  expect(slower.length).toBeGreaterThanOrEqual(3);
  slower
    .slice(1)
    .forEach((c, i) =>
      expect(Math.abs((c.at - slower[i]!.at) * 1000 - 60_000 / 90)).toBeLessThan(0.1),
    );

  // Stopped means silent.
  await page.getByTestId('metro-toggle').click();
  await page.waitForTimeout(500);
  await recordStart(page);
  await page.waitForTimeout(1500);
  expect(await recordedClicks(page)).toEqual([]);

  // Turned right down, the beat is still kept and shown, without a sound.
  await page.getByTestId('metro-volume').fill('0');
  await page.getByTestId('metro-toggle').click();
  await recordStart(page);
  await page.waitForTimeout(1600);
  expect(await recordedClicks(page)).toEqual([]);
  await expect(page.getByTestId('metronome').getByTestId('beat-lights')).not.toHaveAttribute(
    'data-beat',
    '',
  );
  await page.getByTestId('metro-toggle').click();

  // Tapping sets the speed: six taps half a second apart is 120.
  await tapTimed(page, 'metro-tap', 6, 500);
  const tapped = Number(await page.getByTestId('metro-bpm').getAttribute('data-bpm'));
  expect(Math.abs(tapped - 120)).toBeLessThanOrEqual(2);
});

test('rhythm tapping learns where your taps fall, then marks you against the click itself', async ({
  page,
}) => {
  test.setTimeout(120_000);
  // A steady beat, every tap about 30 ms after the click, as a real device and finger might be.
  let timeline = await openRhythm(page, 'pulse');
  await expect(page.getByTestId('tap-how')).toContainText('count-in');
  await tapRun(
    page,
    timeline,
    timeline.onsets.map((o, i) => ({ at: o.ms + 30 + wobble(i), kind: 'tap' })),
  );
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
  let r = await report(page);
  expect(r).toMatchObject({ hits: 8, missed: 0, extras: 0, total: 8, basis: 'run', source: 'pad' });
  // Nothing had been measured, so the run was marked on evenness, and it taught the app the usual offset.
  await expect(page.getByTestId('basis')).toContainText('marked on its evenness');
  await expect(page.getByTestId('learned-offset')).toContainText('after the click');
  let timing = await timingOnDevice(page);
  expect(timing.touch!.how).toBe('drill');
  expect(Math.abs(timing.touch!.offset - 30)).toBeLessThan(8);
  const learned = timing.touch!.offset;

  // The four note lengths, tapped with the same habit: now marked against the click, and the habit is taken off.
  await page.getByTestId('next').click();
  timeline = await openRhythm(page, 'three-four');
  expect(timeline.onsets.some((o) => o.beats >= 3)).toBe(true);
  await tapRun(
    page,
    timeline,
    timeline.onsets.map((o, i) => ({ at: o.ms + 30 + wobble(i), kind: 'tap' })),
  );
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
  r = await report(page);
  expect(r.basis).toBe('stored');
  expect(r.hits).toBe(r.total);
  expect(Math.abs(r.offset - learned)).toBeLessThan(0.11);
  expect(Math.abs(r.median)).toBeLessThan(12);
  await expect(page.getByTestId('basis')).toContainText('Marked against the click itself');

  // Rushing: every tap 70 ms ahead of the learner's usual place. Still inside each note's window, and it is said.
  await page.getByTestId('next').click();
  timeline = await openRhythm(page, 'pulse');
  await tapRun(
    page,
    timeline,
    timeline.onsets.map((o, i) => ({ at: o.ms - 40 + wobble(i, 5), kind: 'tap' })),
  );
  r = await report(page);
  expect(r).toMatchObject({ hits: 8, basis: 'stored' });
  expect(Math.abs(r.median + 70)).toBeLessThan(12);
  await expect(page.getByTestId('timing-notes')).toContainText('ahead of the click');
  await expect(page.getByTestId('timing-notes')).toContainText('rushing');
  // A habit already measured is not measured again by a drill.
  await expect(page.getByTestId('learned-offset')).toHaveCount(0);

  // A changed sound path: steady taps 100 ms later than they used to be. The run is marked on evenness, and the app says why.
  await again(page);
  await tapRun(
    page,
    timeline,
    timeline.onsets.map((o, i) => ({ at: o.ms + 130 + wobble(i, 5), kind: 'tap' })),
  );
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
  await expect(page.getByTestId('basis')).toHaveAttribute('data-basis', 'stale');
  await expect(page.getByTestId('basis')).toContainText('has probably changed');

  // The space bar is a different way in, with its own measurement.
  await again(page);
  await tapRun(
    page,
    timeline,
    timeline.onsets.map((o, i) => ({ at: o.ms + 12 + wobble(i, 5), kind: 'space' })),
  );
  r = await report(page);
  expect(r).toMatchObject({ hits: 8, source: 'keys', basis: 'run' });
  await expect(page.getByTestId('learned-offset')).toContainText('the computer keyboard');
  timing = await timingOnDevice(page);
  expect(Math.abs(timing.keys!.offset - 12)).toBeLessThan(8);
  expect(Math.abs(timing.touch!.offset - learned)).toBeLessThan(0.01);

  // Every run is in the log, the last one too, although its result is still on the screen.
  const attempts = (await storedEvents(page)).filter((e) => e.type === 'attempt');
  expect(attempts.map((a) => a.data.skill)).toEqual([
    'rhythm.pulse',
    'rhythm.three-four',
    'rhythm.pulse',
    'rhythm.pulse',
    'rhythm.pulse',
  ]);
  expect(attempts[0]!.data).toMatchObject({
    drill: 'tap-rhythm',
    correct: true,
    grade: 3,
    wrong: 0,
    total: 8,
    source: 'pad',
  });
});

test('a long note cut short, and a tap on a tied note, are named for what they are', async ({
  page,
}) => {
  test.setTimeout(90_000);
  // Three-beat and four-beat notes, with the note after each long one played a beat too soon.
  let timeline = await openRhythm(page, 'three-four');
  const hurried = timeline.onsets.map((o, i) => ({
    at: (o.previousBeats >= 2 ? o.ms - timeline.beatMs : o.ms) + wobble(i, 5),
    kind: 'tap' as const,
  }));
  await tapRun(page, timeline, hurried);
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'no');
  let r = await report(page);
  const long = timeline.onsets.filter((o) => o.previousBeats >= 2).length;
  expect(r.missed).toBe(long);
  expect(r.extras).toBe(long);
  await expect(page.getByTestId('timing-notes')).toContainText('came in early');
  await expect(page.getByTestId('timing-notes')).toContainText('keep counting inside the note');
  await expect(page.getByTestId('outcome')).toContainText('come round again');

  // Ties: every pattern in this set ties a note across the bar line. Tapping the tied note again is one tap too many.
  await page.getByTestId('next').click();
  timeline = await openRhythm(page, 'tie');
  const barLine = timeline.beatsPerBar * timeline.beatMs;
  expect(timeline.onsets.some((o) => Math.abs(o.ms - barLine) < 1)).toBe(false);
  await tapRun(page, timeline, [
    ...timeline.onsets.map((o, i) => ({ at: o.ms + wobble(i, 5), kind: 'tap' as const })),
    { at: barLine, kind: 'tap' },
  ]);
  r = await report(page);
  expect(r).toMatchObject({ hits: r.total, missed: 0, extras: 1 });
  await expect(page.getByTestId('timing-notes')).toContainText('still sounding');
  await expect(page.getByTestId('timing-notes')).toContainText('struck once and then held');

  // The same rhythm with the tie held is right.
  await again(page);
  timeline = patternTimeline(
    '4/4',
    (await page.getByTestId('drill-tap-rhythm').getAttribute('data-pattern'))!,
    80,
  );
  await tapRun(
    page,
    timeline,
    timeline.onsets.map((o, i) => ({ at: o.ms + wobble(i, 5), kind: 'tap' })),
  );
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
  expect(await report(page)).toMatchObject({ extras: 0, missed: 0 });

  // Hearing it first changes nothing in the record, and taps during it do not count.
  await again(page);
  await page.getByTestId('hear-run').click();
  await expect(page.getByTestId('drill-tap-rhythm')).toHaveAttribute('data-demo', 'yes');
  await expect(page.getByTestId('tap-pad')).toBeDisabled();
  await expect(page.getByTestId('drill-tap-rhythm')).toHaveAttribute('data-phase', 'ready', {
    timeout: 15_000,
  });
  await expect(page.getByTestId('outcome')).toHaveCount(0);
  const attempts = (await storedEvents(page)).filter((e) => e.type === 'attempt');
  expect(attempts.length).toBe(3);
});

test('tapping along on the Time page measures the usual gap and keeps it for this device', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.goto('./#/time');
  await expect(page.getByTestId('cal-touch')).toContainText('not measured');
  const along = page.getByTestId('tap-along');
  const taps = (shift: (i: number) => number, count = 16): TimedAction[] =>
    Array.from({ length: count }, (_, i) => ({ at: i * 600 + shift(i), kind: 'tap' as const }));

  // Sixteen clicks at 100 a minute, each tapped about 60 ms late.
  await page.getByTestId('cal-start').click();
  await perform(
    page,
    'tap-along',
    taps((i) => 60 + wobble(i)),
  );
  const calReport = page.getByTestId('cal-report');
  await expect(calReport).toHaveAttribute('data-ok', 'yes', { timeout: 15_000 });
  await expect(calReport).toHaveAttribute('data-kind', 'touch');
  const measured = Number(await calReport.getAttribute('data-offset'));
  expect(Math.abs(measured - 60)).toBeLessThan(8);
  await expect(calReport).toContainText('12 taps');
  await expect(page.getByTestId('cal-touch')).toHaveAttribute('data-how', 'tap-along');
  await expect(page.getByTestId('cal-touch')).toContainText('late');
  await expect(along).toHaveAttribute('data-state', 'done');

  // Ragged tapping teaches nothing, and what was measured is kept.
  await page.getByTestId('cal-start').click();
  await perform(
    page,
    'tap-along',
    taps((i) => ((i * 97) % 240) - 120),
  );
  await expect(calReport).toHaveAttribute('data-reason', 'uneven', { timeout: 15_000 });
  await expect(calReport).toContainText('Nothing was saved');
  // So does stopping after a few taps.
  await page.getByTestId('cal-start').click();
  await perform(
    page,
    'tap-along',
    taps(() => 60, 7),
  );
  await expect(calReport).toHaveAttribute('data-reason', 'too-few', { timeout: 15_000 });
  expect(Number(await page.getByTestId('cal-touch').getAttribute('data-offset'))).toBeCloseTo(
    measured,
    1,
  );

  // It belongs to this device and survives a reload.
  await page.reload();
  await expect(page.getByTestId('cal-touch')).toHaveAttribute('data-how', 'tap-along');
  expect((await timingOnDevice(page)).touch!.offset).toBeCloseTo(measured, 1);

  // A rhythm tapped with the same lateness is then marked against the click and found on time.
  const timeline = await openRhythm(page, 'one-two');
  await tapRun(
    page,
    timeline,
    timeline.onsets.map((o, i) => ({ at: o.ms + 60 + wobble(i), kind: 'tap' })),
  );
  const r = await report(page);
  expect(r.basis).toBe('stored');
  expect(r.hits).toBe(r.total);
  expect(Math.abs(r.median)).toBeLessThan(12);

  // Forgetting it is one tap.
  await page.goto('./#/time');
  await page.getByTestId('forget-touch').click();
  await expect(page.getByTestId('cal-touch')).toContainText('not measured');
  expect((await timingOnDevice(page)).touch).toBeUndefined();
});

test('the round-trip check times the click from speakers to microphone, and the click is not taken for playing', async ({
  page,
}) => {
  await installRoom(page, { delayMs: 60, gain: 0.5 });
  await page.goto('./#/time');
  const loop = page.getByTestId('loop-report');
  const check = async () => {
    await page.getByTestId('loop-start').click();
    await expect(page.getByTestId('round-trip')).toHaveAttribute('data-state', 'running');
    await expect(page.getByTestId('round-trip')).toHaveAttribute('data-state', 'done', {
      timeout: 15_000,
    });
  };

  await check();
  await expect(loop).toHaveAttribute('data-ok', 'yes');
  await expect(loop).toHaveAttribute('data-n', '10');
  const near = Number(await loop.getAttribute('data-delay'));
  // The room's 60 ms plus whatever the browser's own pipes add. Steady from click to click.
  expect(near).toBeGreaterThan(60);
  expect(near).toBeLessThan(200);
  expect(Number(await loop.getAttribute('data-spread'))).toBeLessThan(6);
  // The click arrived loud at its own pitch, and almost nothing of it got past the filter.
  expect(Number(await loop.getAttribute('data-click-level'))).toBeGreaterThan(0.05);
  expect(Number(await loop.getAttribute('data-leak'))).toBeLessThan(0.008);
  await expect(loop).toHaveAttribute('data-mistaken', '0');
  await expect(page.getByTestId('leak-line')).toContainText('No click was taken for playing');
  await expect(page.getByTestId('cal-mic')).toHaveAttribute('data-how', 'loopback');
  expect(Number(await page.getByTestId('cal-mic').getAttribute('data-offset'))).toBeCloseTo(
    near,
    0,
  );

  // Move the microphone "100 ms further away": the measurement moves by 100 ms.
  await roomSet(page, { delayMs: 160 });
  await check();
  await expect(loop).toHaveAttribute('data-ok', 'yes');
  const far = Number(await loop.getAttribute('data-delay'));
  // (Measured when this test was written: 81.8 and 181.8 ms, steady to half a millisecond.)
  expect(Math.abs(far - near - 100)).toBeLessThan(5);
  expect(Number(await page.getByTestId('cal-mic').getAttribute('data-offset'))).toBeCloseTo(far, 0);

  // Headphones: nothing comes back. The app says so, and keeps what it had.
  await roomSet(page, { gain: 0 });
  await check();
  await expect(loop).toHaveAttribute('data-ok', 'no');
  await expect(loop).toHaveAttribute('data-reason', 'not-heard');
  await expect(loop).toContainText('headphones');
  expect(Number(await page.getByTestId('cal-mic').getAttribute('data-offset'))).toBeCloseTo(far, 0);
});

const TEST_PAGE = `X:1
T:Test Page
M:4/4
L:1/4
Q:1/4=116
K:C
C D E F | G2 E2 | F E D C | D4 |
E F G A | G2 E2 | F3 D | C4 |
G2 A2 | G F E D | E3 C | D4- |
D2 E2 | F E D C | D2 B,2 | C4 |]
`;

test("the plan's test: the full page at 80, then at 116", async ({ page }) => {
  test.setTimeout(240_000);
  const song = loadSong({
    id: 'test-page',
    title: 'Test Page',
    abc: TEST_PAGE,
    source: 'made up for this test',
    origin: 'mine',
  });
  const skill = `song.test-page.time.${song.plan.rootId}`;
  expect(song.plan.rootId).toBe('1-16');

  await installMidi(page);
  await page.goto('./#/setup');
  await page.getByTestId('midi-start').click();
  await expect(page.getByTestId('midi-inputs')).toContainText('Test Keyboard');
  await page.goto('./#/add');
  const file = test.info().outputPath('test-page.abc');
  writeFileSync(file, TEST_PAGE);
  await page.getByTestId('song-file').setInputFiles(file);
  await page.getByTestId('add-practise').click();
  await expect(page.getByTestId('song')).toBeVisible();

  await page.goto(`./#/practise/${skill}`);
  const drill = page.getByTestId('drill-play-time');
  // A tune marked at 116 is offered in steps: 80, 92, 104, 116. The first offer is the slowest.
  await expect(drill).toHaveAttribute('data-target', '116');
  await expect(drill).toHaveAttribute('data-bpm', '80');
  for (const step of [80, 92, 104, 116])
    await expect(page.getByTestId(`tempo-${step}`)).toBeVisible();
  await expect(page.getByTestId('time-how')).toContainText('the beat does not wait');

  const play = async (bpm: number) => {
    const timeline = passageTimeline(song.score, 1, 16, bpm);
    expect(timeline.onsets.length).toBe(37);
    await page.getByTestId('start-run').click();
    await perform(
      page,
      'drill-play-time',
      timeline.onsets.map((o, i) => ({
        at: o.ms + wobble(i, 12),
        kind: 'midi' as const,
        bytes: [0x90, o.midi!, 80],
      })),
    );
    await expect(page.getByTestId('outcome')).toBeVisible({ timeout: runMs(timeline) });
  };

  // The full page at 80.
  await play(80);
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
  await expect(page.getByTestId('outcome')).toContainText('Through at 80');
  await expect(page.getByTestId('outcome')).toContainText('marked at 116; the next step is 92');
  expect(await report(page)).toMatchObject({
    hits: 37,
    missed: 0,
    extras: 0,
    wrongPitch: 0,
    source: 'midi',
  });
  await page.getByTestId('next').click();
  await expect(page.getByTestId('practise-result')).toContainText('Through');

  // Then at 116. The next offer would be 92; the tempo is the learner's to choose.
  await page.getByTestId('again').click();
  await expect(drill).toHaveAttribute('data-bpm', '92');
  await expect(page.getByTestId('tempo-line')).toContainText('your best so far is 80');
  await page.getByTestId('tempo-116').click();
  await expect(drill).toHaveAttribute('data-bpm', '116');
  await play(116);
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
  await expect(page.getByTestId('outcome')).toContainText(
    'All of it in time at 116, the speed the tune is marked at',
  );
  expect(await report(page)).toMatchObject({ hits: 37, missed: 0, extras: 0, wrongPitch: 0 });
  await page.getByTestId('next').click();
  await expect(page.getByTestId('practise-result')).toBeVisible();

  // The log holds both runs: a pass below the marked speed counts as "hard", at the marked speed as "good".
  const attempts = (await storedEvents(page)).filter(
    (e) => e.type === 'attempt' && e.data.skill === skill,
  );
  expect(attempts.length).toBe(2);
  expect(attempts[0]!.data).toMatchObject({
    drill: 'play-time',
    correct: true,
    grade: 2,
    level: 80,
    wrong: 0,
    total: 37,
    source: 'midi',
  });
  expect(attempts[1]!.data).toMatchObject({
    correct: true,
    grade: 3,
    level: 116,
    wrong: 0,
    total: 37,
  });
  // And the best tempo is shown where the song is.
  await page.goto('./#/time');
  await expect(page.getByTestId('tune-best-test-page')).toHaveText('116');
  await page.goto('./#/song/test-page');
  await expect(page.getByTestId(`practise-${skill}`)).toContainText('116');
});

test('on the on-screen keys: wrong notes are named, logged against the note, and a miss brings the tempo down', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const skill = 'song.stepping-stones.time.1-2';
  await page.goto(`./#/practise/${skill}`);
  const drill = page.getByTestId('drill-play-time');
  // Marked at 88: the steps are 60, 72, 80, 88.
  await expect(drill).toHaveAttribute('data-bpm', '60');
  let timeline = skillTimeline(skill, 60);
  // C D E2 | E D C2 with the two D's played as F: two wrong notes out of six.
  await page.getByTestId('start-run').click();
  await perform(
    page,
    'drill-play-time',
    timeline.onsets.map((o, i) => ({
      at: o.ms + wobble(i, 8),
      kind: 'key' as const,
      midi: o.midi === 62 ? 65 : o.midi!,
    })),
  );
  await expect(page.getByTestId('outcome')).toBeVisible({ timeout: runMs(timeline) });
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'no');
  expect(await report(page)).toMatchObject({
    hits: 4,
    wrongPitch: 2,
    missed: 0,
    extras: 0,
    total: 6,
  });
  await expect(page.getByTestId('outcome')).toContainText('4 of 6 in time at 60');
  // Shape, not only colour: a wrong note is a square, with a cross before the letter that was played.
  let shapes = await stripShapes(page);
  expect(shapes.map((s) => s.state)).toEqual(['hit', 'wrong', 'hit', 'hit', 'wrong', 'hit']);
  for (const cell of shapes)
    expect(cell).toMatchObject(
      cell.state === 'wrong'
        ? { dot: 'square', track: 'solid', label: '✗F' }
        : { dot: 'round', track: 'solid' },
    );
  expect(shapes.filter((s) => s.state === 'hit').some((s) => s.label.startsWith('✗'))).toBe(false);
  await page.getByTestId('next').click();
  // The log is written before the result card shows, so wait for the card before reading it.
  await expect(page.getByTestId('practise-result')).toBeVisible();
  let events = (await storedEvents(page)).filter((e) => e.type === 'attempt');
  expect(events).toHaveLength(2);
  expect(events.find((e) => e.data.skill === skill)!.data).toMatchObject({
    correct: false,
    grade: 1,
    wrong: 2,
    total: 6,
    expected: 'D4',
    got: 'F4',
    level: 60,
  });
  // The wrong note is also evidence about finding that note on the keys.
  expect(events.find((e) => e.data.skill === 'keys.treble.62')!.data).toMatchObject({
    correct: false,
    drill: 'inside:play-time',
    practice: true,
    expected: 'D4',
    got: 'F4',
  });

  // A second miss in a row: nothing played after the first note.
  await page.getByTestId('again').click();
  await expect(drill).toHaveAttribute('data-bpm', '60');
  await page.getByTestId('start-run').click();
  await perform(page, 'drill-play-time', [{ at: timeline.onsets[0]!.ms, kind: 'key', midi: 60 }]);
  await expect(page.getByTestId('outcome')).toBeVisible({ timeout: runMs(timeline) });
  expect(await report(page)).toMatchObject({ hits: 1, missed: 5 });
  // A note left out is an empty box with a dashed edge.
  shapes = await stripShapes(page);
  expect(shapes.map((s) => [s.state, s.dot, s.track])).toEqual([
    ['hit', 'round', 'solid'],
    ...Array.from({ length: 5 }, () => ['missed', 'none', 'dashed']),
  ]);
  await page.getByTestId('next').click();

  // After two misses in a row the offer drops below the lowest step: 85 per cent of 60, to the nearest four.
  await page.getByTestId('again').click();
  await expect(drill).toHaveAttribute('data-bpm', '52');
  // The learner can still pick any tempo: up four at a time, or a step.
  await page.getByTestId('tempo-up').click();
  await expect(drill).toHaveAttribute('data-bpm', '56');
  await page.getByTestId('tempo-72').click();
  await expect(drill).toHaveAttribute('data-bpm', '72');
  // Stopping a run that has gone wrong costs nothing: no result, nothing logged.
  await page.getByTestId('start-run').click();
  await expect(drill).toHaveAttribute('data-phase', 'count');
  await page.getByTestId('stop-run').click();
  await expect(drill).toHaveAttribute('data-phase', 'ready');
  // Then the passage played right at 72.
  timeline = skillTimeline(skill, 72);
  await page.getByTestId('start-run').click();
  await perform(
    page,
    'drill-play-time',
    timeline.onsets.map((o, i) => ({
      at: o.ms + wobble(i, 8),
      kind: 'key' as const,
      midi: o.midi!,
    })),
  );
  await expect(page.getByTestId('outcome')).toBeVisible({ timeout: runMs(timeline) });
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
  await expect(page.getByTestId('outcome')).toContainText('Through at 72');
  await page.getByTestId('next').click();
  await expect(page.getByTestId('practise-result')).toBeVisible();
  events = (await storedEvents(page)).filter((e) => e.type === 'attempt' && e.data.skill === skill);
  expect(events.map((e) => [e.data.correct, e.data.level])).toEqual([
    [false, 60],
    [false, 60],
    [true, 72],
  ]);
});

test('through the microphone: notes are timed from their start, the click is ignored, and the app does not hear itself', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await installRoom(page, { delayMs: 80, gain: 0.5 });
  // First the round trip, so that the microphone can be marked against the click.
  await page.goto('./#/time');
  await page.getByTestId('loop-start').click();
  await expect(page.getByTestId('loop-report')).toHaveAttribute('data-ok', 'yes', {
    timeout: 15_000,
  });
  const trip = Number(await page.getByTestId('loop-report').getAttribute('data-delay'));

  const skill = 'song.stepping-stones.time.1-2';
  await page.goto(`./#/practise/${skill}`);
  const drill = page.getByTestId('drill-play-time');
  await expect(drill).toHaveAttribute('data-bpm', '60');
  const timeline = skillTimeline(skill, 60);

  // "Hear it in time" plays the passage through the speakers. It comes back in through the microphone and must not count.
  await page.getByTestId('hear-run').click();
  await expect(drill).toHaveAttribute('data-demo', 'yes');
  await expect(drill).toHaveAttribute('data-phase', 'ready', { timeout: 20_000 });
  await expect(page.getByTestId('outcome')).toHaveCount(0);
  await page.waitForTimeout(1200);

  // A player in the room: each note struck about on the click, dying away like a piano note. The clicks are in the room too.
  await page.getByTestId('start-run').click();
  await expect(drill).not.toHaveAttribute('data-origin-audio', '');
  const origin = Number(await drill.getAttribute('data-origin-audio'));
  await roomPlay(
    page,
    timeline.onsets.map((o, i) => ({
      at: origin + (o.ms + wobble(i, 10)) / 1000,
      hz: hz(o.midi!),
      dur: (o.beats * timeline.beatMs * 0.7) / 1000,
    })),
  );
  await expect(page.getByTestId('outcome')).toBeVisible({ timeout: runMs(timeline) });
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
  const r = await report(page);
  // Six notes found, none missing, and not one of the twelve clicks taken for a note.
  expect(r).toMatchObject({
    hits: 6,
    missed: 0,
    extras: 0,
    wrongPitch: 0,
    source: 'mic',
    basis: 'stored',
  });
  expect(Math.abs(r.offset - trip)).toBeLessThan(0.11);
  // Marked against the click itself: the middle of the run sits within a few hundredths of a second of it.
  expect(Math.abs(r.median)).toBeLessThan(25);
  expect(r.spread).toBeLessThan(25);
  await page.getByTestId('next').click();

  // The same notes played a fifth of a second late are heard as late, not as right.
  await page.getByTestId('again').click();
  await page.getByTestId('tempo-60').click();
  await page.getByTestId('start-run').click();
  await expect(drill).toHaveAttribute('data-phase', 'count');
  const second = Number(await drill.getAttribute('data-origin-audio'));
  expect(second).toBeGreaterThan(origin);
  await roomPlay(
    page,
    timeline.onsets.map((o) => ({
      at: second + (o.ms + 200) / 1000,
      hz: hz(o.midi!),
      dur: (o.beats * timeline.beatMs * 0.7) / 1000,
    })),
  );
  await expect(page.getByTestId('outcome')).toBeVisible({ timeout: runMs(timeline) });
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'no');
  expect((await report(page)).hits).toBe(0);
  await page.getByTestId('next').click();

  // Wait mode with "Hear it": the app's own notes come back through the microphone and are not taken for the learner's.
  await page.goto('./#/practise/song.stepping-stones.notes.1-2');
  const wait = page.getByTestId('drill-wait-chunk');
  await expect(wait).toHaveAttribute('data-index', '0');
  await page.getByTestId('listen').click();
  await page.waitForTimeout(6500);
  await expect(wait).toHaveAttribute('data-index', '0');
  await expect(page.getByTestId('slip')).toHaveCount(0);
  // Then the learner plays it, and every note is followed.
  const now = await page.evaluate(() =>
    (window as unknown as { __audioNow: () => number }).__audioNow(),
  );
  await roomPlay(
    page,
    timeline.onsets.map((o, i) => ({
      at: now + 0.3 + i * 0.55,
      hz: hz(o.midi!),
      dur: 0.4,
    })),
  );
  await expect(wait).toHaveAttribute('data-index', '6', { timeout: 15_000 });
});

test('left-hand chords over the cable: fingered, single finger, or from the backing band', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const skill = 'song.stepping-stones.chords.1-4';
  await installMidi(page);
  // Without the cable the drill says what it needs.
  await page.goto(`./#/practise/${skill}`);
  await expect(page.getByTestId('needs-input')).toContainText('keyboard cable');
  await page.goto('./#/setup');
  await page.getByTestId('midi-start').click();
  await expect(page.getByTestId('midi-inputs')).toContainText('Test Keyboard');
  await page.goto(`./#/practise/${skill}`);
  await expect(page.getByTestId('needs-input')).toHaveCount(0);
  const drill = page.getByTestId('drill-chords-chunk');
  // The left hand is everything below the tune's lowest note, middle C.
  await expect(drill).toHaveAttribute('data-split', '60');
  await expect(page.getByTestId('chords-how')).toContainText('below C4');
  await page.getByTestId('tempo-88').click();
  const timeline = skillTimeline(skill, 88);
  expect(timeline.chords.map((c) => `${c.symbol}@${c.bar}`)).toEqual(['C@1', 'G@3', 'C@4']);
  const melody: TimedAction[] = timeline.onsets.map((o, i) => ({
    at: o.ms + wobble(i, 8),
    kind: 'midi',
    bytes: [0x90, o.midi!, 80],
  }));
  const key = (at: number, midi: number, channel = 1): TimedAction => ({
    at,
    kind: 'midi',
    bytes: [0x90 + channel - 1, midi, 70],
  });
  const run = async (left: TimedAction[]) => {
    await page.getByTestId('start-run').click();
    await perform(page, 'drill-chords-chunk', [...melody, ...left]);
    await expect(page.getByTestId('outcome')).toBeVisible({ timeout: runMs(timeline) });
  };
  const outcomes = () =>
    page
      .getByTestId('chord-report')
      .locator('li')
      .evaluateAll((items) =>
        items.map((li) => `${li.getAttribute('data-outcome')}:${li.getAttribute('data-by')}`),
      );

  // Fingered: the chord's own three notes, a few hundredths of a second apart, as a hand lands.
  await run(
    timeline.chords.flatMap((spot) =>
      leftHand(spot.chord, 60).map((midi, n) => key(spot.ms - 15 + n * 12, midi)),
    ),
  );
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
  expect(await outcomes()).toEqual(['right:fingered', 'right:fingered', 'right:fingered']);
  expect(await report(page)).toMatchObject({ hits: 11, extras: 0, wrongPitch: 0 });
  await again(page);

  // Single finger: one key names the chord. C3 for C, G2 for G.
  await page.getByTestId('tempo-88').click();
  await run(timeline.chords.map((spot) => key(spot.ms + 10, spot.chord.root === 0 ? 48 : 43)));
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
  expect(await outcomes()).toEqual([
    'right:single-finger',
    'right:single-finger',
    'right:single-finger',
  ]);
  await again(page);

  // The keyboard's own backing: bass on channel 2, chord on channel 3, drums on 10. No left-hand keys at all.
  await page.getByTestId('tempo-88').click();
  await run(
    timeline.chords.flatMap((spot) => [
      key(spot.ms + 5, 36 + spot.chord.root, 2),
      ...leftHand(spot.chord, 72).map((midi) => key(spot.ms + 8, midi, 3)),
      key(spot.ms, 36, 10),
      key(spot.ms + 6, 42, 10),
    ]),
  );
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
  expect(await outcomes()).toEqual(['right:backing', 'right:backing', 'right:backing']);
  await expect(page.getByTestId('chord-report')).toContainText("from the keyboard's backing");
  await again(page);

  // A wrong chord is named, and a chord left out is noticed.
  await page.getByTestId('tempo-88').click();
  const f = parseChord('F')!;
  await run([
    ...leftHand(timeline.chords[0]!.chord, 60).map((midi) => key(timeline.chords[0]!.ms, midi)),
    ...leftHand(f, 60).map((midi) => key(timeline.chords[1]!.ms, midi)),
  ]);
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'no');
  expect(await outcomes()).toEqual(['right:fingered', 'wrong:fingered', 'missed:']);
  await expect(page.getByTestId('chord-report')).toContainText('Bar 3, G: the app read F');
  await expect(page.getByTestId('chord-report')).toContainText('Bar 4, C: left out');
  // The tune was perfect, and that does not carry the chords: each hand has to pass on its own.
  await expect(page.getByTestId('outcome')).toContainText(
    'At 88: 11 of 11 notes of the tune in time, and 1 of 3 chords right',
  );
  await page.getByTestId('next').click();
  await expect(page.getByTestId('practise-result')).toBeVisible();

  const attempts = (await storedEvents(page)).filter(
    (e) => e.type === 'attempt' && e.data.skill === skill,
  );
  expect(attempts.map((a) => a.data.correct)).toEqual([true, true, true, false]);
  // Eleven notes and three chords: the mark covers both hands.
  expect(attempts[0]!.data).toMatchObject({
    total: 14,
    wrong: 0,
    level: 88,
    drill: 'chords-chunk',
  });
  expect(attempts[3]!.data).toMatchObject({ total: 14, wrong: 2 });
});

test('the Time page is reached from the roadmap, and the page of limits says what was and was not proven', async ({
  page,
}) => {
  await page.goto('./#/roadmap');
  await page.getByTestId('place-time').click();
  await expect(page.getByTestId('time')).toBeVisible();
  await expect(page.getByTestId('fair-marks')).toContainText('not a measurement of the device');
  for (const id of ['pulse', 'one-two', 'three-four', 'tie', 'rest'])
    await expect(page.getByTestId(`rhythm-${id}`)).toBeVisible();
  await page.getByTestId('rhythm-tie').click();
  await expect(page.getByTestId('drill-tap-rhythm')).toHaveAttribute('data-set', 'tie');
  await page.goto('./#/about');
  await expect(page.getByTestId('about-timing')).toContainText(
    'never been run through a real speaker',
  );
});
