// What a chord does in a key, written as a number.
//
// The letters of a chord change when a song is moved to another key, but what
// the chord does there does not: C G Am F in C is the same walk as G D Em C in
// G. So a chord is taken here by how far its root lies above the home note and
// by what kind it is. It is written as musicians write that: a Roman numeral
// counts the notes of the key, large for a major chord and small for a minor one.

import type { Chord } from './chords';
import { LETTERS, LETTER_SEMITONES, type Letter } from './notes';
import { scaleOffsets, type Key, type Mode } from './scales';

export type ChordKind = 'major' | 'minor' | 'dim' | 'aug';

export interface Degree {
  /** How many semitones its root lies above the home note: 0 to 11. */
  at: number;
  kind: ChordKind;
}

export interface SpelledName {
  letter: Letter;
  alter: number;
}

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const pcOf = ({ letter, alter }: SpelledName) => mod12(LETTER_SEMITONES[letter] + alter);

/**
 * For each of the twelve places above home: which note of the key a chord there is counted by, and
 * whether that note is raised or lowered for it.
 */
const COUNTED: Readonly<Record<Mode, readonly (readonly [step: number, alter: number])[]>> = {
  major: [
    [1, 0],
    [2, -1],
    [2, 0],
    [3, -1],
    [3, 0],
    [4, 0],
    [4, 1],
    [5, 0],
    [6, -1],
    [6, 0],
    [7, -1],
    [7, 0],
  ],
  minor: [
    [1, 0],
    [2, -1],
    [2, 0],
    [3, 0],
    [3, 1],
    [4, 0],
    [4, 1],
    [5, 0],
    [6, 0],
    [6, 1],
    [7, 0],
    [7, 1],
  ],
};

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const;
const SIGNS: Readonly<Record<number, string>> = { [-1]: '♭', 0: '', 1: '♯' };
const TAILS: Readonly<Record<ChordKind, string>> = { major: '', minor: '', dim: '°', aug: '+' };

/** "V", "vi", "♭VII", "vii°". */
export function numeral({ at, kind }: Degree, mode: Mode): string {
  const [step, alter] = COUNTED[mode][at]!;
  const name = NUMERALS[step - 1]!;
  const isSmall = kind === 'minor' || kind === 'dim';
  return `${SIGNS[alter]}${isSmall ? name.toLowerCase() : name}${TAILS[kind]}`;
}

/** The same in signs that every keyboard has, for an address: "bVII", "viio". */
export const plainNumeral = (degree: Degree, mode: Mode): string =>
  numeral(degree, mode).replace('♭', 'b').replace('♯', '#').replace('°', 'o').replace('+', 'aug');

