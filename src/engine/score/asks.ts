// What the signs at a note ask of whoever plays it. Its place says how high it
// is, and its shape how long. How it begins, how it ends and how it goes on to
// the next one stands around it: a dot, a curved line, a trill, strokes through
// its stem, a wavy line before a chord, or an eye above it, on which everybody
// waits.

import type { SpelledNote } from '../music/notes';
import { ornamentOf, type AlterOf, type Ornament } from './ornaments';
import { TICKS_PER_WHOLE } from './ticks';

export interface Asks {
  /** A curved line leads on to the next note. */
  over?: boolean;
  /** A dot or a small wedge: it is short. */
  isDotted?: boolean;
  /** A dot and a stroke: it is short, but not by much. */
  isCarried?: boolean;
  /** A trill, or another figure around it. */
  ornament?: Ornament;
  /** It is struck again and again, once in so many ticks of the page, or seconds where it is played. */
  every?: number;
  /** The notes of its chord come one after the other, from the lowest up. */
  isRolled?: boolean;
  /** Everybody waits on it. */
  isHeld?: boolean;
  /** There is a breath after it. */
  isBreathed?: boolean;
}

/** Its strokes through the stem, by the name that they have in ABC writing. */
const STROKES = /^\/+$/;

/** How often a note is struck that has strokes through its stem: each of them halves an eighth note as another flag would. */
function everyOf(strokes: number, { written, ticks }: Shown): number {
  const flags = Math.max(0, -2 - Math.floor(Math.log2(written / TICKS_PER_WHOLE)));
  return (TICKS_PER_WHOLE / 2 ** (2 + flags + strokes)) * (ticks / written);
}

/** A note as the page shows it: the uppermost of a chord, how long its shape is, and how long that is among others in a triplet. */
interface Shown {
  note?: SpelledNote | undefined;
  alterOf: AlterOf;
  written: number;
  ticks: number;
}

/** What the signs at a note ask, by the names that the drawing library has for them. */
export function asksOf(signs: readonly string[], shown: Shown): Asks {
  if (signs.length === 0) return {};
  const has = (...names: string[]) => names.some((name) => signs.includes(name));
  const ornament = shown.note && ornamentOf(signs, shown.note, shown.alterOf);
  const strokes = signs.find((sign) => STROKES.test(sign))?.length;
  const isDotted = has('staccato', 'wedge');
  return {
    ...(isDotted ? { isDotted } : {}),
    ...(isDotted && has('tenuto') ? { isCarried: true } : {}),
    ...(ornament ? { ornament } : {}),
    ...(strokes && shown.written > 0 ? { every: everyOf(strokes, shown) } : {}),
    ...(has('arpeggio') ? { isRolled: true } : {}),
    ...(has('fermata', 'invertedfermata') ? { isHeld: true } : {}),
    ...(has('breath') ? { isBreathed: true } : {}),
  };
}

/** The same signs, as a page has them: "!trill!" and ".". */
export const namesOfSigns = (signs = ''): string[] =>
  (signs.match(/![^!]+!|[^!]/g) ?? []).map((one) => (one === '.' ? 'staccato' : one.slice(1, -1)));
