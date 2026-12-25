// The hits inside Obsidian: the book of chords and the band's recordings are in
// the one file that the plugin is, the words are fetched by Obsidian for it, and
// the vault knows which chords somebody can play, but not a word of a song.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { bandIn, hit } from '../e2e/band';
import { installEar, sounded } from '../e2e/ear';
import { expect, test } from './obsidian';

/** Every file below a folder, as one text. */
const allOf = (folder: string): string =>
  readdirSync(folder)
    .map((name) => join(folder, name))
    .map((path) => (statSync(path).isDirectory() ? allOf(path) : readFileSync(path, 'latin1')))
    .join('\n');

test('a hit is played in a tab, its words are fetched and not kept, and the vault knows the chords', async ({
  obsidian,
}) => {
  test.setTimeout(120_000);
  let { page } = obsidian;
  const { chart, bars, beat } = hit('hit-852');
  const sung = chart.parts
    .flatMap(({ lines }) => lines)
    .find(({ leads }) => leads.includes('voice'))!;
  const second = sung.at!.from + 1;
  const words = 'Never a word of this in the vault';
  obsidian.web.answer = (url) =>
    url.startsWith('https://lrclib.net/api/search?')
      ? JSON.stringify([
          {
            ...{ id: 9, trackName: chart.title, artistName: chart.by, albumName: 'Made up' },
            ...{ duration: chart.seconds, plainLyrics: words },
            syncedLyrics: `[00:${second.toFixed(2).padStart(5, '0')}]${words}`,
          },
        ])
      : 404;
  await installEar(page, 'now');
  await obsidian.openApp();
  await obsidian.show('songs');
  await page.getByTestId('to-hits').click();
  const able = page.getByTestId('able');
  await expect(able).toHaveAttribute('data-known', '0 5 7');
  await page.getByTestId('knows-9m').click();
  await expect(able).toHaveAttribute('data-known', '0 5 7 9m');
  await page.getByTestId('which-hit').fill('bad moon rising');
  await page.getByTestId('hit-852').click();
  await expect(page.getByTestId('chart')).toHaveAttribute('data-by', '-2');

  await page.getByTestId('fetch-words').click();
  await expect(page.getByTestId('words-found')).toBeVisible();
  await expect(page.locator('.landscape .chart-sung')).toHaveText([words]);
  expect(obsidian.web.asked).toHaveLength(1);

  // The band: it counts a bar, and then its first bass note is the root of the first chord.
  await sounded(page);
  await page.getByTestId('chart-play').click();
  const dock = page.getByTestId('chart-now');
  await expect(dock).toHaveAttribute('data-bar', '1', { timeout: 15_000 });
  const all = await sounded(page);
  expect(all.clicks).toHaveLength(4);
  const first = bandIn(all).find(({ by }) => by === 'bass')!;
  expect(first.at).toBeCloseTo(all.clicks[0]! + 4 * beat, 2);
  expect(bars[0]!.spans[0]!.symbol).toBe('D');
  expect(Math.round(first.midi) % 12).toBe(0);

  // Beside a note there is less room. What sounds stays at the bottom of the tab, and nothing is wider than it.
  await obsidian.openNote('A note.md', 'beside');
  const app = page.getByTestId('reprise-app');
  await expect.poll(() => app.evaluate((el) => el.clientWidth)).toBeLessThan(700);
  expect(await app.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await expect(dock).toBeVisible();
  const gap = async () => {
    const [a, b] = [(await app.boundingBox())!, (await dock.boundingBox())!];
    return Math.abs(a.y + a.height - (b.y + b.height));
  };
  await expect.poll(gap).toBeLessThan(2);

  await obsidian.quit();
  expect(allOf(obsidian.vault).includes(words)).toBe(false);
  page = await obsidian.start();
  await obsidian.icon.click();
  await obsidian.show('hits');
  await expect(page.getByTestId('able')).toHaveAttribute('data-known', '0 5 7 9m');
});

test('in a window of its own the light runs by that window, and in the right place', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  await obsidian.show('chart/hit-852');
  await expect(page.getByTestId('chart')).toBeVisible();
  const opened = page.context().waitForEvent('page');
  await obsidian.command('workspace:move-to-new-window');
  const own = await opened;
  await own.getByTestId('chart-play').click();
  await expect(own.getByTestId('chart-now')).toHaveAttribute('data-bar', '2', { timeout: 15_000 });
  await own.getByTestId('dock-stop').click();
  await expect(own.getByTestId('chart-now')).toHaveCount(0);
  // The record as well.
  await own.getByTestId('chart-record').click();
  await expect(own.getByTestId('chart-now')).toHaveAttribute('data-bar', '1', { timeout: 15_000 });
});
