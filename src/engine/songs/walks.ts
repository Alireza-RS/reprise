// The chords of a song one after another, as numbers: its walk away from home
// and back. Two songs in different keys can be laid side by side that way, and
// a pattern of chords looked for in all of them at once.
//
// A walk is kept as text, one letter for each chord, because finding a pattern
// in it is then the same as finding a word in a sentence.

import type { Chord } from '../music/chords';
import { degreeOf, type ChordKind, type Degree } from '../music/degrees';
import type { Letter } from '../music/notes';
import type { Key, Mode } from '../music/scales';
import type { Score } from '../score/score';

const KINDS: readonly ChordKind[] = ['major', 'minor', 'dim', 'aug'];
/** One letter for each of the twelve places above home and the four kinds of chord. */
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuv';

export const letterOf = ({ at, kind }: Degree): string =>
  LETTERS[at * KINDS.length + KINDS.indexOf(kind)]!;

export function degreeAt(letter: string): Degree {
  const index = LETTERS.indexOf(letter);
  return { at: Math.floor(index / KINDS.length), kind: KINDS[index % KINDS.length]! };
}

export interface Walk {
  mode: Mode;
  /** A letter for each chord. One that is only struck again is there once. */
  letters: string;
}

/** Stands in the letters where a song goes into another key, and no pattern goes on. */
export const BREAK = ' ';

/** For the list of free pieces: "MAUcA" in major, "m…" in minor. */
export const writeWalk = ({ mode, letters }: Walk): string =>
  `${mode === 'major' ? 'M' : 'm'}${letters}`;

export const readWalk = (text: string): Walk => ({
  mode: text.startsWith('M') ? 'major' : 'minor',
  letters: text.slice(1),
});

/** A chord of a song, with where it stands there. */
export interface Step extends Degree {
  /** As the song has it: "G7". */
  symbol: string;
  bar: number;
}

type Harmony = Pick<Score, 'chordSymbols' | 'key'>;

/** The key that a chord by itself is the home of. Null for one that nothing comes to rest on. */
function keyOn(chord: Chord): Key | null {
  const { kind } = degreeOf(chord, C_MAJOR);
  if (kind !== 'major' && kind !== 'minor') return null;
  const [letter, sign] = chord.rootName;
  const alter = sign === '#' ? 1 : sign === 'b' ? -1 : 0;
  return { tonic: { letter: letter as Letter, alter }, mode: kind };
}
const C_MAJOR: Key = { tonic: { letter: 'C', alter: 0 }, mode: 'major' };

/**
 * The key in which a song's chords are at home. The signs at the beginning of the page are a first
 * guess only: many files have none where there should be some, and they are the same for a major
 * key and a minor one. The two ends of a song say more. Null when they leave it open.
 */
export function homeKey({ chordSymbols, key }: Harmony): Key | null {
  const first = chordSymbols[0]?.chord;
  const last = chordSymbols.at(-1)?.chord;
  if (!first || !last) return null;
  const end = degreeOf(last, key);
  if (end.at === 0 && end.kind === key.mode) return key;
  const from = keyOn(first);
  if (!from) return null;
  const { at, kind } = degreeOf(last, from);
  // It ends on the chord it began with.
  if (at === 0 && kind === from.mode) return from;
  // It began in minor and ends on the major chord in its place, as old songs like to do.
  if (at === 0 && from.mode === 'minor' && kind === 'major') return from;
  // It ends on the chord that leans on the first one, so that it can go round.
  if (at === 7 && kind === 'major') return from;
  return null;
}

/** The chords of a song in the order they are written. One that is only struck again, or gets another note on top, is one step. */
export function stepsOf({ chordSymbols, key }: Harmony): Step[] {
  const steps: Step[] = [];
  for (const { symbol, chord, bar } of chordSymbols) {
    const degree = degreeOf(chord, key);
    const last = steps.at(-1);
    if (last?.at === degree.at && last.kind === degree.kind) continue;
    steps.push({ ...degree, symbol, bar });
  }
  return steps;
}

export const lettersOf = (degrees: readonly Degree[]): string => degrees.map(letterOf).join('');

/** Where in a walk a pattern begins, each place once, also where one overlaps the next. */
export function placesOf(letters: string, pattern: string): number[] {
  const places: number[] = [];
  if (pattern === '') return places;
  for (let i = letters.indexOf(pattern); i >= 0; i = letters.indexOf(pattern, i + 1))
    places.push(i);
  return places;
}

/**
 * The same chords in a round, begun at another one of them: V vi IV I for I V vi IV. Not the
 * pattern itself. None for a pattern that holds the same chord twice in a row where it closes,
 * for then it does not go round.
 */
export function begunElsewhere(pattern: string): string[] {
  if (pattern.length < 3 || pattern[0] === pattern.at(-1)) return [];
  const rounds = Array.from(
    { length: pattern.length - 1 },
    (_, i) => pattern.slice(i + 1) + pattern.slice(0, i + 1),
  );
  return [...new Set(rounds)].filter((one) => one !== pattern);
}

export interface After {
  /** In how many songs the pattern is there at all. */
  songs: number;
  /** What comes after it, and in how many of these songs it does at least once. The most frequent first. */
  next: { degree: Degree; songs: number }[];
  /** In how many of them a song ends with it. */
  ends: number;
}

/**
 * What comes after a pattern in a number of songs. Songs are counted and not places: otherwise a
 * song that goes round on four chords for three minutes would outvote twenty others.
 */
export function whatComesAfter(walks: readonly Walk[], pattern: string): After {
  const next = new Map<string, number>();
  let songs = 0;
  let ends = 0;
  for (const { letters } of walks) {
    const places = placesOf(letters, pattern);
    if (places.length === 0) continue;
    songs += 1;
    const after = new Set(places.map((i) => letters[i + pattern.length] ?? BREAK));
    if (after.delete(BREAK)) ends += 1;
    for (const letter of after) next.set(letter, (next.get(letter) ?? 0) + 1);
  }
  return {
    songs,
    ends,
    next: [...next]
      .map(([letter, count]) => ({ degree: degreeAt(letter), songs: count }))
      .sort((a, b) => b.songs - a.songs || a.degree.at - b.degree.at),
  };
}

/** Fewer songs than this say little about what usually happens. */
const ENOUGH = 5;

/**
 * What comes after a pattern, and which part of it that was told by. Hardly any song may have all
 * of it. Then its beginning is let go, chord by chord, until enough of them have the rest.
 */
export function whatUsuallyComes(
  walks: readonly Walk[],
  pattern: string,
): After & { pattern: string } {
  const after = { ...whatComesAfter(walks, pattern), pattern };
  if (after.songs >= ENOUGH || pattern.length <= 1) return after;
  return whatUsuallyComes(walks, pattern.slice(1));
}

/**
 * What a song does most: the longest run of three or four chords that comes back, and how often.
 * Null when nothing does.
 */
export function mostRepeated(letters: string): { pattern: string; times: number } | null {
  for (const length of [4, 3]) {
    let best: { pattern: string; times: number } | null = null;
    for (let i = 0; i + length <= letters.length; i++) {
      const pattern = letters.slice(i, i + length);
      const times = apart(letters, pattern);
      if (times > 1 && times > (best?.times ?? 1)) best = { pattern, times };
    }
    if (best) return best;
  }
  return null;
}

/** How often a pattern fits into a walk one after another, without two sharing a chord. */
function apart(letters: string, pattern: string): number {
  return letters.split(pattern).length - 1;
}
