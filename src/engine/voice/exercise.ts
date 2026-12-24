// The small exercises: which notes they ask for, and how a try is read.

import { rules } from '../rules';
import { longestBreath, missBy } from './held';
import { lengthOf, middle, smoothed, type VoicePoint } from './line';
import { heldPitches, type VoiceRange } from './range';

/** A note to sing that lies well inside the voice. `roll` is a number from 0 to 1, `not` the one that was asked last. */
export function easyNote(range: VoiceRange, roll: number, not: number | null = null): number {
  const room = range.high - range.low;
  // The outer notes are left alone: a little more at the top, where singing is work.
  const low = range.low + Math.round(room * 0.15);
  const high = Math.max(low, range.high - Math.round(room * 0.25));
  const all = Array.from({ length: high - low + 1 }, (_, i) => low + i).filter((m) => m !== not);
  return all[Math.min(all.length - 1, Math.floor(roll * all.length))] ?? low;
}

/** The note for holding: where a voice lies when nobody asks it for anything, a little below its middle. */
export const restingNote = (range: VoiceRange): number =>
  Math.round(range.low + (range.high - range.low) * 0.4);

/** Where a figure so many semitones high begins, so that all of it lies well inside the voice. */
export function startFor(range: VoiceRange, height: number, roll: number): number {
  const room = Math.max(0, range.high - range.low - height);
  return Math.round(range.low + room * (0.25 + 0.4 * roll));
}

/** The two notes of a slide, four or five semitones apart. */
export function slideFor(range: VoiceRange, roll: () => number): [low: number, high: number] {
  const height = 4 + Math.round(roll());
  const low = startFor(range, height, roll());
  return [low, low + height];
}

/** Figures of three notes, in semitones from the lowest: steps to begin with, then wider. */
const FIGURES = [
  [0, 2, 4],
  [4, 2, 0],
  [0, 4, 7],
  [7, 4, 0],
  [0, 2, 0],
] as const;

/** Three notes to join, another figure every time. */
export function figureFor(range: VoiceRange, tries: number, roll: number): number[] {
  const figure = FIGURES[tries % FIGURES.length]!;
  const low = startFor(range, Math.max(...figure), roll);
  return figure.map((step) => low + step);
}

/** Jumps for a song that has none, in semitones: a fifth, a fourth, a third, an octave. */
const COMMON = [7, 5, 4, 12] as const;
/** So many different ones are asked for in turn. */
const IN_TURN = 4;

/** The jump to sing next: those of the song come first, the most frequent at the front, then the commonest there are. */
export function jumpFor(
  range: VoiceRange,
  ofSong: readonly number[],
  tries: number,
  roll: number,
): { from: number; width: number } {
  const all = [...ofSong.slice(0, IN_TURN), ...COMMON.filter((w) => !ofSong.includes(w))]
    .filter((w) => Math.abs(w) <= range.high - range.low)
    .slice(0, IN_TURN);
  const width = all.length > 0 ? all[tries % all.length]! : 4;
  const low = startFor(range, Math.abs(width), roll);
  return { from: width > 0 ? low : low - width, width };
}

// ---- one breath -------------------------------------------------------------------------------

/** Lengths of a held note to work towards, in seconds. */
export const BREATHS = [4, 6, 8, 10, 12, 15, 18] as const;

/** How long to hold next: one step beyond the best so far, or a step back after two misses in a row. */
export function nextBreath(best: number, missesInARow = 0): number {
  const at = BREATHS.findIndex((s) => s > best + 0.01);
  const next = at < 0 ? BREATHS.length - 1 : at;
  return BREATHS[Math.max(0, missesInARow >= 2 ? next - 1 : next)]!;
}

// ---- a slide ----------------------------------------------------------------------------------

export interface SlideReading {
  /** How far from the lower note it began, in cents. */
  start: number;
  /** How far from the upper note it stayed in the end, in cents. Null when it stayed nowhere. */
  landed: number | null;
  /** How far it went beyond the upper note on the way, in cents. */
  beyond: number;
  /** How long the way up took, in ms. */
  ms: number;
}

/** How long somebody who went past a note takes to come back to it, in ms. */
const COMING_BACK = 400;

/** A slide from one note up to another, in one breath. Null when nothing long enough was sung. */
export function readSlide(
  points: readonly VoicePoint[],
  low: number,
  high: number,
): SlideReading | null {
  const breath = longestBreath(points);
  if (lengthOf(breath) < 600) return null;
  const even = smoothed(breath, 80);
  const from = even[0]!.ms;
  const start = middle(even.filter((p) => p.ms <= from + 150).map((p) => p.midi));
  const stay = heldPitches(breath, 600).at(-1);
  const isUp = !!stay && stay.midi - start > 1;
  const until = isUp ? stay.at : breath.at(-1)!.ms;
  // To go past the note and come back takes a moment, and belongs to the way up although the note is held by then.
  const top = Math.max(...even.filter((p) => p.ms <= until + COMING_BACK).map((p) => p.midi));
  const left = even.find((p) => p.midi > start + 0.6)?.ms ?? from;
  return {
    start: missBy(start, low),
    landed: isUp ? missBy(stay.midi, high) : null,
    beyond: Math.max(0, (top - high) * 100),
    ms: Math.max(0, until - left),
  };
}

