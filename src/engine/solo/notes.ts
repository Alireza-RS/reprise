// The notes of a melody that nobody has written down.
//
// A line that goes up and down has to become a row of notes: from here to
// there it stayed at about this height. Every cut costs something, and so does
// every bit by which the line strays from the note it is counted to. The
// cheapest way to cut it is found by trying all of them, which sounds like
// much and is not: the best way to cut the first two seconds is a best way to
// cut some part of them, and one more note. Slides fall apart into pieces that
// are too short to be notes. What is left are the notes that were held.

import { middle, smoothed, stretches, type VoicePoint } from '../voice/line';

/** A note that was held, in ms and as a piano key with decimals. */
export interface Held {
  from: number;
  to: number;
  midi: number;
}

/** Every so many of the points one is looked at: a hundred to a second. */
const EVERY = 2;
/** The quick waver of a voice is evened out over this long, in ms. */
const EVEN = 100;
/** What a cut costs, in squared semitones and hundredths of a second: a tenth of a second of being a half step off, and half as much again. */
const CUT = 2.4;
/** A silence longer than this ends a note, in ms. */
const SILENCE = 70;
/** A note is held for at least this long, in ms, and strays no further than this on the whole, in semitones. */
const SHORTEST = 130;
const STRAYS = 0.42;
/** No note is longer than this, in hundredths of a second. */
const LONGEST = 1500;
/** What is left out at both ends of a note when its height is read, in ms. */
const EDGE = 35;

function cut(points: readonly VoicePoint[], out: Held[]): void {
  const even = smoothed(points, EVEN).filter((_, i) => i % EVERY === 0);
  const count = even.length;
  // Sums from the beginning on, so that how far any stretch strays from its mean is known at once.
  const [sums, squares] = [new Float64Array(count + 1), new Float64Array(count + 1)];
  const zero = even[0]!.midi;
  for (let i = 0; i < count; i += 1) {
    const x = even[i]!.midi - zero;
    sums[i + 1] = sums[i]! + x;
    squares[i + 1] = squares[i]! + x * x;
  }
  const strays = (a: number, b: number) =>
    squares[b]! - squares[a]! - (sums[b]! - sums[a]!) ** 2 / (b - a);
  const costs = new Float64Array(count + 1);
  const cameFrom = new Int32Array(count + 1);
  for (let to = 1; to <= count; to += 1) {
    costs[to] = Infinity;
    for (let from = Math.max(0, to - LONGEST); from < to; from += 1) {
      const cost = costs[from]! + strays(from, to) + CUT;
      if (cost < costs[to]!) [costs[to], cameFrom[to]] = [cost, from];
    }
  }
  const found: Held[] = [];
  for (let to = count; to > 0; to = cameFrom[to]!) {
    const from = cameFrom[to]!;
    const [first, last] = [even[from]!.ms, even[to - 1]!.ms];
    if (last - first < SHORTEST) continue;
    if (Math.sqrt(Math.max(0, strays(from, to)) / (to - from)) > STRAYS) continue;
    const inside = points.filter(({ ms }) => ms >= first + EDGE && ms <= last - EDGE);
    found.push({ from: first, to: last, midi: middle(inside.map(({ midi }) => midi)) });
  }
  out.push(...found.reverse());
}

/** The held notes of a melody, in order. */
export function heldIn(melody: readonly VoicePoint[]): Held[] {
  const out: Held[] = [];
  for (const points of stretches(melody, SILENCE))
    if (points.at(-1)!.ms - points[0]!.ms >= SHORTEST) cut(points, out);
  return out;
}

/** Two pieces of a note no further apart than this, in ms and in semitones, are one to whoever listens. */
const APART = 250;
const SAME = 0.5;
/** A note that is over sooner than this, in ms, is only passed on the way to another. */
const PASSING = 300;

/**
 * The notes that somebody who listens would call held. A voice wavers on a long
 * one, or takes hold of it again: then its pieces are put together. What the
 * voice only passes is left out. Where nothing is held for long, all of them count.
 */
export function longIn(notes: readonly Held[], least = PASSING): Held[] {
  const all: Held[] = [];
  for (const note of notes) {
    const last = all.at(-1);
    if (last && note.from - last.to <= APART && Math.abs(note.midi - last.midi) <= SAME) {
      const [before, more] = [last.to - last.from, note.to - note.from];
      last.midi = (before * last.midi + more * note.midi) / (before + more);
      last.to = note.to;
    } else all.push({ ...note });
  }
  const long = all.filter(({ from, to }) => to - from >= least);
  return long.length > 0 ? long : all;
}
