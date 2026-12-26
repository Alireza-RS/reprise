// What somebody played along with a piece, as notes: which key, when, how
// hard and for how long. When is counted in bars from the beginning of the
// learner's own bars, not in seconds: so a take still fits when the piece is
// played slower, and it can be put into the whole piece as well as into the
// few bars around it. A take holds nothing of the piece itself, only where it
// belongs.

import type { HeardNote } from '../transcribe/notes';
import type { Home } from '../player/piece';
import type { Reading } from '../transcribe/reading';
import { barIn, type Place, type Plan, type Under } from './plan';

/** One note of a take. */
export interface Played {
  /** In bars from the beginning of the learner's bars. What was played before them is below 0. */
  at: number;
  long: number;
  /** Which key of the piano it sounds as. */
  key: number;
  /** How hard it was struck, from 1 to 127. */
  force: number;
  /** It took over from the note before it without a new stroke, as a player slurs. */
  isJoined?: boolean;
}

/** How a held note goes on by itself. */
export interface Manner {
  growth: 'stays' | 'grows' | 'swells';
  /** Within how many seconds. */
  within: number;
  /** It sways a little after a moment. */
  sways: boolean;
}

/** A take that was kept, as the record has it. */
export interface Freestyle {
  /** The page of what it was played into: "song/x1", "beat/west", "tracks/x2", "chart/0003". */
  into: string;
  /** What that was called. */
  title: string;
  /** Where. Null for all of it. */
  place: Place | null;
  /** How far the piece steps back, from 0 for not at all to 1 for silent, and which of its parts do not. */
  back: number;
  stay?: string[];
  /** Who plays it. */
  as: string;
  manner?: Manner;
  notes: Played[];
  /** When it was kept, in milliseconds. */
  made: number;
}

/** So many bars from the beginning of the learner's bars is a moment of a plan. Before the first bar and after the last one it is counted on as in those. */
export function barsAt(plan: Plan, seconds: number): number {
  const first = Math.max(
    0,
    plan.bars.findIndex(({ isOpen }) => isOpen),
  );
  const { bar } = barIn(plan, seconds);
  const { at, long } = plan.bars[bar]!;
  return bar - first + (seconds - at) / long;
}

/** And the other way round: when in a plan something is that is so many bars from the beginning of the learner's bars. */
export function secondsAt(plan: Plan, bars: number): number {
  const first = Math.max(
    0,
    plan.bars.findIndex(({ isOpen }) => isOpen),
  );
  const place = Math.min(plan.bars.length - 1, Math.max(0, first + Math.floor(bars + 1e-9)));
  const { at, long } = plan.bars[place]!;
  return at + (first + bars - place) * long;
}

/** The notes of a take as they come in a plan, in seconds. What lies before its beginning is left out, unless it is only a hair. */
export function timed(
  plan: Plan,
  notes: readonly Played[],
): (Played & { from: number; to: number })[] {
  return notes
    .map((note) => {
      const from = secondsAt(plan, note.at);
      return { ...note, from, to: secondsAt(plan, note.at + note.long) };
    })
    .filter(({ from }) => from > -HAIR && from < plan.seconds)
    .map((note) => ({ ...note, from: Math.max(0, note.from) }));
}
/** A first note may come a little before the first beat, in seconds. */
const HAIR = 0.15;

const finest = (value: number) => Math.round(value * 10_000) / 10_000;
/** As it is written down: to a ten-thousandth of a bar, which nobody hears. */
export const written = (notes: readonly Played[]): Played[] =>
  notes.map(({ at, long, key, force, isJoined }) => ({
    at: finest(at),
    long: finest(long),
    key,
    force: Math.round(force),
    ...(isJoined ? { isJoined } : {}),
  }));

const UNDERS: readonly Under[] = ['song', 'nothing', 'drums', 'band'];
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** A take out of the record, or null where that has something else under its name. */
export function asFreestyle(data: unknown): Freestyle | null {
  const one = data as Partial<Freestyle> | null;
  if (typeof one?.into !== 'string' || !Array.isArray(one.notes)) return null;
  const { place } = one;
  const isPlace =
    place && isNumber(place.bar) && isNumber(place.bars) && UNDERS.includes(place.under);
  const notes = one.notes.filter(
    (note: Partial<Played> | null) =>
      isNumber(note?.at) && isNumber(note.long) && isNumber(note.key) && isNumber(note.force),
  );
  return {
    ...one,
    into: one.into,
    title: typeof one.title === 'string' ? one.title : '',
    place: isPlace ? place : null,
    back: isNumber(one.back) ? one.back : 0,
    as: typeof one.as === 'string' ? one.as : 'piano',
    notes,
    made: isNumber(one.made) ? one.made : 0,
  };
}

/** How many times as loud the piece is when it has stepped back so far: half the way is a quarter of the loudness, which an ear takes for half. */
export const levelOf = (back: number): number => (1 - Math.min(1, Math.max(0, back))) ** 2;

/**
 * The keys of a take for another instrument: moved by as many octaves as let
 * most of its notes lie where that was recorded. What is still beyond its
 * reach is folded back into it, note by note.
 */
export function keysFor(
  keys: readonly number[],
  [low, high]: readonly [number, number],
  [lowest, highest]: readonly [number, number],
): number[] {
  const fitting = (by: number) => keys.filter((key) => key + by >= low && key + by <= high).length;
  const by = [0, 12, -12, 24, -24, 36, -36].reduce((best, one) =>
    fitting(one) > fitting(best) ? one : best,
  );
  return keys.map((key) => {
    let at = key + by;
    while (at > highest) at -= 12;
    while (at < lowest) at += 12;
    return at;
  });
}

/** Notes that begin within this time are struck together, in seconds. */
const TOGETHER = 0.05;

/** What a take needs to become a page of music: its notes with the beats that they were played to. */
export function asHeard(plan: Plan, notes: readonly Played[], key: Home | null): Reading {
  const its = timed(plan, notes);
  const first = plan.bars.findIndex(({ isOpen }) => isOpen);
  const many = plan.bars.map(({ beats }) => Math.max(1, Math.round(beats)));
  const at = plan.bars.flatMap((bar, b) =>
    Array.from({ length: many[b]! }, (_, k) => bar.at + (k * bar.long) / many[b]!),
  );
  at.push(plan.seconds);
  const beats = many[Math.max(0, first)]!;
  const before = many.slice(0, Math.max(0, first)).reduce((sum, count) => sum + count, 0);
  const isThrees = plan.bars[Math.max(0, first)]?.isThrees === true;
  const heard = its.map(({ from, to, key: midi }): HeardNote => ({
    midi,
    from,
    to,
    sure: 1,
    loud: 1,
  }));
  // Of several that are struck together the highest has the tune.
  const tune = heard.filter(
    ({ from, midi }) =>
      !heard.some((other) => Math.abs(other.from - from) < TOGETHER && other.midi > midi),
  );
  return {
    notes: heard,
    tune,
    beats: {
      at,
      bpm: (60 * (at.length - 1)) / Math.max(0.1, at.at(-1)! - at[0]!),
      parts: isThrees ? ('three' as const) : ('two' as const),
      likely: 0,
    },
    count: { beats, first: before % beats },
    key: { ...(key ?? { pc: 0, mode: 'major' as const }), fit: 1 },
    chords: [],
  };
}
