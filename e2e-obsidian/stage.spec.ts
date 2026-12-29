// The window with all the notes of a song, in a tab of Obsidian, where the app
// stands in a frame of its own: the notes go along with the music there too,
// and the stage in their place is kept in the vault as it was arranged.

import { existsSync, readFileSync } from 'node:fs';
import { expect, test } from './obsidian';

/** Two who rest and play, on more lines than there is room for. A bar is over in half a second. */
const DUET = [
  'X:1',
  'T:A Made Up Duet',
  'M:4/4',
  'L:1/8',
  'Q:1/4=480',
  'K:C',
  'V:1 name="Flute"',
  'V:2 name="Cello" clef=bass',
  ...['z4 GABc', 'z4 G,A,B,C'].map((bar, v) => `[V:${v + 1}] ${`${bar} | `.repeat(80)}|]`),
  '',
].join('\n');

test('the notes in their window go along with the music in a tab, and a player who was dragged to another seat sits there after a restart', async ({
  obsidian,
}) => {
  let { page } = obsidian;
  obsidian.web.answer = (url) => {
    const file = /borrowed\/instruments\/\w+\.flac$/.exec(url)?.[0];
    return file && existsSync(file) ? new Uint8Array(readFileSync(file)) : 404;
  };
  await obsidian.openApp();
  await obsidian.show('bring');
  await page.getByTestId('song-file').setInputFiles({
    name: 'duet.abc',
    mimeType: 'text/plain',
    buffer: Buffer.from(DUET),
  });
  const look = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await look('Add it');
  await page.getByTestId('add-later').click();
  await page.getByRole('link', { name: 'A Made Up Duet' }).first().click();
  await page.getByTestId('show-all').click();

  // Which line sounds, and how far under the top of the box it stands. (They rest for half of each bar, and whoever
  // looks once a second, after every second bar, may see nothing but rests. So it waits until somebody plays.)
  const sounds = () =>
    page
      .getByTestId('sheet-notes')
      .locator('.notation')
      .evaluate(async (box) => {
        const look = () => {
          const lines = [...box.querySelectorAll('.abcjs-staff-wrapper')];
          const at = lines.findIndex((line) => line.querySelector('.n-lit'));
          const { top = NaN } = lines[at]?.getBoundingClientRect() ?? {};
          return { at, under: top - box.getBoundingClientRect().top };
        };
        for (let looks = 0; look().at < 0 && looks < 40; looks += 1)
          await new Promise((done) => setTimeout(done, 20));
        return look();
      });
  // Sent on to a rest while nothing plays, and played a while later: it was the app that moved them, and nobody else.
  await page.getByTestId('now-where').fill('15');
  await page.waitForTimeout(2500);
  await page.getByTestId('now-pause').click();
  await expect.poll(async () => (await sounds()).at).toBeGreaterThan(2);
  const { at: first } = await sounds();
  await expect.poll(async () => (await sounds()).at).toBeGreaterThan(first);
  await expect.poll(async () => (await sounds()).under).toBeLessThan(40);
  await expect(page.getByTestId('to-music')).toHaveCount(0);

  await look('The stage');
  const cello = () => page.getByTestId('stage-picture').getByRole('button', { name: 'Cello' });
  const { x, y, width, height } = (await cello().locator('.chair-seat').first().boundingBox())!;
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x - 150, y - 60, { steps: 6 });
  await page.mouse.up();
  await expect(cello()).toHaveAccessibleName(/to the left/);
  const moved = (await cello().getAttribute('aria-label'))!;
  await expect.poll(() => Object.values(obsidian.kept().seats ?? {})).toHaveLength(1);

  await obsidian.quit();
  page = await obsidian.start();
  await obsidian.icon.click();
  await page.getByTestId('open-stage').click();
  await expect(cello()).toHaveAccessibleName(moved);
});
