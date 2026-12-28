// A solo voice inside Obsidian: the recording is kept as a file in the
// owner's vault, and is all there again when Obsidian has forgotten the rest.
// And the films of the singers one begins with.

import { rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { wavOf } from '../e2e/records';
import { MOMENTS } from '../src/features/solo/famous';
import { DARAMAD, solo } from '../tests/helpers/avaz';
import { expect, test } from './obsidian';

test('a recording of a solo voice is kept in the vault, with where it was moved to, and comes back from there', async ({
  obsidian,
}) => {
  test.setTimeout(120_000);
  let { page } = obsidian;
  await obsidian.openApp();
  await obsidian.show('avaz');
  // Its title is drawn as shapes, one for each of its two words.
  await expect(page.locator('h1 svg')).toHaveCount(2);
  const buffer = wavOf(solo(DARAMAD, { home: 51.3 }).sound, 48_000);
  await page
    .getByTestId('solo-file')
    .setInputFiles({ name: 'Blue Lamp.wav', mimeType: 'audio/wav', buffer });
  const isReady = () =>
    expect(page.getByTestId('solo')).toHaveAttribute('data-ready', 'yes', { timeout: 30_000 });
  await isReady();
  await page.getByTestId('phrase-2').click();
  await page.getByTestId('too-hard').click();
  await page.getByTestId('move-100').click();
  await expect(page.getByTestId('moved')).toHaveAttribute('data-cents', '100');

  const sounds = () => obsidian.list('Reprise/recordings').filter((name) => name !== 'index.json');
  await expect.poll(() => sounds().length).toBe(1);
  expect(statSync(join(obsidian.vault, 'Reprise/recordings', sounds()[0]!)).size).toBe(
    buffer.length,
  );
  const kept = () => obsidian.record()?.docs.filter(({ kind }) => kind === 'solo') ?? [];
  await expect.poll(() => kept()[0]?.data).toMatchObject({ title: 'Blue Lamp', moved: 100 });

  await obsidian.closeTabs();
  await obsidian.quit();
  rmSync(join(obsidian.settings, 'IndexedDB'), { recursive: true });
  page = await obsidian.start();
  await obsidian.openApp();
  await obsidian.show('avaz');
  await page.getByTestId('all-phrases').click();
  await isReady();
  await expect(page.locator('[data-testid^="phrase-"]')).toHaveCount(5);
  await page.getByTestId('its-file').click();
  await page.getByTestId('remove-solo').click();
  await page.getByTestId('confirm-remove').click();
  await expect.poll(sounds).toEqual([]);
});

test('a film is shown by the page that Obsidian has for the films in notes, from the same moment', async ({
  obsidian,
}) => {
  await obsidian.openApp();
  await obsidian.show('avaz');
  const { page } = obsidian;
  const asked: string[] = [];
  await page.context().route(/^https:/, (route) => {
    asked.push(route.request().url());
    return route.fulfill({ body: 'A film.' });
  });
  await page.getByTestId('show').click();
  const [{ film, from }] = MOMENTS;
  await expect
    .poll(() => asked)
    .toEqual([`https://releases.obsidian.md/youtube?v=${film}&start=${from}`]);
  await expect(page.frameLocator('[data-testid=film]').locator('body')).toHaveText('A film.');
});