export const isGoodSlide = (slide: SlideReading | null): boolean =>
  !!slide &&
  Math.abs(slide.start) <= 100 &&
  slide.landed !== null &&
  Math.abs(slide.landed) <= rules().onNoteWithin;

// ---- joined notes -----------------------------------------------------------------------------

export interface JoinedReading {
  /** Each note's distance from the one asked for, in cents. Null where it was not found. */
  offs: (number | null)[];
  /** Silences between the first note and the last, in ms, the short ones of a passing leap left out. */
  breaks: number[];
}

/** A silence between two notes shorter than this, in ms, is not heard as a gap. */
const HEARD_AS_GAP = 80;

/** Several notes sung one after the other on one breath, at any speed. */
export function readJoined(points: readonly VoicePoint[], midis: readonly number[]): JoinedReading {
  const held = heldPitches(points, 220);
  // Each note goes to one of the pitches held, in order, so that all together lie nearest.
  const away = (i: number, k: number) =>
    Math.min(4, Math.abs(missBy(held[k]!.midi, midis[i]!)) / 100);
  /** Of the same pitch held twice, before a pause and after it, the one is meant that stands with the others. */
  const apart = (before: number, k: number) =>
    before < 0 ? 0 : (held[k]!.at - held[before]!.at - held[before]!.ms) / 100_000;
  let best: { cost: number; at: (number | null)[] } = { cost: Infinity, at: midis.map(() => null) };
  const try_ = (i: number, from: number, cost: number, at: (number | null)[]) => {
    if (cost >= best.cost) return;
    if (i === midis.length) {
      best = { cost, at };
      return;
    }
    for (let k = from; k < held.length; k += 1)
      try_(i + 1, k + 1, cost + away(i, k) + apart(from - 1, k), [...at, k]);
    try_(i + 1, from, cost + 4, [...at, null]);
  };
  // Of a voice that goes on and on only the last stretch is looked at.
  if (held.length > 12) held.splice(0, held.length - 12);
  try_(0, 0, 0, []);
  const found = best.at.flatMap((k) => (k === null ? [] : [held[k]!]));
  const [first, last] = [found[0], found.at(-1)];
  const inside = first && last ? points.filter((p) => p.ms >= first.at && p.ms <= last.at) : [];
  return {
    offs: best.at.map((k, i) => (k === null ? null : missBy(held[k]!.midi, midis[i]!))),
    breaks: inside
      .slice(1)
      .map((p, i) => p.ms - inside[i]!.ms)
      .filter((gap) => gap > HEARD_AS_GAP),
  };
}

export const isGoodJoin = ({ offs, breaks }: JoinedReading): boolean =>
  breaks.length === 0 && offs.every((off) => off !== null && Math.abs(off) <= rules().onNoteWithin);

// ---- a jump -----------------------------------------------------------------------------------

export interface JumpReading {
  /** How far from the given note the first one was, in cents. Null when only the second was sung. */
  first: number | null;
  /** How wide the jump was, in semitones with decimals. */
  width: number;
}

/** A note, and then the one `asked` semitones above or below it. Null when nothing was held. */
export function readJump(
  points: readonly VoicePoint[],
  from: number,
  asked: number,
): JumpReading | null {
  const held = heldPitches(points, 300);
  const last = held.at(-1);
  if (!last) return null;
  const before = held
    .slice(0, -1)
    .filter((h) => Math.abs(missBy(h.midi, from)) <= 100)
    .at(-1);
  // Measured from where the first note was sung, for that is where the singer jumped from.
  if (before) return { first: missBy(before.midi, from), width: last.midi - before.midi };
  return { first: null, width: asked + missBy(last.midi, from + asked) / 100 };
}

/** The jumps of a tune, the most frequent first: widths in semitones, up positive and down negative. */
export function jumpsIn(midis: readonly number[], least = 3, most = 12): number[] {
  const count = new Map<number, number>();
  for (let i = 1; i < midis.length; i += 1) {
    const width = Math.round(midis[i]! - midis[i - 1]!);
    if (Math.abs(width) >= least && Math.abs(width) <= most)
      count.set(width, (count.get(width) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1] || Math.abs(a[0]) - Math.abs(b[0])).map(([w]) => w);
}
