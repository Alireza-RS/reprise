// A flow: where the syllables of a verse fall in its bars.
//
// Rap has a melody of its own, and it is made of time. What makes one verse
// sound like nobody else's is which of the sixteen slots of a bar its
// syllables fall on, and which it leaves empty. Written down like that it can
// be looked at, changed and tapped again.

import { fasterBeat, type Beat } from './beat';
import { clean, cutOf, snap, type Cut, type Hand } from './snap';

export const RHYMES = ['A', 'B', 'C', 'D'] as const;
export type Rhyme = (typeof RHYMES)[number];

export interface Syllable {
  /** Which slot it falls on, counted from the beginning of the first bar. */
  slot: number;
  /** How far behind its slot it was tapped, in milliseconds. Nothing where it was put there by hand. */
  off?: number;
  stress?: true;
  rhyme?: Rhyme;
}

export interface Bars {
  bpm: number;
  /** Into how many slots a beat is cut. */
  cut: Cut;
  bars: number;
  /** In order, and never two on one slot. */
  syllables: Syllable[];
}

/** What was tapped, so that it can be read in another way later on. */
export interface Taken {
  beat: Beat;
  /** The syllables, in milliseconds on the clock of the beat. */
  taps: readonly number[];
  /** How late this hand is on syllables, where more is known than about any hand. */
  hand?: Hand;
}

export interface Flow extends Bars {
  title: string;
  artist: string;
  /** The words as they were typed: a space or a hyphen after each syllable. */
  words: string;
  /** When it was tapped, in milliseconds. */
  made: number;
  /** Whether it was tapped along with a record, or over the app's own beat. Neither for one that came with the app. */
  by?: 'record' | 'app';
  taken?: Taken;
  /** All of it may lie a slot too early or too late: nobody has said yet that it is right. */
  isUnsure?: true;
  /** The best go at tapping all of it back: how fast, in per cent, and how many of the syllables were in time. */
  best?: { percent: number; hits: number; of: number; at: number };
}

export const BEATS = 4;
export const slotsIn = (cut: Cut): number => BEATS * cut;

/** The most bars one flow may have. */
export const MOST_BARS = 32;

/** What some taps come to, once the beat under them is known. The first bar is the one of the first syllable. Null where nothing was tapped. */
export function flowFrom(
  taken: Taken,
  given?: Cut,
): (Bars & { taken: Taken; isUnsure?: true }) | null {
  const { beat, hand } = taken;
  const taps = clean(taken.taps);
  if (taps.length === 0) return null;
  const cut = given ?? cutOf(beat, taps, hand);
  const { slots, off, ms, sure } = snap(beat, taps, cut, hand);
  const wide = slotsIn(cut);
  const from = Math.floor(slots[0]! / wide) * wide;
  const syllables = slots
    .map((slot, i): Syllable => ({ slot: slot - from, off: Math.round(off[i]!) }))
    .filter(({ slot }) => slot < MOST_BARS * wide);
  return {
    bpm: Math.round((60_000 / (ms * cut)) * 10) / 10,
    cut,
    bars: Math.floor(syllables.at(-1)!.slot / wide) + 1,
    syllables,
    taken,
    ...(sure ? {} : { isUnsure: true }),
  };
}

/** The same taps with the beat counted so many times as fast. */
export const recounted = (taken: Taken, by: number): Taken => ({
  ...taken,
  beat: fasterBeat(taken.beat, by),
});

/** A flow that was tapped, read anew from the taps: cut or counted in another way. What was changed by hand is not in it. */
export function readAgain(flow: Flow, how: { cut?: Cut; faster?: number }): Flow {
  if (!flow.taken) return flow;
  const { faster = 1, cut = flow.cut } = how;
  const read = flowFrom(recounted(flow.taken, faster), cut);
  if (!read) return flow;
  const { isUnsure: _isUnsure, best: _best, ...rest } = flow;
  return { ...rest, ...read };
}

/** Some bars of a flow, as a flow of their own, with the words that belong to them. */
export function someBars(flow: Flow, from: number, count: number): Flow {
  const wide = slotsIn(flow.cut);
  const words = syllablesOf(flow.words);
  const its = flow.syllables.flatMap((one, i) => {
    const slot = one.slot - from * wide;
    return slot >= 0 && slot < count * wide ? [{ one: { ...one, slot }, word: words[i] }] : [];
  });
  return {
    ...flow,
    bars: Math.min(count, flow.bars - from),
    syllables: its.map(({ one }) => one),
    words: its.map(({ word }) => word ?? '').join(' '),
  };
}

/** The same flow with every syllable some slots later, or earlier. Bars are added where they are needed, and empty ones at either end fall away. */
export function moveAll<T extends Bars>(flow: T, by: number): T {
  const { syllables, cut } = flow;
  if (syllables.length === 0) return flow;
  const wide = slotsIn(cut);
  const from = Math.floor((syllables[0]!.slot + by) / wide) * wide;
  const moved = syllables.map((one) => ({ ...one, slot: one.slot + by - from }));
  return { ...flow, syllables: moved, bars: Math.floor(moved.at(-1)!.slot / wide) + 1 };
}

/** Puts a syllable on an empty slot. */
export function addAt<T extends Bars>(flow: T, slot: number): T {
  if (flow.syllables.some((one) => one.slot === slot)) return flow;
  const syllables = [...flow.syllables, { slot }].sort((a, b) => a.slot - b.slot);
  return { ...flow, syllables };
}

export const removeAt = <T extends Bars>(flow: T, slot: number): T => ({
  ...flow,
  syllables: flow.syllables.filter((one) => one.slot !== slot),
});

