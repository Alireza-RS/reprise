// What stands between the notes and the loudspeaker must add nothing of its
// own. A learner heard a haze after the notes: it was a room made of noise and
// a hand that turned quiet endings up. Neither is there any more, and these
// tests keep it so: a known tone goes in where the app's own sound goes in, and
// what comes out at the loudspeaker is measured sample by sample.

import { expect, test, type Page } from '@playwright/test';
import { begins, levelAt, loudest } from './hearing';
import { openFresh } from './helpers';
import { installRoom, recordedSamples, recordStart, type Recording } from './room';
import { inKind, installWeb, isFolk, isPrinted } from './web';

/** One chord, then nothing for eleven seconds, then the chord again. */
const CHORD = `X:1
T:One Chord
M:4/4
L:1/4
Q:1/4=60
K:C
[CEGc] z z z | z4 | z4 | [CEGc] z z z |]
`;

/** The loudest that everything together may be: the app's own setting, as it comes. */
const FULL = 0.9;
/** A piece is turned down by so much before anything else, to leave room for its loud places. */
const ROOM_TO_SPARE = 0.85;
/** The bend before the loudspeaker, as the app has it. */
const bent = (x: number) => (x <= 0.8 ? x : 0.8 + 0.2 * Math.tanh((x - 0.8) / 0.2));

/** Remembers every wire the app lays, so that a tone can be fed in where its own sound goes. */
const watchWires = (page: Page) =>
  page.addInitScript(() => {
    const connect = AudioNode.prototype.connect as (...to: unknown[]) => unknown;
    const wires: [AudioNode, AudioNode][] = [];
    (window as unknown as { __wires: typeof wires }).__wires = wires;
    AudioNode.prototype.connect = function (this: AudioNode, ...to: unknown[]) {
      if (to[0] instanceof AudioNode) wires.push([this, to[0]]);
      return connect.apply(this, to);
    } as typeof AudioNode.prototype.connect;
  });

/** Has a made-up piece played once, so that everything a piece goes through is there. */
async function playOnce(page: Page) {
  await watchWires(page);
  await installRoom(page, { gain: 0 });
  await installWeb(page, (url) => (isPrinted(url) || isFolk(url) ? 'silence' : inKind(url, CHORD)));
  await openFresh(page);
  await page.goto('./#/add');
  await page.getByTestId('which-song').fill('clair de lune jaëll');
  await page.getByTestId('search').click();
  const hear = page.getByTestId('free-pieces').locator('.find').first().getByTestId('find-hear');
  await hear.click();
  await expect(hear).toHaveAccessibleName('Stop');
  // (The piano is fetched first. Only then is the piece wired up.)
  await page.waitForFunction(() =>
    (window as unknown as { __wires: [AudioNode, AudioNode][] }).__wires.some(
      ([, to]) => to instanceof DynamicsCompressorNode,
    ),
  );
  return hear;
}

/**
 * A pure tone of a known strength, fed in beside the app's own sound: either
 * where everything goes in, or where a piece does. What reaches the loudspeaker
 * while it holds.
 */
async function tone(page: Page, into: 'everything' | 'a piece', strength: number) {
  await recordStart(page);
  await page.evaluate(
    async ({ into, strength }) => {
      const { __wires: wires } = window as unknown as { __wires: [AudioNode, AudioNode][] };
      const isBend = (node: AudioNode) =>
        node instanceof WaveShaperNode && node.curve?.length === 8193;
      const isHand = (node: AudioNode) =>
        node instanceof DynamicsCompressorNode && node.threshold.value === -2;
      const [halved] = wires.find(([, to]) => isBend(to))!;
      const [master] = wires.find(([, to]) => to === halved)!;
      const [piece] = wires.find(([, to]) => isHand(to))!;
      const target = into === 'everything' ? master : piece;
      const ctx = target.context;
      const wave = new OscillatorNode(ctx, { frequency: 440 });
      const level = new GainNode(ctx, { gain: strength });
      wave.connect(level).connect(target);
      wave.start();
      wave.stop(ctx.currentTime + 0.7);
      await new Promise((done) => setTimeout(done, 1000));
    },
    { into, strength },
  );
  const recording = await recordedSamples(page);
  const from = begins(recording) + 0.3;
  const held: Recording = {
    ...recording,
    samples: recording.samples.slice(
      Math.round(from * recording.rate),
      Math.round((from + 0.3) * recording.rate),
    ),
  };
  return { peak: loudest(held), held };
}

