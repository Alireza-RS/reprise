// A drum beat for a flow to lie on, made out of numbers.
//
// A bass drum is a low tone whose pitch falls as soon as it is struck. A snare
// is a short tone with a burst of noise over it, and a hi-hat only the sharp
// upper part of such noise. The beat they play is the plainest there is: the
// snare on two and four, the bass drum around it, and the hi-hat to count by.

import { dice } from '../random';
import type { Cut } from './snap';

export type Drum = 'kick' | 'snare' | 'hat';

/** On which slots of the bar each of them is struck. With three slots to a beat it swings. */
export const STRUCK: Record<Cut, Record<Drum, readonly number[]>> = {
  4: { kick: [0, 7, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
  3: { kick: [0, 5, 6], snare: [3, 9], hat: [0, 2, 3, 5, 6, 8, 9, 11] },
};

/** How long each of them can be heard, in seconds. */
const LENGTH: Record<Drum, number> = { kick: 0.32, snare: 0.2, hat: 0.05 };

const { exp, PI, sin } = Math;

/** One stroke as samples. */
export function stroke(drum: Drum, rate: number): Float32Array {
  const out = new Float32Array(Math.ceil(LENGTH[drum] * rate));
  // The same noise each time, so that every bar sounds alike.
  const roll = dice(drum === 'snare' ? 7 : 11);
  let [before, last] = [0, 0];
  for (let i = 0; i < out.length; i += 1) {
    const t = i / rate;
    const noise = 2 * roll() - 1;
    // What differs from one moment to the next is the sharp part of the noise.
    const sharp = (noise - 2 * last + before) / 4;
    before = last;
    last = noise;
    // It swells for a thousandth of a second, or it would begin with a crack.
    const swell = Math.min(1, t / 0.001);
    const at =
      drum === 'kick'
        ? // From 150 vibrations a second down to 50.
          0.9 * sin(2 * PI * (50 * t + (100 / 30) * (1 - exp(-30 * t)))) * exp(-t / 0.09)
        : drum === 'snare'
          ? 0.35 * sin(2 * PI * 190 * t) * exp(-t / 0.04) + 0.4 * noise * exp(-t / 0.05)
          : 0.5 * sharp * exp(-t / 0.014);
    // At its very end it is let down to nothing.
    out[i] = at * swell * Math.min(1, (out.length - i) / (0.005 * rate));
  }
  return out;
}

/** One bar of the beat as samples, to be played round and round: what still sounds at its end is heard at its beginning. */
export function drumBar(bpm: number, cut: Cut, rate: number): Float32Array {
  const seconds = (4 * 60) / bpm;
  const out = new Float32Array(Math.round(seconds * rate));
  for (const drum of ['kick', 'snare', 'hat'] as const) {
    const sound = stroke(drum, rate);
    for (const slot of STRUCK[cut][drum]) {
      const from = Math.round((slot / (4 * cut)) * seconds * rate);
      sound.forEach((value, i) => {
        out[(from + i) % out.length]! += value;
      });
    }
  }
  return out;
}
