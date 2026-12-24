// Singing inside Obsidian. The page is the same as on the web. What is
// different is where the voice is kept: as a file in the owner's vault.

import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { storedEvents } from '../e2e/helpers';
import { installRoom, recordedSound, recordStart } from '../e2e/room';
import { lineOverBars, marksOf, singNow, singPart } from '../e2e/voice';
import { expect, test, VAULT_DATABASE } from './obsidian';

test('a voice is measured, sings a part of a song and reads its line, and the recording is a file in the vault', async ({
  obsidian,
}) => {
  test.setTimeout(150_000);
  let { page } = obsidian;
  await installRoom(page, { gain: 0 }, 'now');
  await obsidian.openApp();
  await obsidian.show('voice');
  await page.getByTestId('find-range').click();
  await page.getByTestId('gate-start').click();
  const finder = page.getByTestId('range-finder');
  await expect(finder).toHaveAttribute('data-step', 'easy');
  await singNow(page, [{ at: 0, dur: 1.5, midi: 50 }]);
  await expect(finder).toHaveAttribute('data-step', 'down');
  await singNow(page, [{ at: 0, dur: 2.6, midi: 43, from: 700, slide: 1 }]);
  await expect(finder).toHaveAttribute('data-found', '43');
  await page.getByTestId('range-next').click();
  await singNow(page, [{ at: 0, dur: 2.8, midi: 62, from: -1200, slide: 1.2 }]);
  await expect(finder).toHaveAttribute('data-found', '62');
  await page.getByTestId('range-next').click();
  await page.getByTestId('range-keep').click();
  await expect(page.getByTestId('your-range-words')).toContainText('G2 to D4');

  await obsidian.show('practise/song.morning-round.sing.1-2');
  await expect(page.getByTestId('drill-sing-chunk')).toHaveAttribute('data-shift', '-12');
  const asked = await singPart(page, { off: (i) => (i === 2 ? -90 : 15) });
  const expected = asked.map((_, i) => (i === 2 ? 'low' : 'right'));
  expect(await marksOf(page)).toEqual(expected);
  const over = await lineOverBars(page);
  expect(over[2]).toBeLessThan(-60);
  expect(Math.abs(over[0]! - 15)).toBeLessThan(14);
  await page.getByTestId('next').click();
  const tried = (await storedEvents(page, VAULT_DATABASE)).filter((e) => e.type === 'attempt');
  expect(tried.at(-1)!.data).toMatchObject({ wrong: 1, total: asked.length, source: 'mic' });

  // Beside the recordings lies a list of what they are.
  const sounds = () => obsidian.list('Reprise/recordings').filter((name) => name !== 'index.json');
  await expect.poll(() => sounds().length).toBe(1);
  await expect
    .poll(() => obsidian.record()?.events.some((e) => e.type === 'voice-range'))
    .toBe(true);

  // Obsidian's own storage is emptied, and the voice comes back from the vault.
  await obsidian.closeTabs();
  await obsidian.quit();
  rmSync(join(obsidian.settings, 'IndexedDB'), { recursive: true });
  page = await obsidian.start();
  await installRoom(page, { gain: 0 }, 'now');
  await obsidian.openApp();
  await obsidian.show('voice');
  await expect(page.getByTestId('your-range-words')).toContainText('G2 to D4');
  await expect(page.getByTestId('take')).toContainText(`${asked.length - 1} of ${asked.length}`);
  expect(await marksOf(page)).toEqual(expected);
  await page.getByTestId('take-play').click();
  await expect(page.locator('.vg-now')).toHaveAttribute('visibility', 'visible');
  await recordStart(page);
  await page.waitForTimeout(1500);
  expect((await recordedSound(page)).peak).toBeGreaterThan(0.02);
  await expect(page.getByTestId('take-broken')).toHaveCount(0);

  await page.getByTestId('take-remove').click();
  await page.getByTestId('take-remove-sure').click();
  await expect(page.getByTestId('no-takes')).toBeVisible();
  await expect.poll(sounds).toEqual([]);
});
