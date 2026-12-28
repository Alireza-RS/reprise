// A question about the lines of a stretch of music. Some bars of it are
// played, and one of its lines comes in late, drops out on the way, or is not
// there at all: which one? The answer is certain, because it is the line that
// was switched, and a stretch is asked about only where nothing else could be
// meant: every other line plays all through it, and the one that is asked for
// has notes to play where it is heard, and where it is missed.

import type { Piece, Spot } from '../player/piece';
import type { Span } from './excerpt';
import { beginning } from './lines';

/** What happens to the line: it comes in, it drops out, or it is gone from the start. */
export type Kind = 'in' | 'out' | 'gone';

/** What is asked at each level, the easiest first: a line that comes in is noticed more easily than one that stops. */
export const KINDS: readonly Kind[] = ['in', 'out', 'gone'];

/** The skill that is practised with these questions, and how many levels it has. */
export const LINES_SKILL = 'ear.lines';
export const LINES_LEVELS = KINDS.length;

export interface LineQuestion {
  /** The line that is switched, by the name its part is kept under. */
  right: string;
  kind: Kind;
  /** What is played, in seconds of the piece. */
  span: Span;
  /** When the line comes in or drops out, in seconds of the piece. One that is gone is so from where the stretch begins. */
  change: number;
}

/** A stretch that is asked about is so long, in seconds, at the least and at the most. */
const SHORTEST = 5;
const LONGEST = 10;
/** The change falls into the middle of it, by this share of its length at the nearest to either end. */
const FROM_THE_EDGE = 0.28;
/** A line that is switched has so many notes to play where it is heard, or missed. */
const ENOUGH = 3;
const ENOUGH_FOR_ALL = 6;
/** Its first note comes this soon after the bar line at which it is switched, in bars. */
const SOON = 0.3;
/** It is switched this much before that note, in seconds: the note begins as loud as it is. */
export const BEFORE = 0.02;

type Lines = Pick<Piece, 'parts' | 'bars' | 'seconds'>;

/** The longest silence of a line within a stretch, from the end of one note to the beginning of the next, and to both edges. */
export function longestRest(spots: readonly Spot[], { from, to }: Span): number {
  let [rest, upTo] = [0, from];
  for (const { at, dur } of spots) {
    if (at + dur <= from) continue;
    if (at >= to) break;
    rest = Math.max(rest, at - upTo);
    upTo = Math.max(upTo, at + dur);
  }
  return Math.max(rest, to - upTo);
}

/** Every question that can be asked of a piece: all of them have one answer. */
export function questionsOf(piece: Lines, lines: readonly string[]): LineQuestion[] {
  const { bars, seconds } = piece;
  const spotsOf = new Map(
    lines.map((id) => [id, piece.parts.find((part) => part.id === id)?.spots ?? []]),
  );
  /** The lines between the bars, with both ends of the piece. */
  const edges = [...new Set([0, ...bars.map(({ at }) => at), seconds])].sort((a, b) => a - b);
  const bar = bars.length > 1 ? (bars.at(-1)!.at - bars[0]!.at) / (bars.length - 1) : seconds;
  /** Nobody who is to be heard all through rests for longer than this. */
  const rest = 0.75 * bar;
  const plays = (id: string, span: Span) => longestRest(spotsOf.get(id)!, span) <= rest;
  const notes = (id: string, span: Span) => beginning(spotsOf.get(id)!, span).length;
  const out: LineQuestion[] = [];
  const isLongEnough = ({ from, to }: Span) => to - from >= SHORTEST && to - from <= LONGEST;

  for (const [i, from] of edges.entries())
    for (const to of edges.slice(i + 1)) {
      const span = { from, to };
      if (to - from > LONGEST) break;
      if (!isLongEnough(span)) continue;
      // Gone from the start: everybody else plays all through, and so would the one that is missing.
      if (lines.every((id) => plays(id, span)))
        for (const right of lines)
          if (notes(right, span) >= ENOUGH_FOR_ALL)
            out.push({ right, kind: 'gone', span, change: from });
      // Comes in or drops out at a bar line in the middle.
      for (const line of edges) {
        if (line <= from || line >= to) continue;
        const share = (line - from) / (to - from);
        if (share < FROM_THE_EDGE || share > 1 - FROM_THE_EDGE) continue;
        for (const right of lines) {
          if (!lines.every((id) => id === right || plays(id, span))) continue;
          const first = spotsOf.get(right)!.find(({ at }) => at >= line - BEFORE - 0.03);
          if (!first || first.at > line + SOON * bar) continue;
          const change = first.at - BEFORE;
          const [before, after] = [
            { from, to: change },
            { from: change, to },
          ];
          const [near, far] = [
            { from: Math.max(from, change - 1.2 * bar), to: change },
            { from: change, to: Math.min(to, change + 1.2 * bar) },
          ];
          if (notes(right, far) < ENOUGH) continue;
          if (plays(right, after)) out.push({ right, kind: 'in', span, change });
          if (plays(right, before) && plays(right, after) && notes(right, near) >= ENOUGH)
            out.push({ right, kind: 'out', span, change });
        }
      }
    }
  return out;
}

/** The game of one piece: its lines are the answers, and each level asks one kind of question. */
export interface LinesGame {
  answers: readonly string[];
  levels: number;
  /** The level that listening to music asks for: lines come in and drop out all the time. Naming one that is not there is more. */
  needed: number;
  make: (level: number, right: string, roll: () => number) => LineQuestion;
  /** How many different questions there are of each kind. */
  count: Readonly<Record<Kind, number>>;
}

/** Null where a piece has no stretch that can be asked about for each of its lines at each level. */
export function linesGame(piece: Lines, lines: readonly string[]): LinesGame | null {
  const all = questionsOf(piece, lines);
  const of = (kind: Kind, right: string) =>
    all.filter((one) => one.kind === kind && one.right === right);
  if (lines.length < 2 || !KINDS.every((kind) => lines.every((id) => of(kind, id).length > 0)))
    return null;
  return {
    answers: lines,
    levels: KINDS.length,
    needed: 2,
    make(level, right, roll) {
      const kind = KINDS[Math.min(KINDS.length, Math.max(1, level)) - 1]!;
      const those = of(kind, right);
      return those[Math.floor(roll() * those.length)]!;
    },
    count: {
      in: all.filter(({ kind }) => kind === 'in').length,
      out: all.filter(({ kind }) => kind === 'out').length,
      gone: all.filter(({ kind }) => kind === 'gone').length,
    },
  };
}
