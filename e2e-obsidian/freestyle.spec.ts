// Freestyle inside Obsidian: the keys sound in a tab, and what somebody keeps
// of it lies in the vault with the rest of the record.

import { readFileSync } from 'node:fs';
import { installEar, sounded } from '../e2e/ear';
import { expect, test } from './obsidian';

const CLARINET = 'borrowed/instruments/clarinet.flac';
const { seconds } = (
  JSON.parse(readFileSync('borrowed/instruments/notes.json', 'utf8')) as {
    clarinet: { seconds: number };
  }
).clarinet;

test('a note on the clarinet, played into a song on the keys of the screen, is kept in the vault and heard again after a restart', async ({
  obsidian,
}) => {
  test.setTimeout(90_000);
  let { page } = obsidian;
  obsidian.web.answer = (url) =>
    url.endsWith(CLARINET) ? new Uint8Array(readFileSync(CLARINET)) : 404;
  /** Whether the clarinet has gone to the sound card since the last time: told by its file's length. */
  const isBlown = async () =>
    (await sounded(page)).strokes.some((one) => Math.abs(one.samples / 32000 - seconds) < 0.5);

  await installEar(page, 'now');
  await obsidian.openApp();
  await obsidian.show('song/stepping-stones');
  await page.getByTestId('to-freestyle').click();
  await expect(page.getByTestId('whose-turn')).toHaveText('All of it is yours');
  await page.getByTestId('free-as').selectOption('clarinet');
  await expect(page.getByTestId('free-keys')).toHaveAttribute('data-state', 'there');
  const key = page.getByTestId('free-keys').getByTestId('key-72');
  // (The page moves a little by itself so that the bars and the keys are seen together: a click waits for that.)
  const { height, width } = (await key.boundingBox())!;
  await key.click({ delay: 400, position: { x: width / 2, y: height * 0.85 } });
  await page.getByTestId('free-play').click();
  const take = page.getByTestId('take');
  await expect(take).toContainText('1 note');
  await take.getByTestId('take-keep').click();
  const kept = () => (obsidian.record()?.docs ?? []).filter(({ kind }) => kind === 'freestyle');
  await expect.poll(() => kept().length, { timeout: 15_000 }).toBe(1);
  expect(kept()[0]!.data).toMatchObject({ into: 'song/stepping-stones', as: 'clarinet' });

  await obsidian.quit();
  page = await obsidian.start();
  await installEar(page, 'now');
  await obsidian.icon.click();
  await obsidian.show('freestyle');
  await page.getByTestId('freestyle-kept').getByRole('link').click();
  await page.getByTestId('takes-kept').getByTestId('take-hear').click();
  await expect.poll(isBlown, { timeout: 15_000 }).toBe(true);
});
