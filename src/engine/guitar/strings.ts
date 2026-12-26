// The six strings of a guitar, and where each note lies on them.
//
// Guitarists count the strings from the thinnest: the first string is the
// highest, the sixth the lowest. Written music for the guitar stands an octave
// above what sounds. Everything here is in sounding notes.

import { centsBetween, midiToHz } from '../music/pitch';

/** What the open strings sound in the usual tuning, from the sixth string to the first: E A D G B E. */
export const OPEN_STRINGS = [40, 45, 50, 55, 59, 64] as const;
/** The strings in the same order, by their numbers. */
export const STRINGS = [6, 5, 4, 3, 2, 1] as const;
/** The letter of each open string, in the same order. */
export const STRING_LETTERS = ['E', 'A', 'D', 'G', 'B', 'E'] as const;

/** What a string sounds when no finger is on it. */
export const openOf = (string: number): number => OPEN_STRINGS[6 - string]!;

export interface Place {
  /** 6 is the lowest string, 1 the highest. */
  string: number;
  /** 0 is the open string. */
  fret: number;
}

/** A fret shortens the string by one semitone's worth: each fret is one semitone up. */
export const midiAt = ({ string, fret }: Place): number => openOf(string) + fret;

/** Every place where a note lies up to a fret, the lowest string first. */
export function placesOf(midi: number, lastFret = 12): Place[] {
  return STRINGS.map((string) => ({ string, fret: midi - openOf(string) })).filter(
    ({ fret }) => fret >= 0 && fret <= lastFret,
  );
}

/** The frets that four fingers reach without the hand moving: the first position. */
export const FIRST_POSITION = 4;

/**
 * Where a note is played in first position. A note that an open string has is played there, and
 * not on the fourth or fifth fret of the string below: that is the highest string which reaches it.
 */
export function firstPosition(midi: number): Place | null {
  for (const string of [1, 2, 3, 4, 5, 6]) {
    const fret = midi - openOf(string);
    if (fret >= 0 && fret <= FIRST_POSITION) return { string, fret };
  }
  return null;
}

/**
 * How far a pitch is from the note of a string, in cents: minus is too low. A string cannot be an
 * octave too high without breaking, so a reading up there is the same string, heard by its second
 * wave, and is folded down.
 */
export function centsFromString(hz: number, string: number, a4?: number): number {
  const cents = centsBetween(hz, midiToHz(openOf(string), a4));
  return cents > 900 && cents < 1500 ? cents - 1200 : cents;
}

/** The string whose note a pitch is nearest to, and how far from it. */
export function nearestString(hz: number, a4?: number): { string: number; cents: number } {
  let best = { string: 6, cents: Infinity };
  for (const string of STRINGS) {
    const cents = centsBetween(hz, midiToHz(openOf(string), a4));
    if (Math.abs(cents) < Math.abs(best.cents)) best = { string, cents };
  }
  return best;
}
