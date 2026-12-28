// The sentences of a tune, counted from its notes: where one ends and the
// next begins, how much two of them have in common, and what sounds under
// the last note of each. A sentence is taken to end on a long note: one after
// which the tune waits at least twice as long as it usually does from one
// note to the next. That is one sign of an ending among several, and the one
// that can be counted without knowing anything else about the tune.
//
// Nothing here knows in what time is counted (see lines.ts). What a page says
// of a piece is counted from its notes as they are written.

import type { Spot } from '../player/piece';
import { topsOf } from './lines';

export interface Sentence {
  /** From the beginning of its first note to the end of its last. */
  from: number;
  to: number;
  /** Its notes: the highest of each moment of the line. */
  notes: readonly Spot[];
}

/** The middle one of some numbers: as many are smaller as are larger. */
function middle(numbers: readonly number[]): number {
  const sorted = [...numbers].sort((a, b) => a - b);
  const half = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2;
}

/** How long a tune usually waits from the beginning of one note to the beginning of the next. Nought for a tune of one note. */
export function usualWait(line: readonly Spot[], within: number): number {
  const tops = topsOf(line, within);
  return tops.length < 2 ? 0 : middle(tops.slice(1).map((note, i) => note.at - tops[i]!.at));
}

/**
 * A tune cut into sentences at its long notes. A note ends a sentence when
 * the next one begins at least `long` times the usual wait after it; the last
 * note of the tune ends one in any case.
 */
export function sentencesOf(line: readonly Spot[], within: number, long = 2): Sentence[] {
  const tops = topsOf(line, within);
  const usual = usualWait(line, within);
  const out: Sentence[] = [];
  let first = 0;
  tops.forEach((note, i) => {
    const next = tops[i + 1];
    if (next && next.at - note.at < long * usual - within) return;
    out.push({ from: tops[first]!.at, to: note.at + note.dur, notes: tops.slice(first, i + 1) });
    first = i + 1;
  });
  return out;
}

/** How many notes two sentences have in common from their beginnings on: the same key at the same moment of the sentence. */
export function sharedFrom(one: Sentence, other: Sentence, within: number): number {
  let shared = 0;
  while (shared < one.notes.length && shared < other.notes.length) {
    const [a, b] = [one.notes[shared]!, other.notes[shared]!];
    if (a.high !== b.high || Math.abs(a.at - one.from - (b.at - other.from)) > within) break;
    shared += 1;
  }
  return shared;
}

/** The notes of several lines that sound at a moment, lowest first. A note that ends at that moment is over. */
export function soundingAt(
  lines: readonly (readonly Spot[])[],
  at: number,
  within: number,
): Spot[] {
  return lines
    .flatMap((line) =>
      line.filter((note) => note.at <= at + within && note.at + note.dur > at + within),
    )
    .sort((a, b) => a.high - b.high);
}
