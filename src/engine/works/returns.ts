// Where a tune comes back in a line, counted from its notes: the same notes
// again, the whole tune moved to other keys, only its rhythm and its ups and
// downs, or most of it. The tune is laid over the line wherever one of its
// notes could fall, and what lies under it is counted. So a return that
// begins half a bar later is found like one on the bar line, and so is one
// whose first notes have been changed.
//
// Nothing here knows in what time is counted (see lines.ts). What a page says
// of a piece is counted from its notes as they are written.

import type { Spot } from '../player/piece';
import { topsOf } from './lines';

/** How a tune stands at a place, held against the first time. */
export type Again =
  /** Every note of it at its moment, and nothing between them. */
  | 'same'
  /** The same, with every note moved by as many keys. */
  | 'moved'
  /** Its rhythm and its ups and downs, with steps of other sizes. */
  | 'changed'
  /** Most of its notes. The others are different, or not there. */
  | 'mostly';

export interface Return {
  /** Where the first note of the tune falls, or would fall. */
  at: number;
  kind: Again;
  /** By how many keys most of its notes are moved. Upwards is more than nought. */
  moved: number;
  /** How many of its notes are there, moved by that much, and how many it has. */
  kept: number;
  of: number;
}

/** The place of the first note that begins at a moment or later. */
function firstFrom(tops: readonly Spot[], at: number): number {
  let [low, high] = [0, tops.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (tops[middle]!.at < at) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** The note that begins at a moment, if there is one. */
function noteAt(tops: readonly Spot[], at: number, within: number): Spot | null {
  const note = tops[firstFrom(tops, at - within)];
  return note && note.at <= at + within ? note : null;
}

/** Whether two rows of notes go up, down and along at the same places. */
const goesAlike = (one: readonly Spot[], other: readonly Spot[]): boolean =>
  one.every(
    (note, i) =>
      i === 0 ||
      Math.sign(note.high - one[i - 1]!.high) === Math.sign(other[i]!.high - other[i - 1]!.high),
  );

const RANK: Record<Again, number> = { same: 0, moved: 1, changed: 2, mostly: 3 };

/**
 * The places of a line at which a tune stands, the first time among them, in
 * the order of the line. `within` says how close two beginnings are that
 * count as one moment, and `most` how much of the tune has to be there where
 * it is not there whole. Of places that lie over each other, the one that has
 * more of the tune counts.
 */
export function returnsOf(
  line: readonly Spot[],
  tune: readonly Spot[],
  within: number,
  most: number = 2 / 3,
): Return[] {
  const first = tune[0];
  if (!first || tune.length < 2) return [];
  const steps = tune.map(({ at }) => at - first.at);
  const long = steps.at(-1)!;
  const tops = topsOf(line, within);
  /** What lies under the tune when its first note is laid on a moment. */
  const laid = (at: number): Return | null => {
    const under = steps.map((step) => noteAt(tops, at + step, within));
    const moves = new Map<number, number>();
    under.forEach((note, i) => {
      if (!note) return;
      const move = note.high - tune[i]!.high;
      moves.set(move, (moves.get(move) ?? 0) + 1);
    });
    // By how much most of them are moved. Of two that are as many, the smaller move.
    const [moved, kept] = [...moves].sort(
      ([a, n], [b, m]) => m - n || Math.abs(a) - Math.abs(b),
    )[0] ?? [0, 0];
    const there = under.filter((note): note is Spot => note !== null);
    const between =
      firstFrom(tops, at + long + within) - firstFrom(tops, at - within) - there.length;
    const isItsRhythm = there.length === tune.length && between === 0;
    const kind: Again | null =
      isItsRhythm && kept === tune.length
        ? moved === 0
          ? 'same'
          : 'moved'
        : isItsRhythm && goesAlike(there, tune)
          ? 'changed'
          : kept >= most * tune.length
            ? 'mostly'
            : null;
    return kind && { at, kind, moved, kept, of: tune.length };
  };
  // Every moment on which the first note falls when some note of the tune lies on some note of the line.
  const places = tops.flatMap((note) => steps.map((step) => note.at - step)).sort((a, b) => a - b);
  const found: Return[] = [];
  let last = -Infinity;
  for (const at of places) {
    if (at - last <= within) continue;
    last = at;
    const one = laid(at);
    if (one) found.push(one);
  }
  found.sort((a, b) => RANK[a.kind] - RANK[b.kind] || b.kept - a.kept || a.at - b.at);
  const taken: Return[] = [];
  for (const one of found)
    if (taken.every(({ at }) => Math.abs(at - one.at) >= long / 2)) taken.push(one);
  return taken.sort((a, b) => a.at - b.at);
}
