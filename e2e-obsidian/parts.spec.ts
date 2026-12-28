// What the app needs and is not code lies in files beside the plugin's code. A
// device that got the code alone, as by a sync, fetches them once.

import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from './obsidian';

const PARTS = '.obsidian/plugins/reprise/parts';
/** What the build has written, by name. */
const ALL = readdirSync('dist-obsidian/parts').sort();

test('where the code arrived alone, the rest of the app is fetched when it is first opened, and is there from then on', async ({
  obsidian,
}) => {
  const { page, web } = obsidian;
  rmSync(join(obsidian.vault, PARTS), { recursive: true });
  // Not before the icon is clicked, and without a connection the tab says what to do.
  await page.waitForTimeout(500);
  expect(web.asked).toEqual([]);
  await obsidian.icon.click();
  await expect(page.locator('.reprise-says')).toContainText('Connect this device to the internet');
  await expect(page.locator('.notice')).toHaveCount(0);
  expect(obsidian.errors.splice(0)).toHaveLength(1);
  await obsidian.closeTabs();

  web.answer = (url) => {
    const file = /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/main\/(.+)$/.exec(url)?.[1];
    return file && existsSync(file) ? new Uint8Array(readFileSync(file)) : 404;
  };
  await obsidian.openApp();
  await expect(page.locator('.notice')).toHaveText([
    'Reprise has fetched what this device was missing of it, and keeps it beside the plugin.',
  ]);
  await expect.poll(() => obsidian.list(PARTS)).toEqual(ALL);
  for (const name of ALL)
    expect(
      readFileSync(join(obsidian.vault, PARTS, name)).equals(
        readFileSync(`dist-obsidian/parts/${name}`),
      ),
      name,
    ).toBe(true);

  // From then on nobody is asked, and what an older version had is taken away.
  const before = web.asked.length;
  writeFileSync(join(obsidian.vault, PARTS, 'lessons-0123abcd.json'), '{}');
  await obsidian.switchPlugin('off');
  await obsidian.switchPlugin('on');
  await obsidian.openApp();
  await expect.poll(() => obsidian.list(PARTS)).toEqual(ALL);
  await obsidian.show('why/octave');
  await expect(page.getByTestId('why-screen')).toBeVisible();
  expect(web.asked).toHaveLength(before);
});
