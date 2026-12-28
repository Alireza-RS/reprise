// Repeat signs, and the order in which bars are played. A page is read from left
// to right, but for these signs: two dots before a bar line send whoever plays
// back to the two dots behind an earlier one, and a bracket with a number stands
// over the bars that are played only that time through.

import type { Sheet } from './sheet';

/** A bar as far as repeats go. */
export interface Turning {
  startRepeat: boolean;
  endRepeat: boolean;
  /** Which passes play it when it sits under a numbered ending, else null. */
  endings: readonly number[] | null;
}

/** The passes that a bracket names: "1,3-5". */
export function parseEndings(text: string): number[] {
  const out = new Set<number>();
  for (const part of text.split(/[,\s]+/)) {
    const range = /^(\d+)-(\d+)$/.exec(part);
    if (range) {
      for (let n = Number(range[1]); n <= Number(range[2]); n++) out.add(n);
    } else if (/^\d+$/.test(part)) {
      out.add(Number(part));
    }
  }
  return [...out].sort((a, b) => a - b);
}

/**
 * Works out the order in which bars are played. A repeat sign sends the
 * player back to the start of its section; a bar under a numbered ending is
 * played only on the passes that ending names.
 */
export function unrollRepeats(bars: readonly Turning[]): number[] {
  const order: number[] = [];
  let sectionStart = 0;
  let pass = 1;
  let previousHadEndings = false;
  let i = 0;
  // Endings for a later pass sit directly after the repeat sign.
  const laterPassExists = (from: number, current: number): boolean => {
    for (let j = from; j < bars.length; j++) {
      const endings = bars[j]!.endings;
      if (!endings || bars[j]!.startRepeat) return false;
      if (endings.some((n) => n > current)) return true;
    }
    return false;
  };
  // A guard against malformed repeat structures: no tune needs more steps.
  let guard = bars.length * 8 + 16;
  while (i < bars.length && guard-- > 0) {
    const bar = bars[i]!;
    if (bar.startRepeat && i !== sectionStart) {
      sectionStart = i;
      pass = 1;
    } else if (!bar.endings && previousHadEndings && pass > 1) {
      // Walking out of the last ending closes the repeated section.
      sectionStart = i;
      pass = 1;
    }
    if (bar.endings && !bar.endings.includes(pass)) {
      i += 1;
      continue;
    }
    order.push(i);
    previousHadEndings = !!bar.endings;
    if (bar.endRepeat) {
      if (pass === 1 || laterPassExists(i + 1, pass)) {
        pass += 1;
        i = sectionStart;
        previousHadEndings = false;
        continue;
      }
      pass = 1;
      sectionStart = i + 1;
      previousHadEndings = false;
    }
    i += 1;
  }
  return order;
}

/** The order in which the bars of a page are played. A bracket reaches to the next bar line that is not a plain one. */
export function orderOf(sheet: Sheet): number[] {
  let under: number[] | null = null;
  const bars = sheet.bars.map(({ opens, closes, ending, double }, b): Turning => {
    if (opens) under = null;
    if (ending) under = parseEndings(ending);
    const endings = under?.length ? under : null;
    if (closes || double || sheet.bars[b + 1]?.opens) under = null;
    return { startRepeat: !!opens, endRepeat: !!closes, endings };
  });
  return unrollRepeats(bars);
}
