// A piece that does not keep one speed: a slow beginning before the quick part,
// a tune that broadens before its last chord. Every change stands in its bar,
// as so many times the speed with which the piece begins, so that whoever
// plays it slower slows down all of it alike.
//
// The changes are heard and not printed. Like the drums they stand in a line
// of the song's text that no reader of the notation minds.

import { HAIR } from './ticks';

/** From here on it goes so many times as fast as the piece begins. */
export interface Pace {
  /** In ticks from the beginning of its bar. */
  at: number;
  times: number;
}

/** The changes in each bar, in the order of the bars. */
export type Paces = readonly (readonly Pace[] | undefined)[];

const LINE = /^% reprise-paces (\[.*\])[ \t]*$/m;

/** The line of a text that says them: the bar, the place in it and the speed of each. Null where nothing changes. */
export function pacesLine(paces: Paces): string | null {
  const all = paces.flatMap((own = [], b) => own.map(({ at, times }) => [b, at, times]));
  return all.length > 0 ? `% reprise-paces ${JSON.stringify(all)}` : null;
}

/** What a text says of them, bar by bar. Nothing where its line is not what it should be. */
export function pacesIn(abc: string): (Pace[] | undefined)[] {
  const found = LINE.exec(abc);
  if (!found) return [];
  const byBar = new Map<number, Pace[]>();
  try {
    for (const one of JSON.parse(found[1]!) as unknown[]) {
      const [bar, at, times] = one as unknown[];
      if (typeof bar !== 'number' || typeof at !== 'number' || typeof times !== 'number') return [];
      if (!Number.isInteger(bar) || bar < 0 || bar > 1e5 || at < 0 || !(times > 0)) return [];
      byBar.set(bar, [...(byBar.get(bar) ?? []), { at, times }]);
    }
  } catch {
    return [];
  }
  return Array.from({ length: Math.max(-1, ...byBar.keys()) + 1 }, (_, b) => byBar.get(b));
}

/** How fast it goes when each bar begins, as far as that was said before it. */
export function pacesHeld(paces: Paces, count: number): number[] {
  let now = 1;
  return Array.from({ length: count }, (_, b) => {
    const here = now;
    now = paces[b]?.at(-1)?.times ?? now;
    return here;
  });
}

/** How fast it goes at a place. */
export const paceAt = (paces: Paces, bar: number, at = 0): number =>
  paces[bar]?.findLast((one) => one.at <= at + HAIR)?.times ?? pacesHeld(paces, bar + 1)[bar]!;

/** Something that a file says of its speed: so many quarter notes a minute from a place on. */
export interface SaidSpeed {
  bar: number;
  at: number;
  quarters: number;
}

/** What changes by less than this part of itself does not change. */
const NOTHING = 0.004;

/**
 * The speed with which a piece begins, and its changes: from all that its file says, in the order of
 * time. Where the file is silent at first, what it says first holds from the beginning.
 */
export function speedsOf(
  said: readonly SaidSpeed[],
  bars: number,
): { quarters?: number; paces: (Pace[] | undefined)[] } {
  const paces: (Pace[] | undefined)[] = Array.from({ length: bars }, () => undefined);
  const first = said.findLast(({ bar, at }) => bar === 0 && at <= HAIR) ?? said[0];
  if (!first) return { paces };
  let now = 1;
  for (const { bar, at, quarters } of said.slice(said.indexOf(first) + 1)) {
    if (bar >= bars) break;
    const times = Math.round((quarters / first.quarters) * 1e4) / 1e4;
    // (Of several at one place the last one holds.)
    const own = (paces[bar] ?? []).filter((one) => Math.abs(one.at - at) > HAIR);
    if (own.length === (paces[bar]?.length ?? 0) && Math.abs(times / now - 1) < NOTHING) continue;
    paces[bar] = [...own, { at: Math.round(at), times }];
    now = times;
  }
  return { quarters: first.quarters, paces };
}

/** A bar, as far as time goes. */
export interface Timed {
  /** In ticks. */
  length: number;
  paces?: readonly Pace[] | undefined;
}

/**
 * When each place of a piece comes, in seconds. Places are ticks as it is
 * played, with everything that is repeated. `order` names the bars as they
 * follow each other: each begins as fast as it does on its page, whatever was
 * played before it. A tick takes `tick` seconds at the speed of the beginning.
 */
