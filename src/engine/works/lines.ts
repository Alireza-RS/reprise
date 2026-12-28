// What the lines of a stretch do, counted from its notes: who plays in it,
// who comes in when, and how often two of them begin a note at the same
// moment. A page about a piece says of it only what is counted here. How
// anything sounds is for the ears of whoever listens.
//
// Nothing here knows in what time is counted. Notes as they are played are
// counted in seconds, and notes as they are written in quarter notes (see
// written.ts): a stretch and its notes only have to be counted alike.

import type { Piece, PiecePart, Spot } from '../player/piece';
import type { Span } from './excerpt';

/** A place in a piece as its page has it: a bar by its printed number, and how many beats of it are over. */
export interface Place {
  bar: number;
  beats: number;
}

/**
 * The second at which a place falls, where the bar is played for the first
 * time. Inside a bar every beat is taken to be as long as the others. A bar
 * that the piece has not is no place: then it is not a number.
 */
export function secondOf(
  { bars, seconds }: Pick<Piece, 'bars' | 'seconds'>,
  { bar, beats }: Place,
): number {
  const i = bars.findIndex(({ number }) => number === bar);
  if (i < 0) return NaN;
  const ends = bars[i + 1]?.at ?? seconds;
  return bars[i]!.at + (Math.min(beats, bars[i]!.beats) / bars[i]!.beats) * (ends - bars[i]!.at);
}

/** A hair of time. */
const HAIR = 1e-4;

/** The notes of a part that begin in a stretch. */
export const beginning = (spots: readonly Spot[], { from, to }: Span): Spot[] =>
  spots.filter(({ at }) => at >= from - HAIR && at < to - HAIR);

/** For how much of a stretch a part sounds. Notes that lie over each other count once. */
export function soundingFor(spots: readonly Spot[], { from, to }: Span): number {
  let [sum, upTo] = [0, from];
  for (const { at, dur } of spots) {
    const [begins, ends] = [Math.max(at, upTo), Math.min(at + dur, to)];
    if (ends <= begins) continue;
    sum += ends - begins;
    upTo = ends;
  }
  return sum;
}

/** What a part does in a stretch. */
export interface Line {
  id: string;
  name: string;
  /** How many notes it begins there, and for how long it sounds. */
  notes: number;
  sounds: number;
  /** When its first note begins. */
  first: number;
}

/** The parts that play in a stretch, in the order in which they come in. Who comes in together stays in the order of the page. */
export function linesIn(parts: readonly PiecePart[], span: Span): Line[] {
  return parts
    .flatMap((part): Line[] => {
      const its = beginning(part.spots, span);
      if (its.length === 0 || part.isUnheard) return [];
      return [
        {
          id: part.id,
          name: part.name,
          notes: its.length,
          sounds: soundingFor(part.spots, span),
          first: its[0]!.at,
        },
      ];
    })
    .sort((a, b) => a.first - b.first);
}

/** The moments at which a line begins something. Notes of one chord are one moment. */
function moments(spots: readonly Spot[], span: Span): number[] {
  const out: number[] = [];
  for (const { at } of beginning(spots, span))
    if (out.length === 0 || at - out.at(-1)! > HAIR) out.push(at);
  return out;
}

/**
 * Of the moments at which one line begins a note in a stretch: how many there
 * are, and at how many of them the other begins one too. `within` says how
 * close two beginnings are that count as one moment: next to nothing for
 * notes as they are written, more for notes as somebody played them.
 */
export function meeting(
  one: readonly Spot[],
  other: readonly Spot[],
  span: Span,
  within: number,
): { of: number; together: number } {
  const theirs = moments(other, { from: span.from - within, to: span.to + within });
  let next = 0;
  let together = 0;
  const mine = moments(one, span);
  for (const at of mine) {
    while (next < theirs.length && theirs[next]! < at - within) next += 1;
    if (next < theirs.length && Math.abs(theirs[next]! - at) <= within) together += 1;
  }
  return { of: mine.length, together };
}

/** The piano keys between which a line moves in a stretch, and how many different ones it touches. */
export function reachIn(
  spots: readonly Spot[],
  span: Span,
): { low: number; high: number; keys: number } | null {
  const its = beginning(spots, span).map(({ high }) => high);
  if (its.length === 0) return null;
  return { low: Math.min(...its), high: Math.max(...its), keys: new Set(its).size };
}

/** The highest note of every moment of a line, in order. Notes that begin within a hair of each other are one moment. */
export function topsOf(line: readonly Spot[], within: number): Spot[] {
  const out: Spot[] = [];
  for (const note of [...line].sort((a, b) => a.at - b.at)) {
    const last = out.at(-1);
    if (!last || note.at - last.at > within) out.push(note);
    else if (note.high > last.high) out[out.length - 1] = { ...note, at: last.at };
  }
  return out;
}
