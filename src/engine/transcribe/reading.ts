// What can be told from the notes that were heard: the beats, the bars, the key
// and the chords. Nothing in the sound says any of these. Each is a guess, and
// the guesses build on each other. So whoever listens can put one of them
// right, such as "that is twice as fast as I count", and what follows from it
// is worked out again.

import { noteWeights, rankKeys, type KeyGuess } from '../listen/keyfind';
import { countsOf, signsOf, type Count } from './bars';
import { beatsIn, type Beats, type Known } from './beats';
import { chordsIn, hasChords, type HeardChord } from './harmony';
import { recounted } from './recount';
import { THERE, type HeardNote } from './notes';

/** What is taken out of the sound once and for all. */
export interface Heard {
  /** Every note that may be there, also the doubtful ones. */
  notes: HeardNote[];
  tune: HeardNote[];
}

export interface Reading {
  /** The notes that are taken to be there. */
  notes: HeardNote[];
  tune: HeardNote[];
  beats: Beats;
  count: Count;
  key: KeyGuess;
  /** None where one note sounds at a time. */
  chords: HeardChord[];
}

/** What a listener can say about it that is not in the sound for certain. */
export interface Wishes extends Known {
  /** Beats in a bar. */
  bar?: number;
  /** The bars begin so many beats later than it seemed. */
  later?: number;
}

/** With fewer notes than these there is no music to speak of. */
const FEW = 4;

/** How much more it counts that the notes are in the key than how often each of them comes. */
const PLAIN = 8;
const STEPS = new Set([0, 2, 4, 5, 7, 9, 11]);

/** The key in which the notes are most at home. */
export function keyOf(notes: readonly HeardNote[]): KeyGuess {
  const weights = noteWeights(
    notes.map((n) => ({ midi: n.midi, length: Math.min(2, n.to - n.from) * n.sure })),
  );
  const all = weights.reduce((a, b) => a + b, 0) || 1;
  /** How much of it needs no sign of its own in this key. */
  const plain = ({ pc, mode }: KeyGuess) => {
    const major = mode === 'major' ? pc : pc + 3;
    return weights.reduce(
      (sum, w, name) => (STEPS.has((name - major + 24) % 12) ? sum + w : sum),
      0,
    );
  };
  const worth = (key: KeyGuess) => key.fit + (PLAIN * plain(key)) / all;
  return rankKeys(weights).reduce((best, key) => (worth(key) > worth(best) ? key : best));
}

/** Everything a page needs, as far as it can be told. Null when there are too few notes. */
export function readingOf(heard: Heard, wishes: Wishes = {}): Reading | null {
  const notes = heard.notes.filter((n) => n.sure > THERE);
  if (notes.length < FEW) return null;
  // (Doubtful notes are asked as well: each counts for as much as it is likely.)
  const { until } = wishes;
  const beats = (until && recounted(until, wishes, heard.notes)) ?? beatsIn(heard.notes, wishes);
  if (!beats) return null;
  const guess = countsOf(signsOf(beats.at, heard.notes), wishes.bar)[0]!;
  const moved = (guess.first + (wishes.later ?? 0)) % guess.beats;
  const count = { ...guess, first: (moved + guess.beats) % guess.beats };
  const key = keyOf(notes);
  return {
    notes,
    tune: heard.tune,
    beats,
    count,
    key,
    chords: hasChords(notes) ? chordsIn(heard.notes, beats.at, count, key) : [],
  };
}