/** Whether a syllable can go from one slot to another without passing or meeting one of its neighbours. */
export function canMove(flow: Bars, slot: number, to: number): boolean {
  if (to < 0 || to >= flow.bars * slotsIn(flow.cut)) return false;
  const [low, high] = [Math.min(slot, to), Math.max(slot, to)];
  return !flow.syllables.some((one) => one.slot !== slot && one.slot >= low && one.slot <= high);
}

/** Moves one syllable to another slot. How far it was tapped from its slot no longer means anything then. */
export function moveTo<T extends Bars>(flow: T, slot: number, to: number): T {
  if (!canMove(flow, slot, to)) return flow;
  const syllables = flow.syllables.map((one): Syllable => {
    if (one.slot !== slot) return one;
    const { off: _off, ...rest } = one;
    return { ...rest, slot: to };
  });
  return { ...flow, syllables };
}

/** Whether two flows have their syllables on the same slots. What is marked in them does not count. */
export const isSameRhythm = (a: Bars, b: Bars): boolean =>
  a.cut === b.cut &&
  a.syllables.length === b.syllables.length &&
  a.syllables.every(({ slot }, i) => slot === b.syllables[i]!.slot);

/** Marks a syllable, or takes the mark away again. */
export const markAt = <T extends Bars>(
  flow: T,
  slot: number,
  marks: { stress?: boolean; rhyme?: Rhyme | null },
): T => ({
  ...flow,
  syllables: flow.syllables.map((one): Syllable => {
    if (one.slot !== slot) return one;
    const { stress, rhyme, ...rest } = one;
    const isStressed = marks.stress ?? stress ?? false;
    const rhymes = marks.rhyme === undefined ? rhyme : (marks.rhyme ?? undefined);
    return {
      ...rest,
      ...(isStressed ? { stress: true } : {}),
      ...(rhymes ? { rhyme: rhymes } : {}),
    };
  }),
});

/** The words cut into syllables, as they were typed. A hyphen stays with the syllable before it. */
export const syllablesOf = (words: string): string[] =>
  words
    .replace(/[\u2010-\u2015]/g, '-')
    .split(/\s+/)
    .flatMap((word) => word.split(/(?<=-)(?=[^-])/))
    .filter((part) => /[\p{L}\p{N}]/u.test(part));

export interface Shape {
  /** How many syllables each bar has. */
  perBar: number[];
  /** Syllables a second, from the first to the last. 0 for fewer than two. */
  aSecond: number;
  /** How many fall on a beat, halfway between two beats, and elsewhere. With three slots to a beat nothing is halfway. */
  onBeat: number;
  halfway: number;
  between: number;
  /** The beats of the bar that no syllable ever falls on, from 0. */
  silent: number[];
  /** Which rhythm each bar has, by the first bar that has it, from 0. Null for an empty bar. */
  form: (number | null)[];
  /** For every bar, whether it is a little different from that first one. */
  isVaried: boolean[];
  /** Where each rhyme falls most often: the slot of the bar, and in how many of its syllables. */
  rhymes: { rhyme: Rhyme; times: number; slot: number; there: number }[];
}

/** Two bars that differ in this many slots or fewer are the same rhythm, varied. */
const ALIKE = 2;

/** What there is to see in a flow. */
export function shapeOf({ syllables, bars, cut, bpm }: Bars): Shape {
  const wide = slotsIn(cut);
  const inBar = Array.from({ length: bars }, (_, bar) =>
    syllables.filter(({ slot }) => Math.floor(slot / wide) === bar).map(({ slot }) => slot % wide),
  );
  const slots = syllables.map(({ slot }) => slot % cut);
  const onBeat = slots.filter((slot) => slot === 0).length;
  const halfway = slots.filter((slot) => slot * 2 === cut).length;
  const span = syllables.length > 1 ? syllables.at(-1)!.slot - syllables[0]!.slot : 0;
  const form: (number | null)[] = [];
  const isVaried: boolean[] = [];
  for (const [bar, slots] of inBar.entries()) {
    const apart = (one: number[]) =>
      one.filter((s) => !slots.includes(s)).length + slots.filter((s) => !one.includes(s)).length;
    /** The first bar with a rhythm of its own that differs from this one in so many slots at most. */
    const like = (most: number) =>
      inBar.findIndex((one, i) => i < bar && form[i] === i && apart(one) <= most);
    // A bar with hardly anything in it is like every other one, and says nothing.
    const same = like(0);
    const first = same < 0 && slots.length > ALIKE ? like(ALIKE) : same;
    const isEmpty = slots.length === 0;
    form.push(isEmpty ? null : first < 0 ? bar : first);
    isVaried.push(!isEmpty && first >= 0 && same < 0);
  }
  return {
    perBar: inBar.map((slots) => slots.length),
    aSecond: span > 0 ? (syllables.length - 1) / ((span / cut) * (60 / bpm)) : 0,
    onBeat,
    halfway,
    between: syllables.length - onBeat - halfway,
    silent: Array.from({ length: BEATS }, (_, beat) => beat).filter(
      (beat) => !inBar.some((slots) => slots.includes(beat * cut)),
    ),
    form,
    isVaried,
    rhymes: RHYMES.flatMap((rhyme) => {
      const its = syllables.filter((one) => one.rhyme === rhyme).map(({ slot }) => slot % wide);
      if (its.length === 0) return [];
      const times = (slot: number) => its.filter((one) => one === slot).length;
      const slot = [...its].sort((a, b) => times(b) - times(a) || a - b)[0]!;
      return [{ rhyme, times: its.length, slot, there: times(slot) }];
    }),
  };
}
