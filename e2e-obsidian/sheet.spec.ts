// Chord sheets inside Obsidian: what is pasted is kept in the vault, with the
// seconds that were looked up for it, and tapping along works in a window of its
// own, which has another clock.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { answerOf, BARE, barByBar, lines, stamp } from '../e2e/sheets';
import { expect, test } from './obsidian';

/** Every file below a folder, as one text. */
const allOf = (folder: string): string =>
  readdirSync(folder)
    .map((name) => join(folder, name))
    .map((path) => (statSync(path).isDirectory() ? allOf(path) : readFileSync(path, 'utf8')))
    .join('\n');

test('a pasted sheet is kept in the vault, and the seconds of its lines with it', async ({
  obsidian,
}) => {
  test.setTimeout(120_000);
  let { page } = obsidian;
  // At 96 a minute, with four bars in the last line of the first verse and in the chorus.
  const at = [10, 15, 20, 25, 35, 45, 55, 60];
  const words = BARE.split('\n').filter(
    (row) => /^[A-Za-z]+ [a-z]/.test(row) && !/^Made/.test(row),
  );
  const only = 'And a line that only the library has';
  const timed = [...words.map((row, i) => `${stamp(at[i]!)} ${row}`), `${stamp(66)} ${only}`];
  obsidian.web.answer = (url) =>
    url.startsWith('https://lrclib.net/api/search?')
      ? JSON.stringify([answerOf(3, 71, timed.join('\n'))])
      : 404;
  await obsidian.openApp();
  await obsidian.show('songs');
  await page.getByTestId('to-sheet').click();
  await page.getByTestId('sheet-text').fill(BARE);
  await page.getByTestId('keep-sheet').click();
  await expect(page.getByTestId('chart')).toBeVisible();
  expect(await lines(page)).toEqual(barByBar);
  const id = (await page.getByTestId('chart').getAttribute('data-id'))!;
  expect(obsidian.web.asked).toEqual([]);

  await page.getByTestId('look-up-times').click();
  const lengths = page.getByTestId('lengths');
  await expect(lengths).toHaveAttribute('data-known', '8');
  expect(obsidian.web.asked).toHaveLength(1);
  const counted = async () => (await lines(page)).map((line) => line.split(' | ').length);
  await expect.poll(counted).toEqual([4, 2, 2, 2, 4, 4, 4, 2, 2]);

  // After Obsidian was closed it is in the vault, and nothing of what the library answered but seconds.
  await obsidian.quit();
  const all = allOf(obsidian.vault);
  expect(all).toContain('Lo the mandle, ro the river');
  expect(all).not.toContain(only);
  page = await obsidian.start();
  await obsidian.icon.click();
  await obsidian.show('hits');
  await page.getByTestId(id).click();
  await expect(page.getByTestId('lengths')).toHaveAttribute('data-known', '8');
  await expect.poll(counted).toEqual([4, 2, 2, 2, 4, 4, 4, 2, 2]);
});
