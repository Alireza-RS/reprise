// Chords one after another as a player would take them: each in a shape that
// lies near the one before, so that what stays can stay and the rest moves by a
// step. That is how the ear can follow what a chord does.

import { chordIn, type Degree } from './degrees';
import { LETTER_SEMITONES } from './notes';
import type { Key } from './scales';

/** The bass note lies in the octave from here up. */
const BASS = 40;
/** The three upper notes lie around middle C: clear of the bass, and never shrill. */
const LOWEST = BASS + 12;
const HIGHEST = 77;
/** Where the middle one of the three would best lie, and how much a semitone away from there counts. */
const MIDDLE = 64;
const AWAY = 1 / 6;

const mod12 = (n: number) => ((n % 12) + 12) % 12;

/** The three notes in every order and octave that fits, each shape from low to high. */
function shapesOf(pcs: readonly number[]): number[][] {
  const shapes: number[][] = [];
  for (let low = LOWEST; low <= HIGHEST; low++) {
    if (!pcs.includes(low % 12)) continue;
    const others = pcs
      .filter((pc) => pc !== low % 12)
      .map((pc) => low + mod12(pc - low))
      .sort((a, b) => a - b);
    if (others.at(-1)! <= HIGHEST) shapes.push([low, ...others]);
  }
  return shapes;
}

/** How far the hand has to go from one shape to another, in semitones. */
const travel = (from: readonly number[], to: readonly number[]) =>
  from.reduce((sum, note, i) => sum + Math.abs(to[i]! - note), 0);

/** A way through the chords so far. */
interface Way {
  cost: number;
  hand: number[];
  before: Way | null;
}

export interface Voiced {
  bass: number;
  /** The three notes above it, from low to high. */
  hand: number[];
}

/**
 * A row of chords, as keys to press. The first one has its root at the bottom
 * of the hand. Of all the ways through the row it is the one with the least to
 * do: taking the nearest shape each time instead would creep up the keyboard and
 * have to jump back at its end.
 */
export function voiced(degrees: readonly Degree[], key: Key): Voiced[] {
  const chords = degrees.map((degree) =>
    chordIn(degree, key).notes.map(({ letter, alter }) => mod12(LETTER_SEMITONES[letter] + alter)),
  );
  let ways: Way[] = [];
  chords.forEach((pcs, i) => {
    const shapes = shapesOf(pcs).filter((shape) => i > 0 || shape[0]! % 12 === pcs[0]);
    const soFar = ways;
    ways = shapes.map((hand) => {
      const here = Math.abs(hand[1]! - MIDDLE) * AWAY;
      let best: Way = { cost: i === 0 ? here : Infinity, hand, before: null };
      for (const before of soFar) {
        const cost = before.cost + travel(before.hand, hand) + here;
        if (cost < best.cost) best = { cost, hand, before };
      }
      return best;
    });
  });
  const hands: number[][] = [];
  let way: Way | null = ways.reduce<Way | null>(
    (best, one) => (best && best.cost <= one.cost ? best : one),
    null,
  );
  for (; way; way = way.before) hands.unshift(way.hand);
  return chords.map((pcs, i) => ({ bass: BASS + mod12(pcs[0]! - BASS), hand: hands[i]! }));
}
