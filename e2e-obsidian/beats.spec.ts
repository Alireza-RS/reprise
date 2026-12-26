// A free beat inside Obsidian: Openverse is asked by Obsidian for the plugin,
// a find is heard from the site it lies on, and kept: its sound file then lies
// in the vault with the rest of the record. No real site is asked. What
// Openverse answers here is made up, and so is the beat.

import { madeUpBeat } from '../e2e/madeup';
import { wavOf } from '../e2e/records';
import { questionFor } from '../src/engine/flow/freebeats';
import { expect, test } from './obsidian';

const FILE = 'https://files.example/slow-hands.wav';
const FOUND = {
  result_count: 1,
  page_count: 1,
  results: [
    {
      id: 'made-up-1',
      title: 'Slow hands',
      url: FILE,
      creator: 'Nobody Inparticular',
      source: 'jamendo',
      foreign_landing_url: 'https://music.example/track/1',
      duration: 19_200,
      filetype: 'wav',
      license: 'by',
      license_url: 'https://creativecommons.org/licenses/by/4.0/',
    },
  ],
};

test('a free beat is found in a tab, heard from its site, and kept in the vault', async ({
  obsidian,
}) => {
  test.setTimeout(120_000);
  const { page, web } = obsidian;
  const sound = wavOf(madeUpBeat(100), 22_050);
  const search = decodeURIComponent(questionFor('boom bap'));
  web.answer = (url) =>
    url === search ? JSON.stringify(FOUND) : url === FILE ? new Uint8Array(sound) : 404;
  await obsidian.openApp();
  await obsidian.show('beats');
  await page.getByTestId('find-words').fill('boom bap');
  // Neither opening the page nor typing asks anybody.
  expect(web.asked).toEqual([]);
  await page.getByTestId('find-go').click();
  await expect(page.getByTestId('found-0')).toContainText('By Nobody Inparticular, on Jamendo');
  expect(web.asked).toEqual([search]);

  // Obsidian lets the page play what lies on another site.
  const player = page.getByTestId('find-player');
  await page.getByTestId('found-hear-0').click();
  await expect
    .poll(() => player.evaluate((it: HTMLAudioElement) => [it.src, it.paused]))
    .toEqual([FILE, false]);
  await page.getByTestId('found-hear-0').click();

  // And it fetches the file for the plugin, whatever the site says about web pages.
  await page.getByTestId('found-keep-0').click();
  await expect(page.getByTestId('beat-page')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('beat-page')).toHaveAttribute('data-bpm', '100.000');
  await expect(page.getByTestId('beat-source')).toContainText(
    'By Nobody Inparticular, found on Jamendo with Openverse. It is free to use. If you publish something made with it, name its maker.',
  );
  await expect
    .poll(() => obsidian.list('Reprise/recordings').filter((name) => name.endsWith('.wav')))
    .toHaveLength(1);
});
