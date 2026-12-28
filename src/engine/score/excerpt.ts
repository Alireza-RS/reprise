// Cuts a few bars out of a tune for practice. What is cut out are whole lines
// of the page, so the bars keep their surroundings (and their words, when
// there are any), with the key, the time signature and the clef that hold
// there. Notes outside the bars are still shown; the caller dims them.

import { readPlaced, writeSheet } from './abc';
import { needOf, type Need } from './room';
import type { Score, ScoreNote } from './score';
import { onlyVoices, someBars } from './sheet';

export interface Excerpt {
  abc: string;
  /** Maps a note's place in the full text to its place in the excerpt, or null when it was left out. */
  charAt(startChar: number): number | null;
  /** The notes of the chosen bars, all voices that are shown. */
  notes: ScoreNote[];
  /** How much room the whole tune asks for. */
  need: Need;
}

/** How many bars stand on a line. */
const PER_LINE = 4;

const pages = new WeakMap<Score, ReturnType<typeof readPlaced>>();

function pageOf(score: Score): ReturnType<typeof readPlaced> {
  const page = pages.get(score) ?? readPlaced(score.abc);
  pages.set(score, page);
  return page;
}

/** The lines of a tune that hold bars `fromBar` to `toBar`: of all its voices, or only of the tune itself. */
export function excerpt(
  score: Score,
  fromBar: number,
  toBar: number,
  { alone = false }: { alone?: boolean } = {},
): Excerpt {
  const { sheet, places } = pageOf(score);
  const voices = alone ? [0] : sheet.voices.map((_, v) => v);
  const indexOf = (number: number) => score.bars.findIndex((bar) => bar.number === number);
  const from = Math.floor(Math.max(0, indexOf(fromBar)) / PER_LINE) * PER_LINE;
  const to = Math.min(
    sheet.bars.length - 1,
    Math.floor(indexOf(toBar) / PER_LINE) * PER_LINE + PER_LINE - 1,
  );
  const cut = writeSheet(onlyVoices(someBars(sheet, from, to), voices), {
    perLine: PER_LINE,
    bare: true,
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
  return {
    abc: cut.abc,
    notes: score.notes.filter(
      (n) => n.bar >= fromBar && n.bar <= toBar && voices.includes(n.voice),
    ),
    charAt: (startChar) => moved.get(startChar) ?? null,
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
    charAt(startChar) {
      const line = shifts.find((l) => startChar >= l.from && startChar < l.to);
      return line ? startChar - line.by : null;
    },
    need: needOf(pageOf(score).sheet),
  };
}
