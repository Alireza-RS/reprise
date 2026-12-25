// The rap flow lab inside Obsidian: a verse is tapped with the keys in a tab,
// and what comes out lies in the vault as a part of the record.

import { beats, beginIn, sheet, slotsOf, stage, syllables, VERSE } from '../e2e/flow';
import { installEar, nextPiece } from '../e2e/ear';
import { perform } from '../e2e/helpers';
import { expect, test } from './obsidian';

test('a verse is tapped with the keys in a tab, changed, heard and kept in the vault', async ({
  obsidian,
}) => {
  test.setTimeout(120_000);
  let { page } = obsidian;
  await installEar(page, 'now');
  await obsidian.openApp();
  await page.getByTestId('to-flow').click();
  await page.getByTestId('to-record').click();
  await stage(page, 'beat');
  await beginIn(page, 300);
  await perform(page, 'flow-take', [...beats(0, 12), ...syllables(VERSE.map((slot) => slot + 64))]);
  await stage(page, 'over');
  await expect(sheet(page)).toBeVisible();
  expect(await slotsOf(page)).toEqual(VERSE);
  const flows = () => (obsidian.record()?.docs ?? []).filter(({ kind }) => kind === 'flow');
  await expect
    .poll(() => flows().map(({ data }) => data))
    .toMatchObject([{ title: '', by: 'record', bars: 4, cut: 4 }]);

  // It is changed with the keys of the grid, and typed into, and none of it reaches the notes.
  await page.getByTestId('slot-62').click();
  await page.keyboard.press('s');
  await page.keyboard.press('Delete');
  await page.getByTestId('flow-title').fill('Kitchen door');
  await page.getByTestId('flow-words').fill('one two three');
  await expect
    .poll(() => flows().map(({ data }) => [data.title, data.words, (data.syllables as []).length]))
    .toEqual([['Kitchen door', 'one two three', VERSE.length - 1]]);
  expect(obsidian.read('A note.md')).toBe('# A note\n\nSome words of my own.\n');

  await page.getByTestId('hear-flow').click();
  const { rounds, taps, tones } = await nextPiece(page);
  expect(rounds).toHaveLength(1);
  expect([taps.length, tones.length]).toEqual([VERSE.length - 1, 0]);
  await expect(page.locator('.flow-slot.now')).toHaveCount(1);

  // The slots are laid out by the room in the tab, however wide the window is.
  const isInTwoRows = async () => {
    const [first, ninth] = [
      await page.getByTestId('slot-0').boundingBox(),
      await page.getByTestId('slot-8').boundingBox(),
    ];
    return ninth!.y > first!.y + first!.height / 2;
  };
  expect(await isInTwoRows()).toBe(false);
  await obsidian.openNote('A note.md', 'beside');
  await obsidian.openNote('A note.md', 'beside');
  await expect.poll(isInTwoRows).toBe(true);

  await obsidian.quit();
  page = await obsidian.start();
  await obsidian.icon.click();
  await expect(obsidian.tabs).toHaveCount(1);
  await obsidian.show('flow');
  await expect(page.getByTestId('own-flows')).toContainText('Kitchen door');
  await page.getByTestId('own-flows').locator('a').click();
  await expect(sheet(page)).toBeVisible();
  expect(await slotsOf(page)).toEqual(VERSE.slice(0, -1));
  // Thrown away, it is no longer in the vault either.
  await page.getByTestId('flow-drop').click();
  await page.getByTestId('flow-drop-yes').click();
  await expect(page.getByTestId('flow')).toBeVisible();
  await expect.poll(() => flows().filter(({ data }) => data !== null)).toEqual([]);
});

test('in a window of its own it goes by the right clock, over the drums and tapped back', async ({
  obsidian,
}) => {
  test.setTimeout(120_000);
  const { page } = obsidian;
  await obsidian.openApp();
  // The sounds of the beats are in the one file that the plugin is.
  await obsidian.show('flow/beats/trap');
  await page.getByTestId('beat-play').click();
  await expect(page.locator('.beat-running').first()).toBeVisible();
  await page.getByTestId('beat-stop').click();
  await obsidian.show('flow/drums');
  const opened = page.context().waitForEvent('page');
  await obsidian.command('workspace:move-to-new-window');
  const own = await opened;
  await own.getByTestId('flow-tempo').fill('120');
  await own.getByTestId('bars-4').click();
  await own.getByTestId('flow-start').click();
  await stage(own, 'known');
  await perform(own, 'flow-take', syllables(VERSE.map((slot) => slot + 32)));
  await stage(own, 'over');
  await expect(sheet(own)).toBeVisible();
  expect(await slotsOf(own)).toEqual(VERSE);

  await own.getByTestId('to-tap-back').click();
  const tapping = own.getByTestId('flow-tap');
  await expect(tapping).toHaveAttribute('data-phase', 'ready');
  await own.getByTestId('speed-100').click();
  const onsets = (await tapping.getAttribute('data-onsets'))!.split(' ').map(Number);
  await own.getByTestId('start-run').click();
  await perform(
    own,
    'flow-tap',
    onsets.map((at, i) => ({ at: at + 12, kind: 'press', press: i % 2 ? 'j' : 'f' })),
  );
  await expect(own.getByTestId('flow-result')).toContainText('19 of 19');
  await expect(own.getByTestId('flow-result')).toHaveAttribute('data-holds', 'yes');
});
