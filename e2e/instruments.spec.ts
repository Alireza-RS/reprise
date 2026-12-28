// The page on which every recorded instrument can be played from the
// learner's own keys: a note lasts for as long as its key is down.

import { expect, test, type Page } from '@playwright/test';
import { installMidi, midiSend, openFresh } from './helpers';
import { installEar, sounded, sungAlone } from './ear';
import { begins, loudAt } from './hearing';
import { installRoom, recordedSamples, recordStart } from './room';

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
  await page.getByTestId('door-instruments').click();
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
  await page.route('**/instruments/*.flac', (route) => (isCut ? route.abort() : route.continue()));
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

test('a key that is held grows louder by itself, and follows a finger that slides on it', async ({
  page,
}) => {
  await installRoom(page, { gain: 0 });
  await openFresh(page);
  await page.goto('./#/instruments/organ');
  await there(page);
  const key = page.getByTestId('key-60');
  await key.scrollIntoViewIfNeeded();
  const box = (await key.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height * 0.8];
  /** Holds the key for as long as something is done, and says how loud it was at some moments. */
  const heldWhile = async (what: () => Promise<void>, ...seconds: number[]) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await expect(key).toHaveClass(/sounds/);
    await recordStart(page);
    await what();
    const recording = await recordedSamples(page);
    await page.mouse.up();
    await expect(key).not.toHaveClass(/sounds/);
    await page.waitForTimeout(400);
    const zero = begins(recording);
    return seconds.map((second) => loudAt(recording, zero + second, 0.3));
  };

  // It stays as it is, until the finger goes up, and down below where it began.
  const [plain, up, down] = await heldWhile(
    async () => {
      await page.waitForTimeout(900);
      await page.mouse.move(x, y - 45, { steps: 4 });
      await page.waitForTimeout(900);
      await page.mouse.move(x, y + 60, { steps: 4 });
      await page.waitForTimeout(900);
    },
    0.3,
    1.3,
    2.3,
  );
  expect(up! / plain!).toBeGreaterThan(1.3);
  expect(down! / plain!).toBeLessThan(0.7);

  // Told to grow, it does so within the seconds that were chosen, and stays there.
  await page.getByTestId('held-grows').click();
  await page.getByTestId('held-within').fill('2');
  await key.scrollIntoViewIfNeeded();
  const [soft, loud, still] = await heldWhile(() => page.waitForTimeout(3300), 0.1, 2.1, 2.8);
  expect(loud! / soft!).toBeGreaterThan(3);
  expect(still! / loud!).toBeGreaterThan(0.8);
  expect(still! / loud!).toBeLessThan(1.25);

  // A string that is plucked cannot grow, and nobody is offered that.
  await page.getByTestId('instrument-harp').click();
  await expect(page.getByTestId('held-key')).toHaveCount(0);
});

test('all recordings can be fetched at once, also while something else is done, and then an instrument plays without a connection', async ({
  page,
  context,
}) => {
  await installEar(page);
  await installMidi(page);
  let isCut = true;
  let bring = () => {};
  const rest = new Promise<void>((done) => (bring = done));
  let came = 0;
  await page.route(/\/(instruments|choir|singers|beats)\/[^/]+\.(flac|mp3)$/, async (route) => {
    if (isCut) return route.abort();
    came += 1;
    if (came > 12) await rest;
    return route.continue();
  });
  await openFresh(page);
  await page.goto('./#/settings/sound');
  const card = page.getByTestId('all-sounds');
  const press = card.getByTestId('all-sounds-fetch');
  await expect(press).toHaveText(/^Fetch \d+ files \(\d+ MB\)$/);
  const [, files, size] = /(\d+) files \((\d+) MB\)/.exec((await press.textContent())!)!;

  // Without a connection it soon gives up, and says so.
  await press.click();
  await expect(card.getByTestId('all-sounds-failed')).toContainText('could not be fetched');
  await expect(press).toHaveText(`Fetch ${files} files (${size} MB)`);

  // With one it counts, and goes on while its learner is on another page.
  isCut = false;
  await press.click();
  await expect(card.getByTestId('all-sounds-far')).toHaveText(
    new RegExp(`^12 of ${files} files, \\d+ of ${size} MB\\.$`),
  );
  await page.getByTestId('page-home').click();
  bring();
  await expect(page.getByTestId('home')).toBeVisible();
  await page.goto('./#/settings/sound');
  await expect(card.getByTestId('all-sounds-here')).toHaveText(
    `All ${files} files are here, ${size} MB in all.`,
    { timeout: 30_000 },
  );

  // An instrument that was never asked for by itself is there without a connection, once the browser keeps the app.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.goto('./#/instruments/oboe');
  await there(page);
  await page.getByTestId('instruments-look').click();
  await expect(page.getByTestId('instruments-heard')).toContainText('Test Keyboard');
  await sounded(page);
  await hold(page, 72, 500);
  expect((await sounded(page)).rounds).toHaveLength(1);
  await context.setOffline(false);
});

test('one person who sings is played from the cable: the voice goes over from key to key, and stops with the last', async ({
  page,
}) => {
  await installEar(page);
  await installMidi(page);
  await openFresh(page);
  await page.goto('./#/instruments/soprano');
  await there(page);
  await page.getByTestId('instruments-look').click();
  await expect(page.getByTestId('instruments-heard')).toContainText('Test Keyboard');
  // Such a voice sways by itself, and so there is no switch for that.
  await expect(page.getByTestId('held-sways')).toHaveCount(0);
  await sounded(page);
  await midiSend(page, [0x90, 72, 100]);
  await page.waitForTimeout(700);
  await midiSend(page, [0x90, 74, 100]);
  await midiSend(page, [0x80, 72, 0]);
  await page.waitForTimeout(700);
  await midiSend(page, [0x80, 74, 0]);
  const sung = await sounded(page);
  // No tone that the app makes, no recording that runs round: pieces of a voice, one after the other.
  expect([sung.tones.length, sung.rounds.length]).toEqual([0, 0]);
  expect(sungAlone(sung).length).toBeGreaterThan(1);
});
