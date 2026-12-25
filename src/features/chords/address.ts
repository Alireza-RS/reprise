// A pattern of chords as part of an address: "chords/major/I-V-vi-IV/G". So a
// song, a lesson or a bookmark can lead to one, and the window's back button
// takes a chord back.

import { parseNoteName } from '../../engine/music/notes';
import {
  plainNumeral,
  readNumeral,
  type Degree,
  type SpelledName,
} from '../../engine/music/degrees';
import type { Key, Mode } from '../../engine/music/scales';

export interface Asked {
  key: Key;
  pattern: readonly Degree[];
}

/** A pattern longer than this is a whole song. */
export const LONGEST = 8;

/** What the page begins with. */
const FIRST: Readonly<Record<Mode, { tonic: SpelledName; numerals: string }>> = {
  major: { tonic: { letter: 'C', alter: 0 }, numerals: 'I-IV-V-I' },
  minor: { tonic: { letter: 'A', alter: 0 }, numerals: 'i-VII-VI-V' },
};

/** "Bb", "F#": the names a key goes by in an address. */
export const plainName = ({ letter, alter }: SpelledName): string =>
  `${letter}${alter > 0 ? '#' : alter < 0 ? 'b' : ''}`;

const written = (pattern: readonly Degree[], mode: Mode) =>
  // A pattern without chords has a place in the address too.
  pattern.map((degree) => plainNumeral(degree, mode)).join('-') || '-';

export const addressOf = ({ key, pattern }: Asked): string =>
  ['chords', key.mode, written(pattern, key.mode), plainName(key.tonic)]
    .map(encodeURIComponent)
    .join('/');

export function patternIn(text: string, mode: Mode): Degree[] {
  const read = text
    .split('-')
    .map((numeral) => readNumeral(numeral, mode))
    .filter((degree) => degree !== null);
  return read.slice(0, LONGEST);
}

export function readAddress([first, numerals, name]: readonly string[]): Asked {
  const mode: Mode = first === 'minor' ? 'minor' : 'major';
  const start = FIRST[mode];
  const note = parseNoteName(name ?? '');
  return {
    key: {
      tonic:
        note && Math.abs(note.alter) < 2 ? { letter: note.letter, alter: note.alter } : start.tonic,
      mode,
    },
    pattern: patternIn(numerals ?? start.numerals, mode),
  };
}
