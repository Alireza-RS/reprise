// Both hands inside Obsidian. What is different there: the second ear and its
// helper beside the page, the clock and the keys of a window of its own, and
// that closing the tab lets go of the microphone.

import type { Page } from '@playwright/test';
import { perform, storedEvents, type TimedAction } from '../e2e/helpers';
import { audioNow, installRoom, isMicOn, roomSound } from '../e2e/room';
import { handsAbc, HANDS_SETS } from '../src/content/hands';
import { handsPassage } from '../src/engine/hands/meet';
import { parseScore } from '../src/engine/score/score';
import { builtInSongs } from '../src/engine/songs/library';
import { RATE as STRINGS_RATE } from '../src/engine/transcribe/picture';
import { strings } from '../tests/helpers/recordings';
import { expect, test, VAULT_DATABASE } from './obsidian';

const PART = 'song.two-hands.hands.1-2';
const song = builtInSongs().find(({ id }) => id === 'two-hands')!;
const drill = (page: Page) => page.locator('.drill');
const attr = async (page: Page, name: string) => (await drill(page).getAttribute(name))!;
const attempts = async (page: Page) =>
  (await storedEvents(page, VAULT_DATABASE)).filter(({ type }) => type === 'attempt');

test('without a cable the app hears both hands and waits for them, and closing the tab lets go of the microphone', async ({
  obsidian,
}) => {
  test.setTimeout(150_000);
  const { page } = obsidian;
  await installRoom(page, { gain: 0.5 }, 'now');
  await obsidian.openApp();
  await obsidian.show(`practise/${PART}`);
  await expect(drill(page)).toHaveAttribute('data-way', 'wait');
  await page.getByTestId('hands-ear').click();
  await expect(page.getByTestId('hands-input')).toHaveAttribute('data-by', 'microphone');
  const { moments } = handsPassage(song.score, 1, 2, 80);
  for (const [i, { notes }] of moments.entries()) {
    await expect(drill(page)).toHaveAttribute('data-index', String(i));
    const sound = strings(
      notes.map(({ midi }) => ({ midi, from: 0, to: 0.7 })),
      0.9,
    );
    await roomSound(page, (await audioNow(page)) + 0.15, sound, STRINGS_RATE);
    if (i < moments.length - 1)
      await expect(drill(page)).toHaveAttribute('data-index', String(i + 1));
  }
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
  expect((await attempts(page)).at(-1)!.data).toMatchObject({
    skill: PART,
    source: 'mic',
    wrong: 0,
  });
  expect(await isMicOn(page)).toBe(true);
  await obsidian.closeTabs();
  await expect.poll(() => isMicOn(page)).toBe(false);
});

test('in a window of its own two fingers are timed by the clock of that window, and both hands are heard in time', async ({
  obsidian,
}) => {
  test.setTimeout(150_000);
  const { page } = obsidian;
  await installRoom(page, { gain: 0.4, delayMs: 60 }, 'now');
  await obsidian.openApp();
  await obsidian.show('time');
  await expect(page.getByTestId('two-hands-card')).toBeVisible();
  const opened = page.context().waitForEvent('page');
  await obsidian.command('workspace:move-to-new-window');
  const own = await opened;

  // On the keys F and J, with the left hand a little late each time.
  await own.getByTestId('hands-eighths').click();
  await expect(drill(own)).toHaveAttribute('data-phase', 'ready');
  const set = HANDS_SETS.find(({ id }) => id === 'eighths')!;
  const pattern = set.patterns[Number(await attr(own, 'data-pattern'))]!;
  const bars = handsPassage(
    parseScore(handsAbc(set.meter, pattern)),
    1,
    2,
    Number(await attr(own, 'data-bpm')),
  );
  const both = bars.moments.flatMap(({ ms, notes }) =>
    notes.map(({ side }): TimedAction =>
      side === 'right'
        ? { kind: 'press', press: 'j', at: ms }
        : { kind: 'press', press: 'f', at: ms + 55 },
    ),
  );
  await own.getByTestId('start-run').click();
  await perform(own, 'drill-hands-tap', both);
  await expect(own.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
  expect((await attempts(page)).at(-1)!.data).toMatchObject({ correct: true });
  const apart = Number(await own.getByTestId('apart').getAttribute('data-apart'));
  expect(apart).toBeGreaterThan(40);
  expect(apart).toBeLessThan(70);

  // And by ear, in time with the metronome.
  await obsidian.show(`practise/${PART}`);
  await own.getByTestId('way-time').click();
  await own.getByTestId('hands-ear').click();
  await expect(own.getByTestId('hands-input')).toHaveAttribute('data-by', 'microphone');
  const { moments, timeline } = handsPassage(song.score, 1, 2, Number(await attr(own, 'data-bpm')));
  await own.getByTestId('start-run').click();
  await expect(drill(own)).not.toHaveAttribute('data-origin-audio', '');
  const origin = Number(await attr(own, 'data-origin-audio'));
  await roomSound(
    page,
    origin,
    strings(
      moments.flatMap(({ ms, notes }) =>
        notes.map(({ midi, beats }) => ({
          midi,
          from: ms / 1000,
          to: (ms + 0.8 * beats * timeline.beatMs) / 1000,
        })),
      ),
      timeline.lengthMs / 1000 + 0.3,
    ),
    STRINGS_RATE,
  );
  await expect(own.getByTestId('outcome')).toHaveAttribute('data-right', 'yes', {
    timeout: timeline.lengthMs + 12_000,
  });
  await expect(own.getByTestId('by-ear')).toBeVisible();
});
