// What a hall gives back of a clap: noise that dies away, the high tones sooner
// than the low ones, for air and curtains swallow those first. It is made here,
// and is no recording of any real hall. A sound that is run through it (a
// browser has a machine for that, the convolver) is heard as if it had been
// played there.

import { dice } from '../engine/random';

/** How long the hall takes until nothing of a clap is left, in seconds: a thousandth of it, which is sixty decibels less. */
const SECONDS = 1.7;
/** The nearest wall answers after so many seconds, and the hall fills up over so many. */
const NEAREST = 0.018;
const FILLS = 0.02;
/**
 * The tones from one frequency to another, in hertz, which share of that time they take to die, and how much alike the
 * two ears hear them: a long wave reaches both of them in the same moment, a short one does not.
 */
const BANDS: readonly (readonly [from: number, to: number, share: number, alike: number])[] = [
  [60, 250, 1.05, 0.9],
  [250, 1000, 1, 0.5],
  [1000, 3000, 0.85, 0.1],
  [3000, 7000, 0.6, 0],
  [7000, 14000, 0.38, 0],
];
/** Under this, in hertz, a hall only makes everything muddy. */
const MUD = 120;

/** Two such steps, one behind the other, let all through on one side of a frequency and take 24 decibels an octave on the other. */
const STEEP = [0.5412, 1.3066];
const EVEN = [Math.SQRT1_2, Math.SQRT1_2];

/** Takes away what lies under a frequency, or over it, in place (Robert Bristow-Johnson's formulas for such filters). */
function filter(
  x: Float32Array,
  rate: number,
  hz: number,
  keeps: 'over' | 'under',
  qs = STEEP,
): void {
  for (const q of qs) {
    const w = (2 * Math.PI * hz) / rate;
    const cos = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    const sign = keeps === 'over' ? 1 : -1;
    const a0 = 1 + alpha;
    const b0 = (1 + sign * cos) / 2 / a0;
    const b1 = (-sign * (1 + sign * cos)) / a0;
    const a1 = (-2 * cos) / a0;
    const a2 = (1 - alpha) / a0;
    let [x1, x2, y1, y2] = [0, 0, 0, 0];
    for (let i = 0; i < x.length; i += 1) {
      const now = x[i]!;
      const y = b0 * (now + x2) + b1 * x1 - a1 * y1 - a2 * y2;
      [x2, x1, y2, y1] = [x1, now, y1, y];
      x[i] = y;
    }
  }
}

/**
 * Noise is made with dice, and no two throws are equally strong at every height. Of sixty this one is the evenest: from
 * 60 to 8,000 hertz the two ears are never more than .4 decibels apart in any octave.
 */
const THROW = 11;

const strengthOf = (x: Float32Array) => x.reduce((sum, one) => sum + one * one, 0);

/** What each ear hears of the clap, as rows of samples. All of it together is as strong as the clap itself. */
export function hallOf(
  rate: number,
): [left: Float32Array<ArrayBuffer>, right: Float32Array<ArrayBuffer>] {
  const roll = dice(THROW);
  const before = Math.round(NEAREST * rate);
  const length = Math.round(1.3 * SECONDS * rate);
  const noises = () => BANDS.map(() => Float32Array.from({ length }, () => 2 * roll() - 1));
  const [one, other] = [noises(), noises()];
  const both: [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] = [
    new Float32Array(before + length),
    new Float32Array(before + length),
  ];
  for (const [b, [from, to, share, alike]] of BANDS.entries()) {
    if (from > 0.45 * rate) break;
    const near = one[b]!;
    const far = other[b]!.map((x, i) => alike * near[i]! + Math.sqrt(1 - alike ** 2) * x);
    // (Every band brings as much as it is wide, as white noise does.)
    const dies = Math.log(1000) / (SECONDS * share * rate);
    const parts = [near, far].map((noise) => {
      filter(noise, rate, from, 'over');
      filter(noise, rate, Math.min(to, 0.45 * rate), 'under');
      return noise.map((x, i) => x * Math.exp(-dies * i));
    });
    // (A hall that is louder on one side pulls everybody to it.)
    const strengths = parts.map(strengthOf);
    const middle = (strengths[0]! + strengths[1]!) / 2;
    parts.forEach((part, side) => {
      const evens = Math.sqrt(middle / strengths[side]!);
      for (let i = 0; i < length; i += 1) both[side]![before + i]! += evens * part[i]!;
    });
  }
  const fills = Math.round(FILLS * rate);
  for (const all of both) {
    for (let i = 0; i < fills; i += 1) all[before + i]! *= Math.sqrt(i / fills);
    filter(all, rate, MUD, 'over', EVEN);
  }
  const whole = Math.sqrt((strengthOf(both[0]) + strengthOf(both[1])) / 2);
  for (const all of both) for (let i = 0; i < all.length; i += 1) all[i]! /= whole;
  return both;
}
