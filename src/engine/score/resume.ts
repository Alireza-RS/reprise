// Taking a piece up again in the middle, after a pause or a jump.

import type { Swell } from './playing';

/** So much of a note has to be left, in seconds, for it to be taken up again. */
const WORTH_IT = 0.05;
/** How strong a stroke is that says nothing about itself. */
const USUAL = 0.28;

interface Timed {
  /** Seconds from the beginning, and how long it lasts. */
  at: number;
  dur: number;
  how?: { gain?: number; swell?: Swell; already?: number };
  /** Something that is done at one moment, such as a stroke on a drum, and does not last. */
  play?: unknown;
  click?: unknown;
}

/** How long everything takes together, in seconds. */
export const lengthOf = (events: readonly Timed[]): number =>
  events.reduce((last, { at, dur }) => Math.max(last, at + dur), 0);

/** What a piece does before so many seconds are over. What would sound longer is let go then. */
export const until = <T extends Timed>(events: readonly T[], end: number): T[] =>
  events
    .filter(({ at }) => at < end - 1e-6)
    .map((event) => (event.at + event.dur <= end ? event : { ...event, dur: end - event.at }));

/** What is left of a swell so many seconds after its note began, and how many times as loud the note is there. */
function restOf(swell: Swell, by: number): { times: number; left: Swell } {
  const next = swell.findIndex(({ at }) => at > by);
  if (next < 0) return { times: swell.at(-1)?.times ?? 1, left: [] };
  const [from, to] = [swell[next - 1] ?? { at: 0, times: 1 }, swell[next]!];
  const times = from.times * (to.times / from.times) ** ((by - from.at) / (to.at - from.at));
  return {
    times,
    left: swell.slice(next).map((one) => ({ at: one.at - by, times: one.times / times })),
  };
}

/**
 * What is left of a piece from so many seconds in, counted from there. A note
 * that was struck before and still rings there is not struck again, but goes
 * on as it is by then: it says how long it has been sounding `already`.
 */
export function since<T extends Timed>(events: readonly T[], from: number): T[] {
  if (from <= 0) return [...events];
  return events.flatMap((event) => {
    if (event.at >= from) return [{ ...event, at: event.at - from }];
    const left = event.at + event.dur - from;
    if (left < WORTH_IT || event.play || event.click) return [];
    const { swell, ...how } = event.how ?? {};
    const already = (how.already ?? 0) + from - event.at;
    const rest = swell && restOf(swell, from - event.at);
    const gain = (how.gain ?? USUAL) * (rest?.times ?? 1);
    return [
      {
        ...event,
        at: 0,
        dur: left,
        how: { ...how, already, gain, ...(rest?.left.length ? { swell: rest.left } : {}) },
      },
    ];
  });
}
