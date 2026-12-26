// Somebody plays along with a piece: over some bars of it, or in a gap that is
// opened between two of them. Here it is worked out what the piece does
// meanwhile, bar by bar: what sounds when, and where the learner's own bars
// lie. The piece itself is never changed. It is only cut at its bar lines.

import type { Piece, PieceBar, PiecePart } from '../player/piece';

/** What is heard in the learner's bars: the piece as it goes on, or in a gap nothing, the drums, or its last bars again. */
export type Under = 'song' | 'nothing' | 'drums' | 'band';

/** Where somebody plays. */
export interface Place {
  /** The first bar that is played over, or the one before which the gap opens, by its place among the bars. */
  bar: number;
  /** So many bars. */
  bars: number;
  under: Under;
}

/** Some of the piece that sounds without a cut. */
export interface Leg {
  /** When it begins, in seconds of the plan, which second of the piece that is, and for how long it goes on. */
  at: number;
  from: number;
  long: number;
  /** Who is heard in it: everybody, only the drums, or everybody but the one in front. */
  who: 'all' | 'drums' | 'band';
}

export interface PlanBar extends PieceBar {
  /** The bar of the piece that it is, or that sounds in its place, and how long it is, in seconds. */
  of: number;
  long: number;
  /** It has been put in: it is a bar of the gap, or one that is counted before the piece begins. */
  isNew: boolean;
  /** The learner plays in it. */
  isOpen: boolean;
  /** Nothing of the piece sounds in it. Then it is counted, or the app's own drummer plays, or it is silent. */
  empty?: 'counted' | 'drummed' | 'silent';
}

export interface Plan {
  bars: PlanBar[];
  legs: Leg[];
  seconds: number;
  /** The learner's bars, in seconds. */
  open: { from: number; to: number };
  /** It goes round and round. */
  isRound: boolean;
}

/** So many bars of the piece are heard before the learner's bars, and after them. */
export const AROUND = 2;
/** In a gap the last bars before it are heard again: as many of them as this, where the gap has room for them. */
const AGAIN = [4, 2, 1] as const;
/** A song without bars is cut into pieces this long, in seconds. */
const CUT = 2;

type Whole = Pick<Piece, 'bars' | 'seconds' | 'parts' | 'isRound'>;

/** How long each bar of a piece is, in seconds. The last one may ring on: it counts as long as the one before it. */
export function lengthsOf({ bars, seconds, isRound }: Omit<Whole, 'parts'>): number[] {
  return bars.map(({ at, beats }, i) => {
    const next = bars[i + 1]?.at;
    if (next !== undefined) return next - at;
    const before = bars[i - 1];
    if (isRound || !before) return Math.max(0.1, seconds - at);
    return (at - before.at) * (before.beats > 0 && beats > 0 ? beats / before.beats : 1);
  });
}

/** A piece always has bars here, also where nobody knows them. */
export const withBars = <T extends Whole>(piece: T): T =>
  piece.bars.length > 0
    ? piece
    : {
        ...piece,
        bars: Array.from({ length: Math.max(1, Math.ceil(piece.seconds / CUT)) }, (_, i) => ({
          at: i * CUT,
          number: i + 1,
          beats: 4,
        })),
      };

const isDrums = ({ role }: PiecePart): boolean => role === 'drums';

/** In which of its bars the drums of a piece play. */
function drummedIn({ bars, parts }: Whole, long: readonly number[]): boolean[] {
  const out = bars.map(() => false);
  for (const { spots, shape } of parts.filter(isDrums)) {
    let bar = 0;
    for (const { at, dur } of spots) {
      while (bar + 1 < bars.length && bars[bar + 1]!.at <= at) bar += 1;
      // (A recording sounds for a while, and that may be many bars. A stroke is over at once.)
      const end = shape ? at + dur : at + 0.01;
      for (let b = bar; b < bars.length && bars[b]!.at < end; b += 1)
        if (Math.min(end, bars[b]!.at + long[b]!) - Math.max(at, bars[b]!.at) > 0) out[b] = true;
    }
  }
  return out;
}

/** Which bars sound in a gap before some bar: always the same few, one after the other. */
function heardAgain(piece: Whole, long: readonly number[], { bar, bars, under }: Place): number[] {
  const count = piece.bars.length;
  const room = bar > 0 ? bar : count;
  const many = AGAIN.find((some) => some <= bars && some <= room) ?? 1;
  const from = bar > 0 ? bar - many : 0;
  const usual = Array.from({ length: many }, (_, i) => from + i);
  if (under !== 'drums') return usual;
  const drummed = drummedIn(piece, long);
  if (usual.every((b) => drummed[b])) return usual;
  // The drums are silent just there: then those bars of theirs are taken that lie nearest.
  const near = drummed.flatMap((has, b) => (has ? [b] : [])).sort((a, b) => off(a) - off(b));
  function off(b: number): number {
    return Math.abs(b - from);
  }
  for (const some of AGAIN) {
    if (some > bars) continue;
    const first = near.find((b) =>
      Array.from({ length: some }, (_, i) => drummed[b + i]).every(Boolean),
    );
    if (first !== undefined) return Array.from({ length: some }, (_, i) => first + i);
  }
  return [];
}

