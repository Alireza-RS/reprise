// What a small band plays when it has nothing but the chords in front of it:
// drums, a bass and an electric piano, each with the plainest thing there is
// for the beat of the song.
//
//  - The drums: kick and snare by turns, one stroke to a beat, and a hi-hat on
//    every eighth note. That is the first beat every drummer learns. Where a bar
//    has an odd beat left at its end, the snare takes it, which in 3/4 gives the
//    beat of a waltz.
//  - The bass: the root of the chord where it begins, and its fifth halfway.
//  - The piano: the chord. In 3/4 on the second and the third beat, after the
//    bass. Where beats fall into threes, on each of the three, as in the slow
//    songs of the fifties.
//
// It is there to be played and sung to, so nothing in it is meant to be noticed.

import type { Meter } from '../score/sheet';
import { beatOf, chartChord, type BarSpan, type Span } from './chart';
import type { Chord } from '../music/chords';

export type Player = 'drums' | 'bass' | 'piano';
export const PLAYERS: readonly Player[] = ['drums', 'bass', 'piano'];

export interface Stroke {
  /** In eighth notes from the beginning of the song. */
  at: number;
  by: Player;
  sound: 'kick' | 'snare' | 'hat' | 'open' | 'bass' | 'piano';
  /** Which key, for the bass and the piano. */
  midi: number;
  /** In eighth notes. */
  long: number;
  /** From 0 to 1. */
  loud: number;
}

const mod12 = (n: number) => ((n % 12) + 12) % 12;

/** Where the beats of a bar are, in eighth notes. */
function beatsIn(meter: Meter): number[] {
  const long = (meter.num * 8) / meter.den;
  // Five eighths are no beats of their own: three and two of them are.
  if (beatOf(meter) === 1) return long > 3 ? [0, 3] : [0];
  return Array.from({ length: Math.ceil(long / beatOf(meter)) }, (_, i) => i * beatOf(meter));
}

function drums({ bar, from, long }: BarSpan, isLast: boolean): Stroke[] {
  const beats = beatsIn(bar.meter);
  const stroke = (sound: Stroke['sound'], at: number, loud: number): Stroke => ({
    at: from + at,
    by: 'drums',
    sound,
    midi: 0,
    long: 1,
    loud,
  });
  const out = beats.map((at, i) => {
    const isOdd = i > 0 && i === beats.length - 1 && i % 2 === 0;
    return i % 2 === 1 || isOdd ? stroke('snare', at, 0.8) : stroke('kick', at, 0.9);
  });
  for (let at = 0; at < long; at += 1)
    // An open one at the end says that a new part begins.
    if (isLast && at === long - 1) out.push(stroke('open', at, 0.5));
    else out.push(stroke('hat', at, beats.includes(at) ? 0.55 : 0.32));
  return out;
}

/** The lowest note a bass is asked for here, and all it plays lies within the octave from there. */
const LOWEST = 28;

function bass(chord: Chord, span: Span, isAgain: boolean): Stroke[] {
  const place = (pc: number) => LOWEST + mod12(pc - LOWEST);
  const root = place(chord.bass);
  const fifth = chord.pitchClasses.find((pc) => [6, 7].includes(mod12(pc - chord.root)));
  // With a bass note of its own, or without a fifth, it stays where it is.
  const other =
    chord.bass === chord.root && fifth !== undefined && chord.intervals.length > 1
      ? place(fifth)
      : root;
  const stroke = (at: number, midi: number, long: number, loud: number): Stroke => ({
    at,
    by: 'bass',
    sound: 'bass',
    midi,
    long,
    loud,
  });
  const half = span.long / 2;
  if (span.long >= 8 && Number.isInteger(half))
    return [
      stroke(span.from, root, half - 0.5, 0.9),
      stroke(span.from + half, other, half - 0.5, 0.75),
    ];
  // Where a chord stays for several bars of three beats, root and fifth take turns.
  return [stroke(span.from, isAgain ? other : root, span.long - 0.25, 0.9)];
}

// ---- the piano ----------------------------------------------------------------------

/** Between these keys the right hand of the piano stays, and about here its middle lies best. */
const RIGHT_HAND = { low: 53, high: 77, middle: 64 } as const;
/** So many keys at once are enough. */
const MOST = 4;

