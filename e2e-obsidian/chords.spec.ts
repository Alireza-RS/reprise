// Chord patterns inside Obsidian. Hooktheory is asked by Obsidian for the
// plugin, so it need not say that a web page may read its answers, and nothing
// of the account is written into the vault.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { installEar, nextPiece } from '../e2e/ear';
import { Hooktheory, PASSWORD, WRONG } from '../e2e/hooktheory';
import { expect, test } from './obsidian';

/** Every file below a folder, as one text. */
const allOf = (folder: string): string =>
  readdirSync(folder)
    .map((name) => join(folder, name))
    .map((path) => (statSync(path).isDirectory() ? allOf(path) : readFileSync(path, 'latin1')))
    .join('\n');

test('a pattern is heard in a tab, and Hooktheory is asked with an account that leaves no trace in the vault', async ({
  obsidian,
}) => {
  let { page } = obsidian;
  const site = new Hooktheory();
  obsidian.web.answer = site.answer;
  await installEar(page, 'now');
  await obsidian.openApp();
  await page.getByTestId('door-chords').click();
  const pattern = page.getByTestId('pattern');
  await expect(pattern).toHaveAttribute('data-pattern', 'I-IV-V-I');
  await expect(page.getByTestId('what-next')).toContainText('old songs that anybody may have');
  await page.getByTestId('hear-pattern').click();
  // Four chords, twice, each with its low note and three above it.
  expect((await nextPiece(page)).tones).toHaveLength(32);
  await page.getByTestId('take-last').click();
  await expect(pattern).toHaveAttribute('data-pattern', 'I-IV-V');

  await page.getByTestId('own-chords').locator('[data-chord="vi"]').click();
  await expect(pattern).toHaveAttribute('data-pattern', 'I-IV-V-vi');

  await page.getByTestId('open-sign-in').click();
  await page.getByTestId('their-name').fill('made-up');
  await page.getByTestId('their-password').fill(WRONG);
  await page.getByTestId('their-password').press('Enter');
  await expect(page.getByTestId('their-problem')).toContainText('does not know this name');
  await page.getByTestId('their-password').fill(PASSWORD);
  await page.getByTestId('sign-in').click();
  await expect(page.getByTestId('hooktheory')).toContainText('Signed in as made-up.');
  await page.getByTestId('ask-them').click();
  await expect(page.getByTestId('their-songs').locator('li')).toHaveCount(20);
  expect(site.asked.map(({ method, path, pass }) => [method, path, pass])).toEqual([
    ['POST', 'users/auth', ''],
    ['POST', 'users/auth', ''],
    ['GET', 'trends/songs', 'pass-1-of-made-up'],
    ['GET', 'trends/nodes', 'pass-1-of-made-up'],
  ]);
  expect(site.asked[2]!.query).toEqual({ cp: '1,4,5,6', page: '1' });

  // In a tab beside a note there is less room, and still nothing is wider than it.
  await obsidian.openNote('A note.md', 'beside');
  await obsidian.openNote('A note.md', 'beside');
  const app = page.getByTestId('reprise-app');
  await expect.poll(() => app.evaluate((el) => el.clientWidth)).toBeLessThan(500);
  expect(await app.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  expect(obsidian.read('A note.md')).toBe('# A note\n\nSome words of my own.\n');

  await obsidian.quit();
  // Neither in the vault nor in what Obsidian keeps for itself.
  const kept = allOf(obsidian.vault) + allOf(obsidian.home);
  for (const secret of [PASSWORD, WRONG, 'pass-1-of-made-up'])
    expect(kept.includes(secret), secret).toBe(false);
  page = await obsidian.start();
  await obsidian.icon.click();
  await obsidian.show('chords/major/I-IV/C');
  await expect(page.getByTestId('hooktheory')).toBeVisible();
  await expect(page.getByTestId('sign-out')).toHaveCount(0);
});
