// Cuts a few bars out of a tune for practice. What is cut out are whole lines
// of the page, so the bars keep their surroundings (and their words, when
// there are any), with the key, the time signature and the clef that hold
// there. Notes outside the bars are still shown; the caller dims them.

import { readPlaced, writeSheet } from './abc';
import { needOf, type Need } from './room';
import type { Score, ScoreNote } from './score';
import { hasPickup, onlyVoices, someBars, type Sheet } from './sheet';

export interface Excerpt {
  abc: string;
  /** Maps a note's place in the full text to its place in the excerpt, or null when it was left out. */
  charAt(startChar: number): number | null;
  /** The notes of the chosen bars, all voices that are shown. */
  notes: ScoreNote[];
  /** Where in the excerpt the notes of the other bars are that stand on the same lines. */
  outside: number[];
  /** How much room the whole tune asks for. */
  need: Need;
}

/** How many bars are shown together. */
const PER_LINE = 4;

const pages = new WeakMap<Score, ReturnType<typeof readPlaced>>();

function pageOf(score: Score): ReturnType<typeof readPlaced> {
  const page = pages.get(score) ?? readPlaced(score.abc);
  pages.set(score, page);
  return page;
}
/** The page that a tune is written on. */
export const sheetOf = (score: Score): Sheet => pageOf(score).sheet;
/** Where in the text of a tune a bar of one of its voices begins, or null where it has nothing there. */
export const beginOf = (score: Score, voice: number, bar: number): number | null =>
  pageOf(score).places[voice]?.[bar]?.[0] ?? null;

/** Some bars of a page, from the first to the last of them, by their places on it. */
export interface Stretch {
  from: number;
  to: number;
}

/** The whole lines of a tune that hold bars `fromBar` to `toBar`, which are given by their numbers. */
export function linesWith(score: Score, fromBar: number, toBar: number): Stretch {
  const sheet = sheetOf(score);
  // (The short bar at the beginning stands before the first line, and is not counted.)
  const short = hasPickup(sheet) ? 1 : 0;
  const lineOf = (number: number) => {
    const at = score.bars.findIndex((bar) => bar.number === number) - short;
    return Math.floor(Math.max(0, at) / PER_LINE);
  };
  const [first, last] = [lineOf(fromBar), lineOf(toBar)];
  return {
    from: first === 0 ? 0 : first * PER_LINE + short,
    to: Math.min(sheet.bars.length, (last + 1) * PER_LINE + short) - 1,
  };
}

/** Some bars of a tune as a text of their own, with some of its voices, and where its notes stand in that. */
export function cutOut(
  score: Score,
  { from, to }: Stretch,
  voices: readonly number[],
): Pick<Excerpt, 'abc' | 'charAt'> {
  const { sheet, places } = pageOf(score);
  const cut = writeSheet(onlyVoices(someBars(sheet, from, to), voices), {
    perLine: PER_LINE,
    bare: true,
    goesOn: to < sheet.bars.length - 1,
  });
  const moved = new Map<number, number>();
  voices.forEach((voice, v) =>
    cut.places[v]?.forEach((bar, b) =>
      bar.forEach((place, e) => {
        const before = places[voice]?.[from + b]?.[e];
        if (before !== undefined && !moved.has(before)) moved.set(before, place);
      }),
    ),
  );
  return { abc: cut.abc, charAt: (startChar) => moved.get(startChar) ?? null };
}

/** The lines of a tune that hold bars `fromBar` to `toBar`: of all its voices, or only of some, such as the tune itself. */
export function excerpt(
  score: Score,
  fromBar: number,
  toBar: number,
  { voices: some }: { voices?: readonly number[] } = {},
): Excerpt {
  const sheet = sheetOf(score);
  const voices = some ?? sheet.voices.map((_, v) => v);
  const cut = cutOut(score, linesWith(score, fromBar, toBar), voices);
  const isIn = ({ bar }: ScoreNote) => bar >= fromBar && bar <= toBar;
  return {
    ...cut,
    notes: score.notes.filter((note) => isIn(note) && voices.includes(note.voice)),
    outside: score.notes.flatMap((note) => (isIn(note) ? [] : (cut.charAt(note.startChar) ?? []))),
    need: needOf(onlyVoices(sheet, voices)),
  };
}

/** The whole tune without its title and composer lines, for a screen that already names it. */
export function wholeTune(score: Score): Excerpt {
  const lines = score.abc.split('\n');
  const kept: string[] = [];
  /** Where each kept line began, and how far forward it has moved. */
  const shifts: { from: number; to: number; by: number }[] = [];
  let [from, gone] = [0, 0];
  let isHeader = true;
  for (const line of lines) {
    const to = from + line.length + 1;
    if (isHeader && /^[TC]:/.test(line)) gone += line.length + 1;
    else {
      kept.push(line);
      shifts.push({ from, to, by: gone });
    }
    if (/^K:/.test(line)) isHeader = false;
    from = to;
  }
  return {
    abc: kept.join('\n'),
    notes: [...score.notes],
    outside: [],
    charAt(startChar) {
      const line = shifts.find((l) => startChar >= l.from && startChar < l.to);
      return line ? startChar - line.by : null;
    },
    need: needOf(sheetOf(score)),
  };
}
