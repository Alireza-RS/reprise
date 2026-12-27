// The ladder on which somebody sings.
//
// A piano has cut the octave into twelve equal steps, once and for all. A
// voice has not: every singer has rungs of their own, and in much of the
// world's music some of them lie between two keys. So no table of a scale is
// used here. All the time that a singer spends on held notes is laid out by
// height, as sand is poured on a line: where a singer comes back to again and
// again it piles up, and the tops of the piles are the rungs. How wide a pile
// is says how exactly the singer keeps to it.
//
// All of it is counted from one of the rungs, the home note, on which the
// phrases come to rest.

import type { Held } from './notes';

export interface Rung {
  /** A piano key with decimals. */
  midi: number;
  /** How far the singer strays from it, in cents: two thirds of the time it is no further than this. */
  spread: number;
  /** For how much of the time on held notes it is sung, 0 to 1. */
  share: number;
  /** Between which heights a note is counted to it. */
  from: number;
  to: number;
}

/** The sand lies in heaps this wide, in semitones, on a line that is looked at in steps of this. */
const GRAIN = 0.2;
const STEP = 0.05;
/** What is no pile: less than this share of all of it, or less than so many ms, */
const LEAST_SHARE = 0.015;
const LEAST_MS = 350;
/** and a top that rises out of its neighbour's slope by less than this share of its height. */
const VALLEY = 0.82;
/** A note counts to a rung no further away than this, in semitones. */
const REACH = 0.65;

const lengthOf = ({ from, to }: Held) => to - from;

/** The rungs, the lowest first. */
export function rungsOf(notes: readonly Held[]): Rung[] {
  if (notes.length === 0) return [];
  const heights = notes.map(({ midi }) => midi);
  const low = Math.min(...heights) - 1;
  const count = Math.ceil((Math.max(...heights) + 1 - low) / STEP) + 1;
  const sand = new Float64Array(count);
  let all = 0;
  for (const note of notes) {
    all += lengthOf(note);
    const at = (note.midi - low) / STEP;
    const wide = (3 * GRAIN) / STEP;
    for (let i = Math.max(0, Math.ceil(at - wide)); i <= Math.min(count - 1, at + wide); i += 1)
      sand[i]! += lengthOf(note) * Math.exp(-0.5 * (((i - at) * STEP) / GRAIN) ** 2);
  }
  // From top to top, with the lowest place between two of them. A top that hardly rises goes to its higher neighbour.
  const tops: number[] = [];
  for (let i = 1; i < count - 1; i += 1)
    if (sand[i]! > sand[i - 1]! && sand[i]! >= sand[i + 1]!) tops.push(i);
  const lowest = (a: number, b: number) => {
    let at = a;
    for (let i = a; i <= b; i += 1) if (sand[i]! < sand[at]!) at = i;
    return at;
  };
  for (;;) {
    let worst = -1;
    let least = VALLEY;
    for (let k = 1; k < tops.length; k += 1) {
      const [a, b] = [tops[k - 1]!, tops[k]!];
      const depth = sand[lowest(a, b)]! / Math.min(sand[a]!, sand[b]!);
      if (depth > least) [least, worst] = [depth, sand[a]! < sand[b]! ? k - 1 : k];
    }
    if (worst < 0) break;
    tops.splice(worst, 1);
  }
  const heightAt = (i: number) => low + i * STEP;
  return tops.flatMap((top, k) => {
    const midi = heightAt(top);
    const from = Math.max(midi - REACH, k > 0 ? heightAt(lowest(tops[k - 1]!, top)) : -Infinity);
    const to = Math.min(
      midi + REACH,
      k < tops.length - 1 ? heightAt(lowest(top, tops[k + 1]!)) : Infinity,
    );
    const its = notes.filter((note) => note.midi >= from && note.midi < to);
    const time = its.reduce((sum, note) => sum + lengthOf(note), 0);
    if (time < LEAST_SHARE * all || time < LEAST_MS) return [];
    const mean = its.reduce((sum, note) => sum + note.midi * lengthOf(note), 0) / time;
    const strays =
      its.reduce((sum, note) => sum + (note.midi - mean) ** 2 * lengthOf(note), 0) / time;
    return [{ midi: mean, spread: 100 * Math.sqrt(strays), share: time / all, from, to }];
  });
}

/** The rung that a height is counted to, by its place, or -1. */
export const rungAt = (rungs: readonly Rung[], midi: number): number =>
  rungs.findIndex(({ from, to }) => midi >= from && midi < to);

/**
 * The home note, as far as it can be guessed: the rung on which the phrases
 * come to rest. The longer the last note of a phrase is, the more it says, and
 * the end of the whole solo says the most. Null where nothing was held.
 */
export function homeOf(
  rungs: readonly Rung[],
  phrases: readonly (readonly Held[])[],
): number | null {
  const worth = rungs.map(({ share }) => 0.5 * share);
  const ends = phrases.flatMap((notes) => notes.at(-1) ?? []);
  for (const [i, note] of ends.entries()) {
    const at = rungAt(rungs, note.midi);
    if (at < 0) continue;
    const rests = Math.min(1, lengthOf(note) / 1000);
    worth[at]! += (0.4 + rests) * (i === ends.length - 1 ? 2 : 1);
  }
  const best = worth.indexOf(Math.max(...worth));
  return rungs[best]?.midi ?? null;
}

/** How far a rung lies above the home note, in cents. */
export const centsFrom = (home: number, midi: number): number => Math.round((midi - home) * 100);

/** The nearest place on a piano on which the home note is a key: a multiple of a hundred cents, and how far it is from there. */
export function besidePiano(cents: number): { key: number; off: number } {
  const key = 100 * Math.round(cents / 100);
  return { key, off: Math.round(cents - key) };
}
