// Where a whole piece is played. Many keys struck at once can add up to more
// than a sound card takes, and what goes over is cut off, which crackles. So a
// piece passes a hand on the desk that does nothing at all until such a moment
// comes, and then holds that moment back. Nothing else is done to the sound.
//
// Until 1.6.1 there was more here: a room made of noise, which left a haze for
// a second after every note, and a hand that also turned everything quiet up,
// the haze with it. A learner heard that as noise, and it is gone.

import { audio, output } from './engine';

/** How much of its loudness a piece keeps, so that the hand is hardly ever needed. */
const ROOM_TO_SPARE = 0.85;
/** From here on, in decibels under the most there is, the hand holds back: twenty parts become one. */
const HOLDS_FROM = -2;
const RATIO = 20;

/**
 * A browser's own hand makes up for what it holds back by turning everything up
 * a little: by six tenths of what the loudest sound there can be loses. This
 * takes it off again, so that a quiet note leaves as loud as it came.
 */
export const madeUp = (from = HOLDS_FROM, ratio = RATIO): number =>
  10 ** ((-from * (1 - 1 / ratio) * 0.6) / 20);

let made: { ctx: BaseAudioContext; into: GainNode } | null = null;

/** Where the notes of a whole piece go. */
export function stage(): AudioNode {
  const ctx = audio();
  if (made?.ctx === ctx) return made.into;
  const into = ctx.createGain();
  into.gain.value = ROOM_TO_SPARE;
  const desk = ctx.createDynamicsCompressor();
  desk.threshold.value = HOLDS_FROM;
  desk.knee.value = 0;
  desk.ratio.value = RATIO;
  desk.attack.value = 0.001;
  desk.release.value = 0.12;
  const even = ctx.createGain();
  even.gain.value = 1 / madeUp();
  into.connect(desk).connect(even).connect(output());
  made = { ctx, into };
  return into;
}

/**
 * Beside drums everybody else steps back a little, as in any band: a kick and
 * a chord that fall on the same beat then still fit under what a sound card
 * takes, and the hand on the desk has nothing to do. Measured on a plain
 * groove under a plain piano phrase (kick, snare and hi-hat; a tune over
 * chords), the drums then stand about 3 units of loudness under the piano.
 */
export const BESIDE_DRUMS = 0.71;

let band: { ctx: BaseAudioContext; into: GainNode } | null = null;

/** Where the notes of a piece with drums go. */
export function stageWithDrums(): AudioNode {
  const ctx = audio();
  if (band?.ctx === ctx) return band.into;
  const into = ctx.createGain();
  into.gain.value = BESIDE_DRUMS;
  into.connect(stage());
  band = { ctx, into };
  return into;
}