test('what is not too loud reaches the loudspeaker untouched, and what is too loud is rounded off', async ({
  page,
}) => {
  const hear = await playOnce(page);
  await hear.click();
  await page.waitForTimeout(400);

  // Twice as strong in, twice as strong out, up to four fifths of everything a sound card takes.
  for (const strength of [0.02, 0.2, 0.4, 0.8]) {
    const { peak } = await tone(page, 'everything', strength);
    expect(peak / (FULL * strength), `${strength}`).toBeGreaterThan(0.995);
    expect(peak / (FULL * strength), `${strength}`).toBeLessThan(1.005);
  }
  // And nothing is added to it: no overtone that was not sent in.
  const { held } = await tone(page, 'everything', 0.5);
  const own = levelAt(held, 0, 0.3, 440);
  expect(own).toBeGreaterThan(0.4);
  for (const times of [2, 3, 5])
    expect(levelAt(held, 0, 0.3, 440 * times) / own).toBeLessThan(1e-4);

  // Above that it is bent, and never comes to what would be cut off.
  for (const strength of [1, 1.3, 1.5, 3, 8]) {
    const { peak } = await tone(page, 'everything', strength);
    expect(peak / (FULL * bent(strength)), `${strength}`).toBeGreaterThan(0.99);
    expect(peak / (FULL * bent(strength)), `${strength}`).toBeLessThan(1.01);
    expect(peak).toBeLessThanOrEqual(FULL);
  }
});

test('a quiet place in a piece is not turned up, and a place that is too loud is held down', async ({
  page,
}) => {
  const hear = await playOnce(page);
  await hear.click();
  await page.waitForTimeout(400);

  // Quiet or of middling strength: out as it came in, but for the room that is left to spare.
  for (const strength of [0.01, 0.05, 0.3, 0.8]) {
    const { peak } = await tone(page, 'a piece', strength);
    const due = FULL * ROOM_TO_SPARE * strength;
    expect(peak / due, `${strength}`).toBeGreaterThan(0.985);
    expect(peak / due, `${strength}`).toBeLessThan(1.015);
  }
  // Twice what a sound card takes: held at about four fifths of it.
  const { peak } = await tone(page, 'a piece', 2);
  expect(peak).toBeGreaterThan(FULL * 0.72);
  expect(peak).toBeLessThan(FULL * 0.9);
});

test('after a chord is let go nothing is left in the air', async ({ page }) => {
  const hear = await playOnce(page);
  // (Once for nothing: a recorder can only be put on something that sounds.)
  await hear.click();
  await page.waitForTimeout(600);
  await recordStart(page);
  await hear.click();
  await page.waitForTimeout(4500);
  const recording = await recordedSamples(page);
  await hear.click();
  const peak = loudest(recording);
  expect(peak).toBeGreaterThan(0.05);
  // The chord lasts a second. Half a second after it, and for a second and a half from there.
  const from = Math.round((begins(recording) + 1.5) * recording.rate);
  const air = recording.samples.slice(from, from + Math.round(1.5 * recording.rate));
  expect(air.length).toBe(Math.round(1.5 * recording.rate));
  // (A room would be heard here at a three-hundredth of the chord. This is less than a ten-thousandth.)
  expect(loudest({ samples: air }) / peak).toBeLessThan(1e-4);
});
