// How a piece works inside Obsidian. The notes of "Spring" and the recordings
// of its violins do not travel with the plugin: they are fetched from where
// the app's code is kept when the page first needs them, and then the three
// birds play in a tab as they do on the web page, and the plan of the whole
// movement is drawn from the same notes. The "Ode to Joy" is fetched the same
// way for the page about musical sentences.

import { existsSync, readFileSync } from 'node:fs';
import { installEar, sounded } from '../e2e/ear';
import { expect, test } from './obsidian';

test('the three birds are fetched, shown and played in a tab, and the pages wear their own styles', async ({
  obsidian,
}) => {
  const { page, web } = obsidian;
  // Whatever lies among the borrowed things is there for whoever asks for it.
  web.answer = (url) => {
    const path = /\/(borrowed\/[\w-]+\/[\w.-]+)$/.exec(url)?.[1];
    return path && existsSync(path) ? new Uint8Array(readFileSync(path)) : 404;
  };
  await installEar(page, 'now');
  await obsidian.openApp();
  await page.getByTestId('door-works').click();
  await expect(page.getByTestId('works')).toBeVisible();
  // Looking at the page of the part fetches nothing.
  expect(web.asked.filter((url) => url.includes('/borrowed/'))).toEqual([]);

  await page.getByTestId('to-birds').click();
  await expect(page.getByTestId('walk-step')).toHaveAttribute('data-step', '1', {
    timeout: 30_000,
  });
  await expect(page.getByTestId('walk-where')).toContainText('bars 13 to 27');
  await expect(page.locator('.walk-rows .part-switch.on')).toHaveCount(1);
  // The stylesheet of this part is in the plugin's: the ways on stand under a line of their own.
  expect(
    await page.locator('.walk-ways').evaluate((el) => getComputedStyle(el).borderTopWidth),
  ).toBe('1px');

  // One violin plays, from its recordings. (A note that is held runs round in its middle.)
  await sounded(page);
  await page.getByTestId('walk-hear').click();
  await expect(page.getByTestId('now-title')).toHaveText('The three birds');
  let begun = 0;
  const more = async () => {
    const { strokes, rounds } = await sounded(page);
    return (begun += strokes.length + rounds.length);
  };
  await expect.poll(more, { timeout: 20_000 }).toBeGreaterThan(3);
  await page.getByTestId('walk-stop').click();
  await expect(page.getByTestId('now-playing')).toHaveCount(0);

  // The plan of the whole movement is made of the same notes, and is drawn with its own styles.
  await page.getByTestId('page-back').click();
  await page.getByTestId('to-returns').click();
  await expect(page.getByTestId('walk-step')).toHaveAttribute('data-step', '1');
  await page.getByTestId('walk-next').click();
  await page.getByTestId('walk-next').click();
  const plan = page.getByTestId('plan');
  await expect(plan).toHaveAttribute('data-times', '7');
  expect(await plan.evaluate((el) => getComputedStyle(el).position)).toBe('relative');

  // The sentences of the "Ode to Joy": another piece is fetched, cut and drawn.
  await page.getByTestId('page-back').click();
  await page.getByTestId('to-sentences').click();
  await expect(page.getByTestId('walk-step')).toHaveAttribute('data-step', '1', {
    timeout: 30_000,
  });
  await page.getByTestId('walk-next').click();
  await expect(plan).toHaveAttribute('data-times', '4');
  expect(
    await page
      .locator('.plan-time.sentence')
      .first()
      .evaluate((el) => getComputedStyle(el).borderRightWidth),
  ).toBe('4px');
});