/** One bar of the plan before it has its place in it: which one of the piece it is, and what of that is heard. */
type Slot = Pick<PlanBar, 'of' | 'isNew' | 'isOpen' | 'empty'> & { who: Leg['who'] };

/** A row of slots with their times. Bars that follow each other in the piece sound without a cut. */
function laid(
  piece: Whole,
  long: readonly number[],
  slots: readonly Slot[],
  how: { isRound: boolean; isWhole: boolean },
): Plan {
  const { bars: its } = piece;
  const bars: PlanBar[] = [];
  const legs: Leg[] = [];
  let at = 0;
  let before: Slot | null = null;
  for (const slot of slots) {
    const { who, ...rest } = slot;
    const { number, beats, isThrees } = its[slot.of]!;
    const length = long[slot.of]!;
    bars.push({ at, long: length, number, beats, ...rest, ...(isThrees ? { isThrees } : {}) });
    if (!slot.empty) {
      const goesOn =
        before &&
        !before.empty &&
        before.who === who &&
        slot.of === (piece.isRound ? (before.of + 1) % its.length : before.of + 1);
      if (goesOn) legs.at(-1)!.long += length;
      else legs.push({ at, from: its[slot.of]!.at, long: length, who });
    }
    before = slot;
    at += length;
  }
  // The last notes of a whole piece ring on for as long as they do.
  if (how.isWhole && before && !before.empty && before.of === its.length - 1) {
    const rings = Math.max(0, piece.seconds - (its.at(-1)!.at + long.at(-1)!));
    legs.at(-1)!.long += rings;
    at += rings;
  }
  const open = bars.filter(({ isOpen }) => isOpen);
  return {
    bars,
    legs,
    seconds: at,
    open: {
      from: open[0]?.at ?? 0,
      to: open.length > 0 ? open.at(-1)!.at + open.at(-1)!.long : at,
    },
    isRound: how.isRound,
  };
}

/** The learner's bars themselves. */
function openSlots(piece: Whole, long: readonly number[], place: Place): Slot[] {
  const { bar, bars, under } = place;
  const count = piece.bars.length;
  if (under === 'song')
    return Array.from({ length: bars }, (_, i) => ({
      of: (bar + i) % count,
      isNew: false,
      isOpen: true,
      who: 'all',
    }));
  const again = heardAgain(piece, long, place);
  const usual = again.length > 0 ? again : heardAgain(piece, long, { ...place, under: 'band' });
  return Array.from({ length: bars }, (_, i): Slot => {
    const slot = { of: usual[i % usual.length]!, isNew: true, isOpen: true } as const;
    if (under === 'nothing') return { ...slot, who: 'all', empty: 'silent' };
    if (again.length === 0) return { ...slot, who: 'drums', empty: 'drummed' };
    return { ...slot, who: under };
  });
}

const PLAIN = { isNew: false, isOpen: false, who: 'all' } as const;

/** Puts a place where it can be: inside the piece. */
export function placed({ bar, bars, under }: Place, count: number): Place {
  if (under !== 'song') return { bar: Math.min(Math.max(0, bar), count - 1), bars, under };
  const many = Math.min(Math.max(1, bars), count);
  return { bar: Math.min(Math.max(0, bar), count - many), bars: many, under };
}

/**
 * The learner's bars with a little of the piece before and after them, to go
 * round and round: whoever plays needs to have heard the beat before it is
 * their turn, and wants to hear how the piece goes on from what they played.
 * Without a place the whole piece is theirs.
 */
export function roundOf(piece: Whole, place: Place | null): Plan {
  const long = lengthsOf(piece);
  const count = piece.bars.length;
  const { isRound = false } = piece;
  if (!place || (place.under === 'song' && place.bars >= count))
    return laid(piece, long, openSlots(piece, long, { bar: 0, bars: count, under: 'song' }), {
      isRound,
      isWhole: !isRound,
    });
  const its = placed(place, count);
  const behind = its.under === 'song' ? its.bar + its.bars : its.bar;
  const around = (first: number, many: number): Slot[] =>
    Array.from({ length: many }, (_, i) => first + i).flatMap((b) =>
      isRound
        ? [{ of: ((b % count) + count) % count, ...PLAIN }]
        : b >= 0 && b < count
          ? [{ of: b, ...PLAIN }]
          : [],
    );
  // (What goes round has no more bars to give than it has.)
  const some = isRound ? Math.min(AROUND, Math.max(1, Math.floor((count - 1) / 2))) : AROUND;
  const before = around(its.bar - some, some);
  // Where the piece has nothing before them, a bar is counted.
  const first = piece.bars[1] && piece.bars[1].beats > piece.bars[0]!.beats ? 1 : 0;
  const counted: Slot = { ...PLAIN, of: first, isNew: true, empty: 'counted' };
  return laid(
    piece,
    long,
    [
      ...(before.length > 0 ? before : [counted]),
      ...openSlots(piece, long, its),
      ...around(behind, some),
    ],
    { isRound: true, isWhole: false },
  );
}

