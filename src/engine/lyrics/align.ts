// Finds out at which second each word of a song is sung, where one text has the
// words and another has words with seconds. The two are hardly ever the same:
// people hear things differently, break their lines elsewhere, and leave out
// the last chorus. So both are laid side by side word by word, in their order,
// the way that leaves the fewest words without a partner.

import { pairUp } from '../pairs';
import type { TimedLine } from './timed';

export interface SungWord {
  /** With which letter of its line the word begins, counted from 0. */
  letter: number;
  /** On the record. */
  second: number;
}

/** What a text with seconds says about the words of a song. */
export interface Sung {
  /** The words of each line that were found in it. None where too few of them were. */
  lines: SungWord[][];
  /**
   * The share of all words that were found in rows of three and more. Any two songs have an "I" and a
   * "the" in common, but hardly ever three words in a row.
   */
  same: number;
}

interface Word {
  /** As it is compared: small letters and nothing else. */
  bare: string;
  letter: number;
}

const wordsOf = (line: string): Word[] =>
  [...line.matchAll(/\S+/g)].flatMap(({ 0: word, index }) => {
    const bare = word
      .toLowerCase()
      .normalize('NFD')
      .replace(/[^\p{L}\p{N}]/gu, '');
    return bare ? [{ bare, letter: index }] : [];
  });

/** Nobody sings slower than this for long: the rest of the time after a line is silence. In seconds for a syllable. */
const SLOWEST = 0.5;
/** About so much of the time until the next line is sung. */
const SUNG = 0.76;

/** Roughly: each group of vowels is one. */
const syllables = (bare: string) =>
  Math.max(1, bare.match(/[aeiouyàâäæéèêëîïôöœùûü]+/g)?.length ?? 1);

/** The words of a timed text with a second for each of them. Between two lines they are spread by their syllables. */
function spread(timed: readonly TimedLine[]): { bare: string; second: number }[] {
  return timed.flatMap(({ at, words }, i) => {
    const its = wordsOf(words);
    const long = its.map(({ bare }) => syllables(bare));
    const all = long.reduce((sum, one) => sum + one, 0);
    const next = timed[i + 1]?.at ?? Infinity;
    const pace = Math.min(SLOWEST, ((next - at) * SUNG) / all);
    let done = 0;
    return its.map(({ bare }, k) => {
      const second = at + done * pace;
      done += long[k]!;
      return { bare, second };
    });
  });
}

/** How much two words are the same: 2 for the same, 1 where one letter differs or one has lost its end. */
function alike(a: string, b: string): number {
  if (a === b) return 2;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  if (short.length < 3 || long.length - short.length > 2) return 0;
  let same = 0;
  while (same < short.length && short[same] === long[same]) same += 1;
  let tail = 0;
  while (tail < short.length - same && short.at(-1 - tail) === long.at(-1 - tail)) tail += 1;
  return short.length - same - tail <= 1 && long.length - same - tail <= 2 ? 1 : 0;
}

/** Where less of a line is found, only words were found that are in every song. */
const ENOUGH = 1 / 3;

/** Looks for the words of each line in the timed text. `late` moves that text as a whole, in seconds. */
export function whenSung(lines: readonly string[], timed: readonly TimedLine[], late = 0): Sung {
  const found = lines.map((): SungWord[] => []);
  const count = lines.map((line) => wordsOf(line).length);
  const mine = lines.flatMap((line, at) => wordsOf(line).map((word) => ({ ...word, line: at })));
  const theirs = spread(timed);
  if (mine.length === 0 || theirs.length === 0) return { lines: found, same: 0 };

  // (Words that follow each other in both belong together rather than those that only happen to be alike.)
  const pairs = pairUp(
    mine.length,
    theirs.length,
    (i, k) => alike(mine[i]!.bare, theirs[k]!.bare),
    1,
  );
  for (const [i, k] of pairs)
    found[mine[i]!.line]!.push({ letter: mine[i]!.letter, second: theirs[k]!.second + late });
  let inRows = 0;
  let row = 0;
  pairs.forEach(([i, k], at) => {
    row += 1;
    const next = pairs[at + 1];
    if (next && next[0] === i + 1 && next[1] === k + 1) return;
    if (row >= 3) inRows += row;
    row = 0;
  });
  return {
    lines: found.map((words, line) => (words.length >= count[line]! * ENOUGH ? words : [])),
    same: inRows / mine.length,
  };
}

/** Whether both texts are of one song, though people hear it differently, or have only a part of it. */
export const isSameSong = ({ same }: Sung): boolean => same >= 0.1;

/**
 * At which second the singing is at a letter of a line, from the words of it that were found. Null
 * where none was. Before the first word and behind the last one it goes on as fast as in between.
 */
export function secondAt(words: readonly SungWord[], letter: number): number | null {
  if (words.length === 0) return null;
  const pace =
    words.length > 1
      ? (words.at(-1)!.second - words[0]!.second) / (words.at(-1)!.letter - words[0]!.letter)
      : 0.08;
  const next = words.findIndex((word) => word.letter >= letter);
  if (next === 0) return words[0]!.second - (words[0]!.letter - letter) * pace;
  if (next < 0) return words.at(-1)!.second + (letter - words.at(-1)!.letter) * pace;
  const [a, b] = [words[next - 1]!, words[next]!];
  return a.second + ((letter - a.letter) / (b.letter - a.letter)) * (b.second - a.second);
}
