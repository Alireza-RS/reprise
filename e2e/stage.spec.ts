// The stage from above. Whoever is dragged to another seat is heard from there,
// and sits there the next time too, until one button puts everybody back.

import { expect, test, type Page } from '@playwright/test';
import { hz, keptSettings, openFresh } from './helpers';
import { installRoom, recordedSound, recordStart } from './room';

/** Three who play one key each, over and over. (None of them is an overtone of another.) */
const TRIO = [
  'X:1',
  'T:A Made Up Trio',
  'M:4/4',
  'L:1/4',
  'Q:1/4=240',
  'K:C',
  'V:1 name="Flute"',
  'V:2 name="Violin"',
  'V:3 name="Cello" clef=bass',
  ...['aaaa', 'FFFF', 'A,,A,,A,,A,,'].map((bar, v) => `[V:${v + 1}] ${`${bar} | `.repeat(40)}|]`),
  '',
].join('\n');
/** The key of the violin and what is close to it: a key that is struck four times a second is not one tone. */
const AROUND = Array.from({ length: 41 }, (_, i) => hz(65) + (i - 20) / 2);

const seat = (page: Page, name: string) =>
  page.getByTestId('stage-picture').getByRole('button', { name });

/** Takes somebody by their chair and puts them down so far from the middle of the stage, from -1 to 1. */
async function drag(page: Page, name: string, to: number): Promise<void> {
  const chair = (await seat(page, name).locator('.chair-seat').first().boundingBox())!;
  const stage = (await page.getByTestId('stage-picture').boundingBox())!;
  const [x, y] = [chair.x + chair.width / 2, chair.y + chair.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(stage.x + stage.width * (0.5 + 0.45 * to), y, { steps: 8 });
  await page.mouse.up();
}

test('whoever is dragged to another seat is heard from there, sits there in the song that is made of it and when the app is opened again, and one button puts everybody back', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await installRoom(page, { gain: 0 });
  await openFresh(page);
  await page.goto('./#/bring');
  await page.getByTestId('song-file').setInputFiles({
    name: 'trio.abc',
    mimeType: 'text/plain',
    buffer: Buffer.from(TRIO),
  });
  const offer = page.getByTestId('sheet-offer');
  await offer.getByTestId('show-stage').click();
  const said = (name: string) => seat(page, name).getAttribute('aria-label');
  const names = ['Flute', 'Violin', 'Cello'];
  const own = await Promise.all(names.map(said));
  const back = page.getByTestId('all-back');
  await expect(back).toHaveCount(0);

  // What reaches the left ear of the violin, from one end of the stage and from the other.
  await offer.getByTestId('now-pause').click();
  await expect(seat(page, 'Violin')).toHaveClass(/is-lit/);
  const atTheLeft = async () => {
    await page.waitForTimeout(700);
    await recordStart(page);
    await page.waitForTimeout(1500);
    return Math.hypot(...(await recordedSound(page, AROUND)).levels);
  };
  await drag(page, 'Violin', 1);
  await expect(seat(page, 'Violin')).toHaveAccessibleName(/far to the right/);
  const far = await atTheLeft();
  await drag(page, 'Violin', -1);
  await expect(seat(page, 'Violin')).toHaveAccessibleName(/far to the left/);
  expect((await atTheLeft()) / far).toBeGreaterThan(2);
  await offer.getByTestId('now-stop').click();
  const moved = await said('Violin');

  // The song has it from the find, and it is there again.
  await offer.getByTestId('add-later').click();
  await page.getByRole('link', { name: 'A Made Up Trio' }).first().click();
  await page.getByTestId('open-stage').click();
  await expect(seat(page, 'Violin')).toHaveAccessibleName(moved!);
  await page.reload();
  await page.getByTestId('open-stage').click();
  await expect(seat(page, 'Violin')).toHaveAccessibleName(moved!);

  // A press is no move. It switches them off, and on again.
  const violin = seat(page, 'Violin');
  await violin.locator('.chair-seat').first().click();
  await expect(violin).toHaveAttribute('aria-pressed', 'false');
  await expect(violin).toHaveAccessibleName(moved!);
  await violin.press('Enter');
  await expect(violin).toHaveAttribute('aria-pressed', 'true');

  await back.click();
  await expect(back).toHaveCount(0);
  expect(await Promise.all(names.map(said))).toEqual(own);
  expect((await keptSettings(page)).seats).toEqual({});
});
