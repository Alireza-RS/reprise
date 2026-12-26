// The page on which every recorded instrument can be played from the
// learner's own keys: a note lasts for as long as its key is down.

import { expect, test, type Page } from '@playwright/test';
import { installMidi, midiSend, openFresh } from './helpers';
import { installEar, sounded } from './ear';

const there = (page: Page) =>
  expect(page.getByTestId('instruments-choice')).toHaveAttribute('data-state', 'there');

/** Presses a key of the keyboard at the cable for a while. */
async function hold(page: Page, key: number, ms: number): Promise<void> {
  await midiSend(page, [0x90, key, 100]);
  await page.waitForTimeout(ms);
  await midiSend(page, [0x80, key, 0]);
}

test('an instrument is played from the cable, the screen and with the pedal, each note for as long as its key is down', async ({
  page,
}) => {
  await installEar(page);
  await installMidi(page);
  await openFresh(page);
  await page.getByTestId('to-instruments').click();
  await page.getByTestId('instruments-look').click();
  await expect(page.getByTestId('instruments-heard')).toContainText('Test Keyboard');

  // The piano first: its string is damped when the key comes up, long before it would have died away.
  await expect(page.getByTestId('instrument-piano')).toHaveAttribute('aria-pressed', 'true');
  await there(page);
  await sounded(page);
  await hold(page, 60, 300);
  const piano = await sounded(page);
  expect(piano.tones.map(({ midi }) => midi)).toEqual([60]);
  expect(piano.tones[0]!.dur).toBeGreaterThan(0.3);
  expect(piano.tones[0]!.dur).toBeLessThan(1.5);
  // What the sound card adds is told once there is a sound card to ask.
  await expect(page.getByTestId('instruments-delay')).toContainText('thousandths of a second');

  // A cello is bowed for as long as the key is down: its recording runs round, and stops a moment after the key.
  await page.getByTestId('instrument-cello').click();
  await there(page);
  await expect(page.getByTestId('instruments-range')).toContainText('The cello was recorded from');
  await midiSend(page, [0x90, 48, 100]);
  await expect(page.getByTestId('key-48')).toHaveClass(/sounds/);
  await page.waitForTimeout(1200);
  await midiSend(page, [0x80, 48, 0]);
  await expect(page.getByTestId('key-48')).not.toHaveClass(/sounds/);
  const bowed = await sounded(page);
  expect(bowed.tones).toEqual([]);
  expect(bowed.rounds).toHaveLength(1);
  const lasted = bowed.rounds[0]!.until - bowed.rounds[0]!.at;
  expect(lasted).toBeGreaterThan(1.2);
  expect(lasted).toBeLessThan(2.4);

  // The pedal holds a note whose key has come up, until it comes up itself.
  await midiSend(page, [0xb0, 64, 127]);
  await hold(page, 50, 200);
  await page.waitForTimeout(700);
  await expect(page.getByTestId('key-50')).toHaveClass(/sounds/);
  await midiSend(page, [0xb0, 64, 0]);
  await expect(page.getByTestId('key-50')).not.toHaveClass(/sounds/);
  const pedalled = await sounded(page);
  expect(pedalled.rounds).toHaveLength(1);
  expect(pedalled.rounds[0]!.until - pedalled.rounds[0]!.at).toBeGreaterThan(0.9);

  // A key on the screen, under the mouse or a finger, does the same.
  await page.getByTestId('key-52').scrollIntoViewIfNeeded();
  const box = (await page.getByTestId('key-52').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.85);
  await page.mouse.down();
  await expect(page.getByTestId('key-52')).toHaveClass(/sounds/);
  await page.waitForTimeout(500);
  await page.mouse.up();
  await expect(page.getByTestId('key-52')).not.toHaveClass(/sounds/);
  const touched = await sounded(page);
  expect(touched.rounds).toHaveLength(1);
  expect(touched.rounds[0]!.until - touched.rounds[0]!.at).toBeGreaterThan(0.5);

  // Far above what a cello was recorded at there is nothing to play, and nothing is played.
  await hold(page, 106, 100);
  const beyond = await sounded(page);
  expect([beyond.tones.length, beyond.rounds.length, beyond.strokes.length]).toEqual([0, 0, 0]);

  // A note still held when the page is left ends with it.
  await midiSend(page, [0x90, 48, 100]);
  await expect(page.getByTestId('key-48')).toHaveClass(/sounds/);
  await page.getByTestId('page-home').click();
  await expect(page.getByTestId('home')).toBeVisible();
  const left = await sounded(page);
  expect(left.rounds).toHaveLength(1);
  expect(left.rounds[0]!.until).toBeLessThan(Infinity);
});

test('where an instrument cannot be fetched the page says so, the piano plays, and it can be tried again', async ({
  page,
}) => {
  await installEar(page);
  await installMidi(page);
  let isCut = true;
  await page.route('**/instruments/*.mp3', (route) => (isCut ? route.abort() : route.continue()));
  await openFresh(page);
  await page.goto('./#/instruments/flute');
  await expect(page.getByTestId('instrument-flute')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('instruments-missing')).toContainText(
    'The recordings of the flute could not be fetched. The piano plays instead',
  );
  await page.getByTestId('instruments-look').click();
  await expect(page.getByTestId('instruments-heard')).toContainText('Test Keyboard');
  await sounded(page);
  await hold(page, 72, 200);
  const instead = await sounded(page);
  expect(instead.tones.map(({ midi }) => midi)).toEqual([72]);
  expect(instead.rounds).toEqual([]);

  isCut = false;
  await page.getByTestId('instruments-again').click();
  await there(page);
  await hold(page, 72, 800);
  const blown = await sounded(page);
  expect(blown.tones).toEqual([]);
  expect(blown.rounds).toHaveLength(1);
});
