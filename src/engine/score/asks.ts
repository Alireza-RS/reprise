// What the signs at a note ask of whoever plays it. Its place says how high it
// is, and its shape how long. How it begins, how it ends and how it goes on to
// the next one stands around it: a dot, a curved line, a trill, strokes through
// its stem, or a wavy line before a chord. (An eye above it is for everybody: see pace.ts.)

import type { SpelledNote } from '../music/notes';
import { ornamentOf, type AlterOf, type Ornament } from './ornaments';
import { TICKS_PER_WHOLE } from './ticks';

/**
 * The sign of a chord whose notes were struck just before it, as little notes or else one after the other,
 * and are held into it: it does not strike them again. ABC has none for this, and its curves lead only from
 * one note to the next. This one every reader knows, and nothing is drawn for it.
 */
export const HOLDS_ON = '!xstem!';
/** It goes back no further than this for them: two whole notes. */
export const HOLDS_FOR = 2 * TICKS_PER_WHOLE;

/**
 * The signs of notes that are struck together. Each stands once, but every note has a finger of its own:
 * a "!3!" as ABC writes it, or "f3" as the packed pieces do.
 */
export const eachOnce = (signs: readonly string[]): string[] =>
  signs.filter((sign, i) => /^(f\d|!\d!)$/.test(sign) || signs.indexOf(sign) === i);

export interface Asks {
  /** A curved line leads on to the next note. */
  over?: boolean;
  /** A dot or a small wedge: it is short. */
  isDotted?: boolean;
  /** A dot and a line: it is short, but not by much. */
  isCarried?: boolean;
  /** A line alone: it is held for all of its time. */
  isBroad?: boolean;
  /** A trill, or another figure around it. */
  ornament?: Ornament;
  /** It is struck again and again, once in so many ticks of the page, or seconds where it is played. */
  every?: number;
  /** The notes of its chord come one after the other, from the lowest up. */
  isRolled?: boolean;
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
    ...(has('tenuto') ? (isDotted ? { isCarried: true } : { isBroad: true }) : {}),
    ...(ornament ? { ornament } : {}),
    ...(strokes && shown.written > 0 ? { every: everyOf(strokes, shown) } : {}),
    ...(has('arpeggio') ? { isRolled: true } : {}),
    ...(has('breath') ? { isBreathed: true } : {}),
  };
}

/** The same signs, as a page has them: "!trill!" and ".". */
export const namesOfSigns = (signs = ''): string[] =>
  (signs.match(/![^!]+!|[^!]/g) ?? []).map((one) => (one === '.' ? 'staccato' : one.slice(1, -1)));