/** Reads what `numeral` or `plainNumeral` has written. Null for anything else. */
export function readNumeral(text: string, mode: Mode): Degree | null {
  const [, sign = '', name = '', tail = ''] =
    /^([b♭#♯]?)([IV]+|[iv]+)(o|°|aug|\+|)$/.exec(text) ?? [];
  const step = NUMERALS.findIndex((one) => one === name.toUpperCase()) + 1;
  if (step === 0) return null;
  const alter = sign === '' ? 0 : /[b♭]/.test(sign) ? -1 : 1;
  const at = COUNTED[mode].findIndex(([s, a]) => s === step && a === alter);
  if (at < 0) return null;
  const isSmall = name !== name.toUpperCase();
  const isDim = tail === 'o' || tail === '°';
  const isAug = tail !== '' && !isDim;
  // A diminished chord is written small, an augmented one large.
  if ((isDim && !isSmall) || (isAug && isSmall)) return null;
  return { at, kind: isDim ? 'dim' : isAug ? 'aug' : isSmall ? 'minor' : 'major' };
}

/** The seven chords that are made of the notes of the key alone, from the one on the home note up. */
export function ownChords(mode: Mode): Degree[] {
  const scale = scaleOffsets(mode);
  return scale.map((at, i) => {
    const above = (steps: number) => mod12(scale[(i + steps) % 7]! - at);
    return { at, kind: above(2) === 4 ? 'major' : above(4) === 6 ? 'dim' : 'minor' };
  });
}

/** What kind of chord it is, going by its third and its fifth. Null when it has no third, which leaves that open. */
export function chordKind(intervals: readonly number[]): ChordKind | null {
  const has = (n: number) => intervals.includes(n);
  if (has(4)) return has(8) && !has(7) ? 'aug' : 'major';
  if (has(3)) return has(6) && !has(7) ? 'dim' : 'minor';
  return null;
}

/**
 * Where a chord stands in a key. Sevenths and other notes on top are left out, and so is a bass
 * note of its own: they colour what the chord does and do not change it. A chord without a third
 * counts as the one that the key has in that place.
 */
export function degreeOf(chord: Pick<Chord, 'root' | 'intervals'>, key: Key): Degree {
  const at = mod12(chord.root - pcOf(key.tonic));
  const kind =
    chordKind(chord.intervals) ?? ownChords(key.mode).find((own) => own.at === at)?.kind ?? 'major';
  return { at, kind };
}

/** How far the notes of each kind of chord lie above its root. */
const TRIADS: Readonly<Record<ChordKind, readonly [number, number, number]>> = {
  major: [0, 4, 7],
  minor: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
};
const ENDINGS: Readonly<Record<ChordKind, string>> = {
  major: '',
  minor: 'm',
  dim: 'dim',
  aug: '+',
};

/** The note that lies `semitones` above another one and `steps` letters further on. */
function noteAbove(from: SpelledName, steps: number, semitones: number): SpelledName {
  const letter = LETTERS[(LETTERS.indexOf(from.letter) + steps) % 7]!;
  const alter = mod12(pcOf(from) + semitones - LETTER_SEMITONES[letter] + 6) - 6;
  return { letter, alter };
}

/** The same key by a name with one sign at most: the chord on it would be hard to read with two. */
const PLAIN = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
function plainly(note: SpelledName): SpelledName {
  if (Math.abs(note.alter) < 2) return note;
  const [letter, sign] = PLAIN[pcOf(note)]!;
  return { letter: letter as Letter, alter: sign === '#' ? 1 : sign === 'b' ? -1 : 0 };
}

export interface ChordInKey {
  /** What a songbook would print: "Em", "Bb". */
  symbol: string;
  /** Its three notes, from the root up. */
  notes: [SpelledName, SpelledName, SpelledName];
}

/** The chord that stands in this place of a key. */
export function chordIn({ at, kind }: Degree, key: Key): ChordInKey {
  const [step] = COUNTED[key.mode][at]!;
  const root = plainly(noteAbove(key.tonic, step - 1, at));
  const [, third, fifth] = TRIADS[kind];
  const sign = root.alter > 0 ? '#' : root.alter < 0 ? 'b' : '';
  return {
    symbol: `${root.letter}${sign}${ENDINGS[kind]}`,
    notes: [root, noteAbove(root, 2, third), noteAbove(root, 4, fifth)],
  };
}

// ---- how far it is from home --------------------------------------------------------

/** The chord that a key comes to rest on. */
export const homeOf = (mode: Mode): Degree => ({ at: 0, kind: mode });

export interface Move {
  note: SpelledName;
  /** The notes of the home chord that are nearest: two when it lies halfway between them. */
  to: SpelledName[];
  /** How many semitones away they are: 0 when the note is in the home chord itself. */
  by: number;
}

/** What each note of a chord has to do for the chord to become home. */
export function wayHome(degree: Degree, key: Key): Move[] {
  const home = chordIn(homeOf(key.mode), key).notes;
  return chordIn(degree, key).notes.map((note) => {
    const far = home.map((to) => mod12(pcOf(to) - pcOf(note) + 6) - 6);
    const by = Math.min(...far.map(Math.abs));
    return { note, to: home.filter((_, i) => Math.abs(far[i]!) === by), by };
  });
}

/** Whether a note lies below another one, going the short way round. */
export const isBelow = (note: SpelledName, other: SpelledName): boolean =>
  mod12(pcOf(other) - pcOf(note)) <= 6;

export type Job =
  /** The chord that the key rests on. */
  | 'home'
  /** Two of its three notes are in the home chord. */
  | 'near'
  /** It holds the note a half step below home, which leans up to it. */
  | 'leans'
  /** One note of the home chord, or none, and nothing that leans on home itself. */
  | 'away'
  /** A major chord from outside the key that leans on another chord as the fifth one leans on home. */
  | 'points'
  /** Any other chord from outside the key. */
  | 'borrowed';

/** What a chord does in its key, going by the notes it is made of. */
export function jobOf(degree: Degree, mode: Mode): Job {
  const { at, kind } = degree;
  if (at === 0 && kind === mode) return 'home';
  const notes = TRIADS[kind].map((n) => mod12(at + n));
  const home = TRIADS[mode].slice();
  const shared = notes.filter((n) => home.includes(n)).length;
  const scale = scaleOffsets(mode);
  if (shared < 2 && notes.includes(11) && notes.every((n) => n === 11 || scale.includes(n)))
    return 'leans';
  if (notes.every((n) => scale.includes(n))) return shared === 2 ? 'near' : 'away';
  return kind === 'major' && pointsTo(degree, mode) ? 'points' : 'borrowed';
}

/** The chord of the key that a major chord from outside it leans on: a fourth above, as home is above the fifth one. */
export function pointsTo({ at, kind }: Degree, mode: Mode): Degree | null {
  if (kind !== 'major') return null;
  const scale = scaleOffsets(mode);
  // What leans is its third, and only where that note is not in the key anyway.
  if (scale.includes(mod12(at + 4))) return null;
  const target = ownChords(mode).find((own) => own.at === mod12(at + 5));
  return target && target.kind !== 'dim' && target.at !== 0 ? target : null;
}
