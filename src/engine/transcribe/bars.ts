// How many beats make a bar, and which beat is the first of one.
//
// Nothing in the sound says "one". But the first beat of a bar is where most
// happens: the bass plays, the harmony changes, long notes begin. So each beat
// is asked how much it looks like a first one, and then the count is taken
// (in threes or in fours, beginning here or one beat later) whose firsts look
// most like firsts and whose others look least like them. Bars of two beats
// are not told from bars of four: that is a matter of how it is written, not
// of how it sounds.
//
// How much each sign counts was fitted to 328 songs of the free libraries, in
// which the bar lines are printed.

import { beatAt } from './beats';
import type { HeardNote } from './notes';

/** Off by so much of a beat, and a note still begins on it. */
const NEAR = 0.15;

/** The signs of a first beat, each from 0 to 1, one row for every beat. */
export function signsOf(beats: readonly number[], notes: readonly HeardNote[]): number[][] {
  const placed = notes.map((n) => {
    const from = beatAt(beats, n.from);
    return { ...n, from, to: Math.max(from + 0.1, beatAt(beats, n.to)) };
  });
  const lows = notes.map((n) => n.midi).sort((a, b) => a - b);
  const low = lows[Math.floor(lows.length / 4)] ?? 0;
  /** What begins on each beat. */
  const begins = beats.map((): (typeof placed)[number][] => []);
  for (const n of placed) {
    const beat = Math.round(n.from);
    if (Math.abs(n.from - beat) < NEAR) begins[beat]?.push(n);
  }
  /** For each beat, how much of each of the 12 notes sounds between two moments, counted from that beat. */
  const between = (from: number, to: number) => {
    const names = beats.map(() => new Float64Array(12));
    for (const n of placed) {
      const last = Math.min(beats.length - 1, Math.ceil(n.to - from));
      for (let i = Math.max(0, Math.floor(n.from - to)); i <= last; i += 1) {
        const shared = Math.min(i + to, n.to) - Math.max(i + from, n.from);
        if (shared > 0) names[i]![n.midi % 12] = names[i]![n.midi % 12]! + shared * n.sure;
      }
    }
    return names;
  };
  const allBefore = between(-1.9, -0.1);
  const allAfter = between(0.05, 1.85);
  const lowestAt = begins.map((some) => Math.min(...some.map((n) => n.midi)));
  return beats.map((_, i) => {
    const begun = begins[i]!;
    const [before, after] = [allBefore[i]!, allAfter[i]!];
    let both = 0;
    let a = 0;
    let b = 0;
    for (let k = 0; k < 12; k += 1) {
      both += before[k]! * after[k]!;
      a += before[k]! ** 2;
      b += after[k]! ** 2;
    }
    const lowest = lowestAt[i]!;
    const beside = [lowestAt[i - 1], lowestAt[i + 1]].filter((v) => v !== undefined);
    return [
      begun.length > 0 ? 1 : 0,
      begun.some((n) => n.midi <= low) ? 1 : 0,
      Math.min(1, begun.length / 4),
      Math.min(1, Math.max(0, ...begun.map((n) => n.to - n.from)) / 4),
      a > 0 && b > 0 ? 1 - both / Math.sqrt(a * b) : 0,
      Number.isFinite(lowest) ? beside.filter((v) => lowest < v).length / 2 : 0,
    ];
  });
}

/** How much each sign speaks for a first beat, and what a beat without any starts from. */
export const WEIGHTS = { base: -1.63, signs: [-0.87, 0.21, 0.55, 3.64, 0.56, 0.69] };

export interface Count {
  /** Beats in a bar. */
  beats: number;
  /** The first beat of the recording that begins a bar. */
  first: number;
}

/** Every way of counting, the likeliest first. With threes and fours, unless it is known how many it is. */
export function countsOf(
  signs: readonly (readonly number[])[],
  known?: number,
  weights = WEIGHTS,
): Count[] {
  const firstness = signs.map((row) =>
    row.reduce((sum, sign, i) => sum + sign * weights.signs[i]!, weights.base),
  );
  const out: (Count & { likely: number })[] = [];
  const worth = (beats: number, first: number) =>
    firstness.reduce(
      (sum, x, i) => sum - Math.log1p(Math.exp((i - first) % beats === 0 ? -x : x)),
      0,
    );
  for (const beats of known ? [known] : [3, 4]) {
    for (let first = 0; first < beats; first += 1) {
      // The third beat of four is a first one too, for whoever counts in twos.
      const likely =
        beats === 4
          ? Math.max(worth(4, first), worth(2, first % 2)) + worth(4, first) / 1000
          : worth(beats, first);
      out.push({ beats, first, likely });
    }
  }
  return out.sort((a, b) => b.likely - a.likely).map(({ beats, first }) => ({ beats, first }));
}
