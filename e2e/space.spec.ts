// The space bar, wherever something plays: it holds what sounds, and pressed
// again it goes on from the same spot. In a field it writes a space, and a
// button that was gone to with the keys is pressed by it, as everywhere.

import { expect, test, type Page } from '@playwright/test';
import { DARAMAD, solo } from '../tests/helpers/avaz';
import { RATE } from '../tests/helpers/voice';
import { openFresh } from './helpers';
import { wavOf } from './records';
import { audioNow, installRoom, recordedSamples, recordedSound, recordStart } from './room';
import { inKind, installWeb, isFolk, isPrinted } from './web';

const space = (page: Page) => page.keyboard.press(' ');

test('an example in a lesson is held in the middle, and goes on from there with what it lights up', async ({
  page,
}) => {
  await installRoom(page, { gain: 0 });
  await openFresh(page);
  await page.goto('./#/why/loudness');
  await page.getByTestId('show-whole').click();
  const demo = page.locator('[data-demo=ladder]');
  const says = demo.getByTestId('demo-readout');
  // Six notes, one each three quarters of a second, from the softest to the loudest.
  await demo.getByTestId('demo-play').click();
  await recordStart(page);
  await expect(says).toContainText('mp:');
  await space(page);
  await page.waitForTimeout(100);
  const held = await audioNow(page);
  await page.waitForTimeout(2500);
  await expect(says).toContainText('mp:');
  expect(await audioNow(page)).toBe(held);
  await space(page);
  for (const letter of ['mf:', 'f:', 'ff:']) await expect(says).toContainText(letter);
  await page.waitForTimeout(700);
  // Each note has come three quarters of a second after the one before it, as if nothing had been.
  const { samples, rate } = await recordedSamples(page);
  const starts: number[] = [];
  let last = -1;
  samples.forEach((sample, i) => {
    if (Math.abs(sample) < 0.002) return;
    // (Where it was held it faded out and in again, which takes about three hundredths of a second.)
    if (last < 0 || i - last > 0.08 * rate) starts.push(i / rate);
    last = i;
  });
  expect(starts.map((at) => (at - starts[0]!).toFixed(2))).toEqual(
    [0, 0.75, 1.5, 2.25, 3, 3.75].map((at) => at.toFixed(2)),
  );
});

test('a piece is halted and gone on with wherever the focus was left; a field gets its space, and a button that was gone to with the keys is pressed', async ({
  page,
}) => {
  const tune = [
    'X:1',
    'T:A Long Walk',
    'M:4/4',
    'L:1/4',
    'Q:1/4=120',
    'K:C',
    'CDEF|'.repeat(64),
    '',
  ];
  await installRoom(page, { gain: 0 });
  await installWeb(page, (url) =>
    isPrinted(url) || isFolk(url) ? 'silence' : inKind(url, tune.join('\n')),
  );
  await openFresh(page);
  await page.goto('./#/add');
  const field = page.getByTestId('which-song');
  await field.fill('clair de lune jaëll');
  await page.getByTestId('search').click();
  const first = page.getByTestId('free-pieces').locator('.find').first();
  const hear = first.getByTestId('find-hear');
  const pause = page.getByTestId('now-pause');
  const isPlaying = () => expect(pause).toHaveAccessibleName('Pause');
  const isHalted = () => expect(pause).toHaveAccessibleName('Go on');

  // The click has left the focus on the very button that ends the piece now.
  await hear.click();
  await isPlaying();
  await expect(hear).toBeFocused();
  await expect(hear).toHaveAccessibleName('Stop');
  await space(page);
  await isHalted();
  await expect(hear).toHaveAccessibleName('Go on');
  await page.waitForTimeout(100);
  const clock = await page.getByTestId('now-clock').textContent();
  await page.waitForTimeout(1200);
  await expect(page.getByTestId('now-clock')).toHaveText(clock!);
  await space(page);
  await isPlaying();

  // On the button that ends it, reached with the keys, it still holds. Only Enter ends it.
  await pause.focus();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('now-stop')).toBeFocused();
  await space(page);
  await isHalted();
  await space(page);
  await isPlaying();

  await field.click();
  await space(page);
  await expect(field).toHaveValue('clair de lune jaëll ');
  await isPlaying();

  const closer = first.getByRole('button', { name: 'Look closer' });
  await closer.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(closer).toBeFocused();
  await space(page);
  await expect(page.getByTestId('sheet-offer')).toBeVisible();
  await isPlaying();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
});

test('a phrase of a singer is halted at its place in the line, and goes on from there, also after something was left held on another page', async ({
  page,
}) => {
  await installRoom(page);
  await openFresh(page);
  await page.goto('./#/why/loudness');
  await page.getByTestId('show-whole').click();
  await page.locator('[data-demo=ladder]').getByTestId('demo-play').click();
  await page.waitForTimeout(800);
  await space(page);
  await page.goto('./#/avaz');
  const [breath] = DARAMAD.flatMap((part, i) => ('breath' in part ? [i] : []));
  const made = solo(DARAMAD.slice(0, breath), { home: 51.3 });
  await page.getByTestId('solo-file').setInputFiles({
    name: 'Blue Lamp.wav',
    mimeType: 'audio/wav',
    buffer: wavOf(made.sound, RATE),
  });
  await page.getByTestId('phrase-1').click();
  const isIn = (phase: string) =>
    expect(page.getByTestId('solo-try')).toHaveAttribute('data-phase', phase);
  const place = () =>
    page
      .getByTestId('solo-graph')
      .locator('.vg-now')
      .evaluate((mark: SVGLineElement) => mark.x1.baseVal.value);
  await page.getByTestId('only-hear').click();
  await isIn('playing');
  await recordStart(page);
  await expect.poll(place).toBeGreaterThan(30);
  expect((await recordedSound(page)).peak).toBeGreaterThan(0.05);
  await space(page);
  await isIn('halted');
  await page.waitForTimeout(100);
  const held = await place();
  await page.waitForTimeout(600);
  expect(await place()).toBe(held);
  await space(page);
  await isIn('playing');
  await expect.poll(place).toBeGreaterThan(held);
  expect(await place()).toBeLessThan(held + 60);
});
