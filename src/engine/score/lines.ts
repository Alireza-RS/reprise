// Where the lines of a page begin. The bars of a piece take as much room as
// their notes need, and a screen is as wide as it is. So the lines are broken
// anew for the width at hand, and every line says again which clef and which
// key it is in.

import { isPartOfMore, readPlaced, writeSheet } from './abc';
import { eventTicks, type Sheet } from './sheet';

/**
 * The bars that begin a line on a page that is being written, when each bar needs
 * so much width and a line has so much room. Every line holds what fits, up to
 * four bars. So the lines above stay as they are while the last one grows.
 * (Where nobody writes, room.ts sets the lines.)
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

export interface Relined {
  abc: string;
  /** Where the note that stands at a place of the first text stands in this one. */
  charAt(char: number): number | null;
}

/** Some words that stand over the notes, and the place in the text of the note they stand over. */
export interface Said {
  char: number;
  text: string;
}

/** The words over the notes of a page, in the order in which they are come to. */
function saidOn({ bars }: Sheet, places: readonly (readonly (readonly number[])[])[]): Said[] {
  return bars.flatMap((bar, b) =>
    bar.voices
      .flatMap((events, v) => {
        let at = 0;
        return events.map((event, e) => {
          const from = at;
          at += eventTicks(event);
          return { from, char: places[v]?.[b]?.[e], text: event.says };
        });
      })
      .filter((one): one is { from: number; char: number; text: string } =>
        Boolean(one.text && one.char !== undefined),
      )
      .sort((x, y) => x.from - y.from)
      .map(({ char, text }) => ({ char, text })),
  );
}

/** A text that can be set anew with other line breaks, and the page it says. Throws where it holds no notes. */
export function relining(abc: string): {
  sheet: Sheet;
  said: readonly Said[];
  /** (`as` is the same page with other texts above its notes.) */
  set: (starts: readonly number[], as?: Sheet) => Relined;
} {
  const { sheet, places } = readPlaced(abc);
  const bare = !/^T:/m.test(abc);
  const open = /\[\|\]\s*$/m.test(abc);
  const goesOn = isPartOfMore(abc);
  const all = places.flatMap((voice, v) =>
    voice.flatMap((bar, b) => bar.map((char, e) => ({ char, v, b, e }))),
  );
  all.sort((x, y) => x.char - y.char);
  const set = (starts: readonly number[], as = sheet) => {
    const text = writeSheet(as, { starts, bare, open, goesOn });
    return {
      abc: text.abc,
      charAt(char: number) {
        // A note's chord letter stands before it and belongs to it, so it is the last one that begins by then.
        const note = all.findLast((one) => one.char <= char);
        return note ? (text.places[note.v]?.[note.b]?.[note.e] ?? null) : null;
      },
    };
  };
  return { sheet, said: saidOn(sheet, places), set };
}
