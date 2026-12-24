// Where the lines of a page begin. The bars of a piece take as much room as
// their notes need, and a screen is as wide as it is. So the lines are broken
// anew for the width at hand, and every line says again which clef and which
// key it is in.

import { readPlaced, writeSheet } from './abc';

/**
 * The bars that begin a line, when each bar needs so much width and a line has
 * so much room. Four bars to a line where that goes. Otherwise the lines are
 * filled as evenly as can be, and a bar that is too wide has a line to itself.
 */
export function lineStarts(widths: readonly number[], room: number, most = 4): number[] {
  const width = (from: number, to: number) =>
    widths.slice(from, to).reduce((all, one) => all + one, 0);
  const even = widths.flatMap((_, bar) => (bar % most === 0 ? [bar] : []));
  if (even.every((from) => width(from, from + most) <= room)) return even;
  /** The best way to set the bars from each one on: what it wastes, and where its first line ends. */
  const best: { waste: number; to: number }[] = [];
  best[widths.length] = { waste: 0, to: widths.length };
  for (let from = widths.length - 1; from >= 0; from -= 1) {
    let choice = { waste: Infinity, to: from + 1 };
    for (let to = from + 1; to <= Math.min(widths.length, from + most); to += 1) {
      const filled = width(from, to) / room;
      if (filled > 1 && to > from + 1) break;
      // The last line may be short, but one bar left over by itself is not pretty.
      const share = to < widths.length ? 1 : to - from > 1 ? 0.3 : 0.6;
      const waste = share * (1 - Math.min(1, filled)) ** 2 + best[to]!.waste;
      if (waste < choice.waste) choice = { waste, to };
    }
    best[from] = choice;
  }
  const starts: number[] = [];
  for (let from = 0; from < widths.length; from = best[from]!.to) starts.push(from);
  return starts;
}

/**
 * The same for a page that is being written: every line holds what fits, up
 * to four bars. So the lines above stay as they are while the last one grows.
 */
export function lineStartsAsWritten(widths: readonly number[], room: number, most = 4): number[] {
  const starts: number[] = [];
  let used = 0;
  widths.forEach((width, bar) => {
    if (starts.length && used + width <= room && bar - starts.at(-1)! < most) used += width;
    else {
      starts.push(bar);
      used = width;
    }
  });
  return starts;
}

/**
 * Whether the drawing library may break the lines of a text itself. It does
 * that well for a single voice. Where there are several, or where the key, the
 * time or the clef changes on the way, it mixes up what holds on which line.
 */
export function wrapsWell(abc: string): boolean {
  return !/^V:|\[[VKM]:|^\s*M:[^]*^\s*M:|^\s*K:[^]*^\s*K:/m.test(abc);
}

export interface Relined {
  abc: string;
  /** Where the note that stands at a place of the first text stands in this one. */
  charAt(char: number): number | null;
}

/** A text that can be set anew with other line breaks. Throws where it holds no notes. */
export function relining(abc: string): (starts: readonly number[]) => Relined {
  const { sheet, places } = readPlaced(abc);
  const bare = !/^T:/m.test(abc);
  const open = /\[\|\]\s*$/m.test(abc);
  const all = places.flatMap((voice, v) =>
    voice.flatMap((bar, b) => bar.map((char, e) => ({ char, v, b, e }))),
  );
  all.sort((x, y) => x.char - y.char);
  return (starts) => {
    const text = writeSheet(sheet, { starts, bare, open });
    return {
      abc: text.abc,
      charAt(char) {
        // A note's chord letter stands before it and belongs to it, so it is the last one that begins by then.
        const note = all.findLast((one) => one.char <= char);
        return note ? (text.places[note.v]?.[note.b]?.[note.e] ?? null) : null;
      },
    };
  };
}