/** Which notes of a chord the piano takes. The bass has the root, so that can go first, and then the fifth. */
function taken(chord: Chord): number[] {
  const above = [...new Set(chord.intervals.map(mod12))];
  for (const spare of [0, 7]) if (above.length > MOST) above.splice(above.indexOf(spare), 1);
  return above.slice(0, MOST).map((interval) => mod12(chord.root + interval));
}

/** Where a hand stays: its lowest key and its highest, and about where its middle lies best. */
export interface Reach {
  readonly low: number;
  readonly high: number;
  readonly middle: number;
}

/** The chord in every order that fits between the two ends, each from low to high. */
function shapesOf(pcs: readonly number[], reach: Reach): number[][] {
  const shapes: number[][] = [];
  for (let { low } = reach; low <= reach.high; low += 1) {
    if (!pcs.includes(low % 12)) continue;
    const shape = pcs.map((pc) => low + mod12(pc - low)).sort((a, b) => a - b);
    if (shape.at(-1)! <= reach.high) shapes.push(shape);
  }
  return shapes;
}

const middleOf = (shape: readonly number[]) => (shape[0]! + shape.at(-1)!) / 2;

/** The shape that lies nearest to the one before it: what can stay stays, and the hand does not wander off. */
export function nearestShape(
  chord: Chord,
  before: readonly number[] | null,
  reach: Reach = RIGHT_HAND,
): number[] {
  const cost = (shape: readonly number[]) => {
    const travel = before
      ? shape.reduce((sum, key) => sum + Math.min(...before.map((b) => Math.abs(b - key))), 0) /
        shape.length
      : 0;
    return travel + 0.25 * Math.abs(middleOf(shape) - reach.middle);
  };
  return shapesOf(taken(chord), reach).reduce((best, one) => (cost(one) < cost(best) ? one : best));
}

function piano(shape: readonly number[], span: Span, bar: BarSpan): Stroke[] {
  const strike = (at: number, long: number, loud: number): Stroke[] =>
    shape.map((midi) => ({ at, by: 'piano', sound: 'piano', midi, long, loud }));
  const { meter } = bar.bar;
  const end = span.from + span.long;
  if (beatOf(meter) === 3)
    return Array.from({ length: span.long }, (_, i) => {
      const at = span.from + i;
      return strike(at, 0.9, (at - bar.from) % 3 === 0 ? 0.62 : 0.42);
    }).flat();
  if (meter.num === 3 && meter.den === 4) {
    // The bass has the first beat. A chord that comes in later is struck where it comes.
    const beats = [2, 4].map((at) => bar.from + at).filter((at) => at >= span.from && at < end);
    if (span.from > bar.from && !beats.includes(span.from)) beats.unshift(span.from);
    return beats.flatMap((at) => strike(at, 1.6, 0.55));
  }
  // Every half bar: four eighths are two beats.
  const out = strike(span.from, Math.min(4, span.long) - 0.1, 0.68);
  for (let at = span.from + 4; at < end; at += 4)
    out.push(...strike(at, Math.min(4, end - at) - 0.1, 0.52));
  return out;
}

/** Everything the three of them play from the first bar to the last, in its order. */
export function bandPlays(bars: readonly BarSpan[]): Stroke[] {
  const out: Stroke[] = [];
  let shape: number[] | null = null;
  let before: { symbol: string | null; times: number } = { symbol: null, times: 0 };
  bars.forEach((bar, i) => {
    // Where nobody counts, nobody plays.
    if (bar.bar.waits) return;
    out.push(...drums(bar, bars[i + 1]?.part !== bar.part));
    for (const span of bar.spans) {
      const chord = span.symbol === null ? null : chartChord(span.symbol);
      if (!chord) {
        before = { symbol: null, times: 0 };
        continue;
      }
      const isSame = before.symbol === span.symbol;
      before = { symbol: span.symbol, times: isSame ? before.times + 1 : 0 };
      out.push(...bass(chord, span, before.times % 2 === 1));
      // One note alone is the bass's.
      if (chord.intervals.length === 1) continue;
      if (!isSame || !shape) shape = nearestShape(chord, shape);
      out.push(...piano(shape, span, bar));
    }
  });
  return out.sort((a, b) => a.at - b.at);
}
