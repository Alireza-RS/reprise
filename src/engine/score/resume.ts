// Taking a piece up again in the middle, after a pause or a jump.

/** So much of a held note has to be left, in seconds, for it to be struck again. */
const WORTH_STRIKING = 0.4;
/** A note that is struck again only to go on ringing is softer than it was. */
const SOFTER = 0.6;
/** How strong a stroke is that says nothing about itself. */
const USUAL = 0.28;

interface Timed {
  /** Seconds from the beginning, and how long it lasts. */
  at: number;
  dur: number;
  how?: { gain?: number };
}

/** How long everything takes together, in seconds. */
export const lengthOf = (events: readonly Timed[]): number =>
  events.reduce((last, { at, dur }) => Math.max(last, at + dur), 0);

/**
 * What is left of a piece from so many seconds in, counted from there. A note
 * that was struck before and still has a good while to ring is struck again,
 * softly: a pedalled bass that simply went missing would leave a hole under
 * everything that follows.
 */
export function since<T extends Timed>(events: readonly T[], from: number): T[] {
  if (from <= 0) return [...events];
  return events.flatMap((event) => {
    if (event.at >= from) return [{ ...event, at: event.at - from }];
    const left = event.at + event.dur - from;
    if (left < WORTH_STRIKING) return [];
    const gain = (event.how?.gain ?? USUAL) * SOFTER;
    return [{ ...event, at: 0, dur: left, how: { ...event.how, gain } }];
  });
}