/** The whole piece from its beginning to its end, with the learner's bars in it. What goes round by itself has no end: there it is its round. */
export const wholeOf = (piece: Whole, place: Place | null): Plan =>
  !place || piece.isRound ? roundOf(piece, place) : everyBar(piece, place);

/** Every bar of a piece in its order, with a gap where one is opened: as it is drawn on the page. */
export const stripOf = (piece: Whole, place: Place | null): PlanBar[] =>
  (place ? everyBar(piece, place) : roundOf(piece, null)).bars;

function everyBar(piece: Whole, place: Place): Plan {
  const long = lengthsOf(piece);
  const count = piece.bars.length;
  const its = placed(place, count);
  const isOver = (b: number) => its.under === 'song' && b >= its.bar && b < its.bar + its.bars;
  const all = Array.from({ length: count }, (_, b): Slot => ({
    of: b,
    ...PLAIN,
    isOpen: isOver(b),
  }));
  const slots =
    its.under === 'song'
      ? all
      : [...all.slice(0, its.bar), ...openSlots(piece, long, its), ...all.slice(its.bar)];
  return laid(piece, long, slots, { isRound: false, isWhole: true });
}

// ---- from the plan to the piece ------------------------------------------------------------

/** Which parts are heard in a leg. */
export const isHeardIn = ({ who }: Leg, { role }: PiecePart): boolean =>
  who === 'all' || (who === 'drums' ? role === 'drums' : role !== 'tune');

/** What the parts of the piece do in the plan. */
export function partsIn(piece: Whole, plan: Plan): PiecePart[] {
  const round = piece.isRound ? piece.seconds : Infinity;
  return piece.parts.map((part) => {
    const legs = plan.legs.filter((leg) => isHeardIn(leg, part));
    const { shape } = part;
    const spots = legs.flatMap(({ at, from, long }) => {
      const out = [];
      // (What goes round may come more than once in a leg.)
      for (let by = 0; by < (round < Infinity ? from + long : 1); by += round) {
        for (const spot of part.spots) {
          const [begins, ends] = [spot.at + by, spot.at + by + spot.dur];
          const isIn = shape ? ends > from && begins < from + long : begins >= from - 1e-6;
          if (!isIn || begins >= from + long - 1e-6) continue;
          const first = Math.max(from, begins);
          const { loud: _loud, ...rest } = spot;
          out.push({ ...rest, at: at + first - from, dur: Math.min(ends, from + long) - first });
        }
        if (round === Infinity) break;
      }
      return out;
    });
    if (!shape) return { ...part, spots };
    const loud = new Array<number>(Math.ceil(plan.seconds / shape.every)).fill(0);
    for (const { at, from, long } of legs)
      for (
        let i = Math.ceil(at / shape.every);
        i * shape.every < at + long && i < loud.length;
        i += 1
      ) {
        const second = (from + i * shape.every - at) % round;
        loud[i] = shape.loud[Math.round(second / shape.every)] ?? 0;
      }
    return { ...part, spots, shape: { every: shape.every, loud } };
  });
}

/** Which bar of a plan a moment lies in, and how much of it is over, from 0 to 1. */
export function barIn(plan: Plan, seconds: number): { bar: number; share: number } {
  let bar = plan.bars.findLastIndex(({ at }) => at <= seconds + 1e-6);
  bar = Math.max(0, bar);
  const { at, long } = plan.bars[bar]!;
  return { bar, share: Math.min(1, Math.max(0, (seconds - at) / long)) };
}

/** Where each bar of a plan stands on the strip. A bar that is only counted stands nowhere. */
export function onStrip(plan: Plan, strip: readonly PlanBar[]): (number | null)[] {
  const [mine, first] = [plan.bars, strip].map((bars) => bars.findIndex(({ isOpen }) => isOpen));
  return plan.bars.map(({ of, isOpen, isNew }, i) => {
    if (isOpen) return first! + i - mine!;
    return isNew ? null : strip.findIndex((bar) => !bar.isNew && bar.of === of);
  });
}