export function clockOf(
  bars: readonly Timed[],
  order: readonly number[],
  tick: number,
): (place: number) => number {
  const held = pacesHeld(
    bars.map(({ paces }) => paces),
    bars.length,
  );
  /** From each of these on a tick takes so long. */
  const turns = [{ place: 0, seconds: 0, tick }];
  const turn = (place: number, times: number) => {
    const last = turns.at(-1)!;
    const next = tick / times;
    if (next === last.tick) return;
    if (place <= last.place) last.tick = next;
    else
      turns.push({ place, seconds: last.seconds + (place - last.place) * last.tick, tick: next });
  };
  let from = 0;
  for (const b of order) {
    const { length, paces = [] } = bars[b]!;
    turn(from, held[b]!);
    for (const { at, times } of paces) if (at < length) turn(from + at, times);
    from += length;
  }
  return (place) => {
    let low = 0;
    let high = turns.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (turns[middle]!.place <= place) low = middle;
      else high = middle - 1;
    }
    const at = turns[low]!;
    return at.seconds + (place - at.place) * at.tick;
  };
}

/** An eye over a note or a rest, from its beginning to its end. */
export interface Eye {
  from: number;
  to: number;
}

/** What the drawing library calls it, above a note and below one. */
export const isEye = (name: string): boolean => name === 'fermata' || name === 'invertedfermata';

/** It says that everybody waits there: for half as long again as it is written, but no less than this and no more. */
const WAITS = { share: 0.5, least: 0.3, most: 1.2 };

/**
 * The same clock with those waits in it. Where several voices have the sign over notes of other lengths,
 * they wait on what they hold together. And where somebody moves on under it, they wait on the last thing
 * that is struck there: `struck` has the places. But an organist plays on (`isOrgan`), for there the sign
 * marks the end of a line in a tune that the other voices go around.
 */
export function waiting(
  clock: (place: number) => number,
  eyes: readonly Eye[],
  struck: readonly number[],
  isOrgan = false,
): (place: number) => number {
  const held: Eye[] = [];
  for (const { from, to } of [...eyes].sort((a, b) => a.from - b.from)) {
    const last = held.at(-1);
    if (last && from < last.to - HAIR) held[held.length - 1] = { from, to: Math.min(last.to, to) };
    else held.push({ from, to });
  }
  if (held.length === 0) return clock;
  const moves = [...struck].sort((a, b) => a - b);
  /** Up to `before` all waits are over that lie ahead of this one, and it takes `by` seconds more itself. */
  const waits: { from: number; to: number; before: number; by: number }[] = [];
  let next = 0;
  let before = 0;
  for (const { from, to } of held) {
    let last = from;
    while (next < moves.length && moves[next]! < to - HAIR) last = Math.max(last, moves[next++]!);
    if (isOrgan && last > from + HAIR) continue;
    const by = Math.min(WAITS.most, Math.max(WAITS.least, WAITS.share * (clock(to) - clock(from))));
    waits.push({ from: last, to, before, by });
    before += by;
  }
  return (place) => {
    let low = 0;
    let high = waits.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (waits[middle]!.from <= place) low = middle + 1;
      else high = middle;
    }
    const wait = waits[low - 1];
    if (!wait) return clock(place);
    const { from, to } = wait;
    const share = to > from ? Math.min(1, (place - from) / (to - from)) : 1;
    return clock(place) + wait.before + share * wait.by;
  };
}

/**
 * The speed that some bars of a piece keep for the longest time, as so many times the one with which
 * the piece begins. `now` is the one in which they begin.
 */
export function mainPace(bars: readonly Timed[], now = 1): number {
  const lasts = new Map<number, number>();
  const first = now;
  for (const { length, paces = [] } of bars) {
    let from = 0;
    for (const { at, times } of [...paces, { at: length, times: NaN }]) {
      lasts.set(now, (lasts.get(now) ?? 0) + (Math.min(at, length) - from) / now);
      from = Math.min(at, length);
      if (times) now = times;
    }
  }
  return [...lasts].reduce((most, one) => (one[1] > most[1] ? one : most), [first, 0])[0];
}
