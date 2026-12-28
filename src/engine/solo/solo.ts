// A solo that is being learned: what is kept of it, and what is known of it
// once its line has been read.
//
// The line itself is not kept with the record where the recording is there: it
// can be read from it again at any time. Only what a person has said or done
// has to last: the phrases as they were cut and joined, the home note where it
// was put right, and how far all of it was moved.

import type { Cut } from '../tracks/cut';
import type { VoicePoint } from '../voice/line';
import type { VoiceRange } from '../voice/range';
import type { Sung } from './answer';
import { apart, type Flip } from './flips';
import { homeOf, rungsOf, type Rung } from './heights';
import { heldIn, longIn, type Held } from './notes';
import { cutPlace, within, type Span } from './phrases';

/** What the learner has put in a dastgah or an avaz: a stretch of a recording of theirs. */
export interface Placed {
  /** The recording, and from where to where, in seconds of it. Its phrases are counted in those too. */
  of: string;
  span: Span;
  /** The dastgah or the avaz, by the recording for study that opens it. */
  in: string;
  by: string;
}

export interface Solo {
  title: string;
  /** Where the app has fetched it from, if it has. */
  from?: string;
  /** It came in as music of the learner's own and not as avaz: its pages are in English, on the page “Phrase by phrase”. */
  inEnglish?: boolean;
  added: number;
  seconds: number;
  /** The recording, by what it is kept under in the record, how large it is, and where it can be taken apart. */
  file?: string;
  bytes?: number;
  cut?: Cut;
  /** The line by itself, for what was heard through the microphone. */
  line?: string;
  phrases: Span[];
  /** The home note, where the learner has put it right. */
  home?: number;
  /** How far all of it is moved, in cents. */
  moved?: number;
  /** The phrase that was worked on last, counted from 0, and when that was. (Of what was begun in an earlier version only the first is known.) */
  at?: number;
  sung?: number;
  /** It is no recording by itself: its sound and its line are those of another one. */
  placed?: Placed;
}

/** So long is what one hears of it, in seconds. */
export const lengthOf = ({ seconds, placed }: Solo): number =>
  placed ? placed.span[1] - placed.span[0] : seconds;

/** What is known of a solo from its line. */
export interface Known {
  line: readonly VoicePoint[];
  melody: readonly VoicePoint[];
  flips: readonly Flip[];
  /** The held notes of each phrase. */
  notes: readonly (readonly Held[])[];
  rungs: readonly Rung[];
  /** As it was put right, or as far as it can be guessed. Null where no note was held anywhere. */
  home: number | null;
}

export function knownOf(line: readonly VoicePoint[], { phrases, home }: Solo): Known {
  const { flips, melody } = apart(line);
  const notes = phrases.map((span) => heldIn(within(melody, span)));
  const rungs = rungsOf(notes.flat());
  return { line, melody, flips, notes, rungs, home: home ?? homeOf(rungs, notes) };
}

/** A held note that lasts so long, in ms, is long enough to hear where it is. */
const LONG_ENOUGH = 1200;
/** So far from the middle of its rung, in cents, a note is worth half as much, and with leaps of tahrir in it no more than this share. */
const ASTRAY = 40;
const LEAPING = 0.3;

/** The note by which a rung is heard best: a long one, close to its middle, without tahrir. Null where nothing was held on it. */
export function heldOn({ from, to, midi }: Rung, { notes, flips }: Known): Held | null {
  let best: Held | null = null;
  let most = 0;
  for (const note of notes.flat()) {
    if (note.midi < from || note.midi >= to) continue;
    const leaps = flips.some(({ ms }) => ms >= note.from && ms <= note.to);
    const long = Math.min(LONG_ENOUGH, note.to - note.from) * (leaps ? LEAPING : 1);
    const worth = long / (1 + (100 * Math.abs(note.midi - midi)) / ASTRAY);
    if (worth > most) [best, most] = [note, worth];
  }
  return best;
}

/** What is known of one phrase, its times counted from where it begins. */
export interface Phrase extends Sung {
  line: readonly VoicePoint[];
  seconds: number;
}

export function phraseOf(known: Known, span: Span, k: number): Phrase {
  const from = span[0] * 1000;
  const shifted = <T extends { ms: number }>(all: readonly T[]): T[] =>
    all.map((one) => ({ ...one, ms: one.ms - from }));
  return {
    line: shifted(within(known.line, span)),
    melody: shifted(within(known.melody, span)),
    flips: shifted(known.flips.filter(({ ms }) => ms >= from && ms <= span[1] * 1000)),
    notes: longIn(known.notes[k] ?? []).map((note) => ({
      ...note,
      from: note.from - from,
      to: note.to - from,
    })),
    seconds: span[1] - span[0],
  };
}

/**
 * What a phrase is called in the record: by the recording it is from, and by where it begins, so that
 * the others keep their names when one is cut. In a stretch of a recording it is the same phrase as in all of it.
 */
export const nameOfPhrase = (id: string, { placed }: Pick<Solo, 'placed'>, [from]: Span): string =>
  `${placed?.of ?? id}@${from.toFixed(1)}`;

/** The phrases after one of them has been cut in two. The same ones where it is too short for that. */
export function cutInTwo(phrases: readonly Span[], k: number, line: readonly VoicePoint[]): Span[] {
  const [from, to] = phrases[k]!;
  const at = cutPlace(line, [from, to]);
  if (at === null) return [...phrases];
  return [...phrases.slice(0, k), [from, at], [at, to], ...phrases.slice(k + 1)];
}

/** The phrases after one of them has been joined with the next. */
export function joined(phrases: readonly Span[], k: number): Span[] {
  const [one, next] = [phrases[k]!, phrases[k + 1]];
  return next ? [...phrases.slice(0, k), [one[0], next[1]], ...phrases.slice(k + 2)] : [...phrases];
}

/** Nothing is moved further than this, in half steps: a man answers a woman an octave lower anyway. */
const FURTHEST = 6;

/**
 * How far to move a solo so that it lies in the middle of a voice, in cents.
 * The home note comes to lie on a key of a piano, so that a keyboard can hold
 * it. Whole octaves are left out: the learner sings in their own.
 */
export function movedInto(range: VoiceRange, { notes, home }: Known): number {
  const heights = notes.flat().map(({ midi }) => midi);
  if (home === null || heights.length === 0) return 0;
  const middle = (Math.min(...heights) + Math.max(...heights)) / 2;
  const off = (range.low + range.high) / 2 - middle;
  const near = off - 12 * Math.round(off / 12);
  const key = Math.round(home + near);
  const by = key - home;
  // (Half a step more or less at the very edge comes to the same.)
  return Math.round(100 * (by > FURTHEST ? by - 12 : by < -FURTHEST ? by + 12 : by));
}
