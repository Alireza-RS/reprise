// A flow: where the syllables of a verse fall in its bars.
//
// Rap has a melody of its own, and it is made of time. What makes one verse
// sound like nobody else's is which of the sixteen slots of a bar its
// syllables fall on, and which it leaves empty. Written down like that it can
// be looked at, changed and tapped again.

import { fasterBeat, type Beat } from './beat';
import { fitting, isGroove } from './grooves';
import { follow, followAny } from './follow';
import { clean, type Cut, type Hand } from './snap';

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

/** A place from which on everything may lie too early or too late. */
export interface Doubt {
  /** The slot of the first syllable behind it. */
  from: number;
  /** By how many slots: one, or a whole beat. */
  by: number;
}

/** What was tapped, so that it can be read in another way later on. */
export interface Taken {
  beat: Beat;
  /** The syllables, in milliseconds on the clock of the beat. */
  taps: readonly number[];
  /** Taps on the beat after the verse had begun: in its breaks, or once more after its end. */
  strokes?: readonly number[];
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
  /**
   * The beat that is played under it, once one has been chosen: a drum pattern
   * (see ./grooves), one of the app's recorded beats or one of the learner's
   * own (see ./loops).
   */
  beat?: string;
  /** On which bar of that beat's round its first bar lay when it was taken down over a recorded beat, counted from 0. */
  beatBar?: number;
  taken?: Taken;
  /** Where it may lie too early or too late, in order: nobody has said yet that it is right. */
  doubts?: readonly Doubt[];
  /** How version 1.4.0 and earlier wrote that all of it may lie a slot too early or too late. */
  isUnsure?: true;
  /** From this slot on the taps lie so far from their slots that they may belong to others altogether. */
  looseFrom?: number;
  /** The best go at tapping all of it back: how fast, in per cent, and how many of the syllables were in time. */
  best?: { percent: number; hits: number; of: number; at: number };
}

/**
 * The beat under a flow: the one that was chosen, or else the drum pattern its
 * tempo suits. A chosen one may be gone: a later version may know beats that
 * this one does not, and a beat of the learner's own may have been removed.
 */
export const beatUnder = (
  { beat, bpm }: Pick<Flow, 'beat' | 'bpm'>,
  isKnown: (id: string) => boolean = () => false,
): string => (beat !== undefined && (isGroove(beat) || isKnown(beat)) ? beat : fitting(bpm));

export const BEATS = 4;
export const slotsIn = (cut: Cut): number => BEATS * cut;

/** The most bars one flow may have: about a quarter of an hour. */
export const MOST_BARS = 480;

/** What some taps come to. */
export type Read = Bars & Pick<Flow, 'doubts' | 'looseFrom'> & { taken: Taken };

/**
 * How far taps may lie from their slots on average, as a share of a slot, before the reading is in
 * doubt: all of them, or so many in a row. Where taps have nothing to do with the slots at all it is
 * 0.29. In tests a steady hand never came to this much, and nearly every reading did that was wrong
 * and yet looked certain, as where the music changes its speed in the middle of a verse.
 */
const LOOSE = 0.25;
const STRETCH = { taps: 48, loose: 0.27 } as const;

/** Which tap it is from which on they lie so far off, by how far each does. Null where they do not. */
function strays(off: readonly number[]): number | null {
  const usual = (some: readonly number[]) =>
    Math.sqrt(some.reduce((sum, d) => sum + d ** 2, 0) / some.length);
  const { taps, loose } = STRETCH;
  for (let from = 0; from + taps <= off.length; from += 1)
    if (usual(off.slice(from, from + taps)) > loose) return from;
  return usual(off) > LOOSE ? 0 : null;
}

/** What some taps come to, once the beat under them is known. The first bar is the one of the first syllable. Null where nothing was tapped. */
export function flowFrom(taken: Taken, given?: Cut): Read | null {
  const { beat, hand, strokes } = taken;
  const taps = clean(taken.taps);
  if (taps.length === 0) return null;
  const { slots, off, ms, unsure, cut } = given
    ? { ...follow(beat, taps, given, hand, strokes), cut: given }
    : followAny(beat, taps, hand, strokes);
  const wide = slotsIn(cut);
  const from = Math.floor(slots[0]! / wide) * wide;
  const syllables = slots
    .map((slot, i): Syllable => ({ slot: slot - from, off: Math.round(off[i]!) }))
    .filter(({ slot }) => slot < MOST_BARS * wide);
  const doubts = unsure.flatMap(({ at, by }): Doubt[] =>
    syllables[at] ? [{ from: syllables[at].slot, by }] : [],
  );
  const loose = syllables[strays(off.map((d) => d / ms)) ?? -1];
  return {
    bpm: Math.round((60_000 / (ms * cut)) * 10) / 10,
    cut,
    bars: Math.floor(syllables.at(-1)!.slot / wide) + 1,
    syllables,
    taken,
    ...(doubts.length > 0 ? { doubts } : {}),
    ...(loose ? { looseFrom: loose.slot } : {}),
  };
}

/** The same taps with the beat counted so many times as fast. */
export function recounted({ strokes, ...taken }: Taken, by: number): Taken {
  const beat = fasterBeat(taken.beat, by);
  // Counted more slowly, every other tap on the beat falls between two beats, and nobody knows which.
  return { ...taken, beat, ...(strokes && by >= 1 ? { strokes } : {}) };
}

