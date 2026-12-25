// A recording into notes inside Obsidian. What is different there: the helpers
// that listen beside the page, the clock of a window of its own, and where the
// notes go in the end, which is the owner's vault.

import type { Page } from '@playwright/test';
import { hz, perform } from '../e2e/helpers';
import { facts, fileOf, openPlayed, played, recording } from '../e2e/recordings';
import { audioNow, installRoom, isMicOn, roomPlay } from '../e2e/room';
import type { SongRecord } from '../src/engine/songs/library';
import { parseScore, performVoice, type Score } from '../src/engine/score/score';
import { expect, test } from './obsidian';

const tuneOf = (score: Score) =>
  performVoice(score, 0).map(({ note, startTick }) => [startTick, note.midi, note.durTicks]);

/** Counts the helpers that the page starts from now on, and those that did not come. */
const countHelpers = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { helpers: number; Worker: typeof Worker };
    w.helpers = 0;
    w.Worker = class extends w.Worker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        this.addEventListener('message', () => (w.helpers += 1), { once: true });
      }
    };
  });
const helpers = (page: Page) =>
  page.evaluate(() => (window as unknown as { helpers: number }).helpers);

test('a recording is heard by helpers beside the page, and its notes are kept in the vault', async ({
  obsidian,
}) => {
  test.setTimeout(150_000);
  let { page } = obsidian;
  await obsidian.openApp();
  await obsidian.show('add');
  await page.getByTestId('from-recording').click();
  await countHelpers(page);
  const { score } = await openPlayed(page, 'stepping-stones', { seed: 3 }, '7. stepping about.wav');
  // (One that is asked for nothing says nothing.)
  expect(await helpers(page)).toBeGreaterThan(0);
  expect(await facts(page)).toMatchObject({ meter: '4/4', key: 'C major' });
  await page.getByTestId('to-editor').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  // Closed in the middle: the page is there again, and it still knows where its notes come from.
  await expect.poll(() => obsidian.record()?.docs.some((doc) => doc.kind === 'draft')).toBe(true);
  await obsidian.quit();
  page = await obsidian.start();
  await obsidian.icon.click();
  await obsidian.show('add');
  await page.getByTestId('go-on').click();
  await expect(page.getByTestId('editor')).toBeVisible();
  await page.getByTestId('finish').click();
  await expect(page.getByTestId('finish-title')).toHaveValue('Stepping about');
  await page.getByTestId('save-practise').click();
  await expect(page.getByTestId('song')).toBeVisible();
  const songs = () => obsidian.record()?.docs.filter((doc) => doc.kind === 'song') ?? [];
  await expect.poll(() => songs().length).toBe(1);
  const kept = songs()[0]!.data as unknown as SongRecord;
  expect(kept.source).toBe('From a recording');
  expect(tuneOf(parseScore(kept.abc))).toEqual(tuneOf(score));
  // The sound itself went nowhere.
  expect(obsidian.list('Reprise').filter((name) => /wav|recordings/.test(name))).toEqual([]);
});

test('in a window of its own the picture runs and the beat is tapped by the clock of that window', async ({
  obsidian,
}) => {
  test.setTimeout(120_000);
  const { page } = obsidian;
  await obsidian.openApp();
  await obsidian.show('recording');
  await expect(recording(page)).toHaveAttribute('data-stage', 'start');
  const opened = page.context().waitForEvent('page');
  await obsidian.command('workspace:move-to-new-window');
  const own = await opened;
  const { beats } = await openPlayed(own, 'five-finger-walk');
  const before = await facts(own);
  const tape = own.locator('.roll-tape');
  const place = () => tape.evaluate((el) => (el as HTMLElement).style.transform);
  const still = await place();
  await own.getByTestId('take-play').click();
  await expect.poll(place).not.toBe(still);
  await own.getByTestId('take-play').click();

  await own.getByTestId('strip').press('Home');
  await own.getByTestId('tap-beat').click();
  const half = beats.filter((_, i) => i % 2 === 0).slice(0, 8);
  await perform(
    own,
    'tapping',
    half.map((at) => ({ at: 1000 * at, kind: 'tap' })),
  );
  await expect(own.getByTestId('hear-beat')).toHaveAttribute('aria-pressed', 'true');
  await expect(own.getByTestId('beat-card')).toHaveAttribute('aria-busy', 'false');
  const { bpm } = await facts(own);
  expect(Math.abs(2 * bpm - before.bpm)).toBeLessThanOrEqual(3);
});

test('live notes come while something is played, and closing the tab ends the listening', async ({
  obsidian,
}) => {
  test.setTimeout(120_000);
  const { page } = obsidian;
  await installRoom(page, { gain: 0 }, 'now');
  await obsidian.openApp();
  await obsidian.show('recording');
  await page.getByTestId('listen-live').click();
  await expect(page.getByTestId('live-done')).toBeVisible();
  const scale = [60, 62, 64, 65, 67, 69, 71, 72];
  const at = (await audioNow(page)) + 0.4;
  await roomPlay(
    page,
    scale.flatMap((midi, i) =>
      [1, 2, 3].map((n) => ({
        at: at + i * 0.45,
        hz: n * hz(midi),
        dur: 0.42,
        gain: 0.12 / n,
        type: 'sine' as const,
      })),
    ),
  );
  const heard = async () => Number(await page.getByTestId('roll').getAttribute('data-notes'));
  await expect.poll(heard).toBeGreaterThanOrEqual(scale.length);
  expect(await isMicOn(page)).toBe(true);
  await obsidian.closeTabs();
  await expect.poll(() => isMicOn(page)).toBe(false);
  // What was heard has been let go of: nothing of it takes up room while the app is closed.
  await obsidian.openApp();
  await obsidian.show('recording');
  await expect(recording(page)).toHaveAttribute('data-stage', 'start');
  // And the next one is taken as ever.
  await page
    .getByTestId('recording-file')
    .setInputFiles(fileOf(played('small-waltz').sound, 'Waltz.wav'));
  await expect(recording(page)).toHaveAttribute('data-stage', 'done', { timeout: 40_000 });
  await expect(page.getByTestId('take-meter')).toHaveText('3/4');
});
