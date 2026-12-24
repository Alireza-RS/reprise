// Guessing a key from how much there is of each of the twelve note names.
//
// A key uses its home note and the fifth above it most, and foreign notes
// least, which gives a typical skyline of twelve bars. The two skylines below
// are the ratings listeners gave: after a few chords in a key they heard one
// of the twelve notes and said how well it fitted (Krumhansl and Kessler 1982,
// doi 10.1037/0033-295x.89.4.334). Every other key is one of the two, turned
// round to its own home. The key whose skyline runs most like the sound's own
// is the best guess, and how far it is ahead says how sure that is.

import type { Mode } from '../music/scales';

/** Twelve bars each for major and minor, counted in semitones up from the home note. */
export type Skylines = Readonly<Record<Mode, readonly number[]>>;

/** How well each note fits a key. */
export const KEY_SKYLINES: Skylines = {
  major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
  minor: [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
};

export interface KeyGuess {
  /** The home note, 0 for C to 11 for B. */
  pc: number;
  mode: Mode;
  /** How well the two skylines run together: 1 is perfectly, 0 is not at all, below 0 is against each other. */
  fit: number;
}

/** How much there is of each note name, 0 for C to 11 for B, in a list of notes with their lengths. */
export function noteWeights(notes: Iterable<{ midi: number; length: number }>): number[] {
  const out = new Array<number>(12).fill(0);
  for (const { midi, length } of notes) out[((Math.round(midi) % 12) + 12) % 12]! += length;
  return out;
}

/** Pearson's correlation: whether two rows of numbers go up and down together. */
function correlation(a: readonly number[], b: readonly number[]): number {
  const mean = (x: readonly number[]) => x.reduce((s, v) => s + v, 0) / x.length;
  const ma = mean(a);
  const mb = mean(b);
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < a.length; i += 1) {
    const da = a[i]! - ma;
    const db = b[i]! - mb;
    ab += da * db;
    aa += da * da;
    bb += db * db;
  }
  return aa > 0 && bb > 0 ? ab / Math.sqrt(aa * bb) : 0;
}

/** All 24 keys, the best match first. */
export function rankKeys(weights: readonly number[], skylines = KEY_SKYLINES): KeyGuess[] {
  const out: KeyGuess[] = [];
  for (const mode of ['major', 'minor'] as const) {
    for (let pc = 0; pc < 12; pc += 1) {
      const skyline = weights.map((_, note) => skylines[mode][(note - pc + 12) % 12]!);
      out.push({ pc, mode, fit: correlation(weights, skyline) });
    }
  }
  return out.sort((a, b) => b.fit - a.fit);
}