/** A flow that was tapped, read anew from the taps: cut or counted in another way. What was changed by hand is not in it. */
export function readAgain(flow: Flow, how: { cut?: Cut; faster?: number }): Flow {
  if (!flow.taken) return flow;
  const { faster = 1, cut = flow.cut } = how;
  const read = flowFrom(recounted(flow.taken, faster), cut);
  if (!read) return flow;
  const { isUnsure: _isUnsure, doubts: _doubts, looseFrom: _loose, best: _best, ...rest } = flow;
  return { ...rest, ...read };
}

/** Where a flow may lie too early or too late. */
export const doubtsOf = ({ doubts, isUnsure, syllables }: Flow): readonly Doubt[] =>
  doubts ?? (isUnsure && syllables[0] ? [{ from: syllables[0].slot, by: 1 }] : []);

/** Somebody has listened, and the first of its doubts is settled. */
export function settled(flow: Flow): Flow {
  const { doubts: _doubts, isUnsure: _isUnsure, ...rest } = flow;
  const doubts = doubtsOf(flow).slice(1);
  return doubts.length > 0 ? { ...rest, doubts } : rest;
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
export function moveAll<T extends Bars & Pick<Flow, 'doubts' | 'looseFrom'>>(
  flow: T,
  by: number,
): T {
  const { syllables, cut, doubts, looseFrom } = flow;
  if (syllables.length === 0) return flow;
  const wide = slotsIn(cut);
  const from = Math.floor((syllables[0]!.slot + by) / wide) * wide;
  const moved = syllables.map((one) => ({ ...one, slot: one.slot + by - from }));
  return {
    ...flow,
    syllables: moved,
    bars: Math.floor(moved.at(-1)!.slot / wide) + 1,
    ...(doubts ? { doubts: doubts.map((one) => ({ ...one, from: one.from + by - from })) } : {}),
    ...(looseFrom === undefined ? {} : { looseFrom: looseFrom + by - from }),
  };
}

/** The same flow with every syllable from one slot on some slots later, or earlier. Null where they would run into the ones before them. */
export function moveFrom<T extends Bars & Pick<Flow, 'doubts' | 'looseFrom'>>(
  flow: T,
  slot: number,
  by: number,
): T | null {
  const { syllables, cut, doubts, looseFrom = -1 } = flow;
  const from = syllables.findIndex((one) => one.slot >= slot);
  if (from < 0) return flow;
  const [first, before] = [syllables[from]!.slot + by, syllables[from - 1]?.slot ?? -1];
  if (first <= before) return null;
  const moved = syllables.map((one, i) => (i < from ? one : { ...one, slot: one.slot + by }));
  return {
    ...flow,
    syllables: moved,
    bars: Math.max(1, Math.floor(moved.at(-1)!.slot / slotsIn(cut)) + 1),
    ...(doubts
      ? { doubts: doubts.map((one) => (one.from < slot ? one : { ...one, from: one.from + by })) }
      : {}),
    ...(looseFrom >= slot ? { looseFrom: looseFrom + by } : {}),
  };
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
  /** Syllables a second in the bars that have any, from the first syllable to the last. 0 for fewer than two. */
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

/** How many of the digits of a number are ones, counted in twos. */
function digits(number: number): number {
  let count = 0;
  for (let rest = number; rest > 0; rest &= rest - 1) count += 1;
  return count;
}

/** What there is to see in a flow. */
export function shapeOf({ syllables, bars, cut, bpm }: Bars): Shape {
  const wide = slotsIn(cut);
  const inBar = Array.from({ length: bars }, (): number[] => []);
  for (const { slot } of syllables) inBar[Math.floor(slot / wide)]!.push(slot % wide);
  const slots = syllables.map(({ slot }) => slot % cut);
  const onBeat = slots.filter((slot) => slot === 0).length;
  const halfway = slots.filter((slot) => slot * 2 === cut).length;
  const [first, last] = [syllables[0]?.slot ?? 0, syllables.at(-1)?.slot ?? 0];
  const between = inBar.slice(Math.floor(first / wide), Math.floor(last / wide));
  const span = last - first - between.filter((slots) => slots.length === 0).length * wide;
  const form: (number | null)[] = [];
  const isVaried: boolean[] = [];
  /** The bars that have a rhythm of their own, and which slots they fill, as the digits of a number. */
  const own: { bar: number; filled: number }[] = [];
  for (const [bar, slots] of inBar.entries()) {
    const filled = slots.reduce((all, slot) => all | (1 << slot), 0);
    /** The first of them that differs from this one in so many slots at most. */
    const like = (most: number) =>
      own.find((one) => digits(one.filled ^ filled) <= most)?.bar ?? -1;
    // A bar with hardly anything in it is like every other one, and says nothing.
    const same = like(0);
    const first = same < 0 && slots.length > ALIKE ? like(ALIKE) : same;
    const isEmpty = slots.length === 0;
    form.push(isEmpty ? null : first < 0 ? bar : first);
    if (!isEmpty && first < 0) own.push({ bar, filled });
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
