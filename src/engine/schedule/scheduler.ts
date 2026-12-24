// The review scheduler: FSRS through the ts-fsrs library, behind a small
// adapter so the rest of the app never touches the library directly.
//
// Two decisions from the plan live here:
//  1. The target is 97% recall, not the library's 90%. At 90% a new skill
//     would come back after five days; at 97% it comes back on days
//     1, 3, 7, 14, 27 and 49.
//  2. Only the first attempt at a skill on a given day is a review. Later
//     attempts that day are practice and do not move the schedule.
//
// And one that follows from the second: waits are counted in the learner's days
// and not in hours (see waitOf), so practising earlier in the day than last time,
// or a night in which the clocks change, does not push a review to the day after.

import { DefaultScheduler, Rating } from 'ts-fsrs';
import { rules } from '../rules';

/** 1 = Again (missed), 2 = Hard (right but slow or shaky), 3 = Good. "Easy" is not used. */
export type Grade = 1 | 2 | 3;

export const DESIRED_RETENTION = 0.97;
export const FSRS_VERSION = 'FSRS-7';

/** A card as the library keeps it. Treated as opaque outside this module. */
export interface CardState {
  stability: number;
  difficulty: number;
  dueAt: Date;
  lastReviewAt: Date | null;
  reps: number;
  lapses: number;
  scheduledDays: number;
  [key: string]: unknown;
}

export interface Scheduler {
  newCard(now: Date): CardState;
  /** Applies one review and returns the new card. The input is not changed. */
  review(card: CardState, grade: Grade, now: Date): CardState;
  /**
   * Predicted chance of recall at `now`, 0..1. A card never reviewed gives 0.
   * `speed` is how many times as fast as the model expects somebody forgets (see pace.ts).
   */
  recall(card: CardState, now: Date, speed?: number): number;
  readonly retention: number;
  /** The most days between two reviews. */
  readonly longestWait: number;
}

const RATING: Record<Grade, number> = { 1: Rating.Again, 2: Rating.Hard, 3: Rating.Good };

type LibraryScheduler = {
  newCard(input: { now: Date }): CardState;
  review(input: { card: CardState; grade: number; now: Date }): { card: CardState };
  model: { forgettingCurve(card: CardState, elapsed: unknown): number };
  chrono: { difference(from: unknown, to: unknown): unknown };
};

const DAY_MS = 86_400_000;

/**
 * Builds the scheduler. Asynchronous because the library loads its model lazily.
 * `longestWait` is the most days between two reviews, however well something is known.
 */
export async function createScheduler(
  options: { retention?: number; longestWait?: number } = {},
): Promise<Scheduler> {
  const retention = options.retention ?? DESIRED_RETENTION;
  const longestWait = options.longestWait ?? Infinity;
  const library = (await DefaultScheduler({
    version: FSRS_VERSION,
    desiredRetention: retention,
    enableFuzz: false,
  } as never)) as unknown as LibraryScheduler;

  return {
    retention,
    longestWait,
    newCard(now) {
      // The library gives each card a random id. The app keys cards by skill,
      // and a fixed value keeps a replayed log identical every time.
      return { ...library.newCard({ now }), cardId: 'card' };
    },
    review(card, grade, now) {
      const next = library.review({ card, grade: RATING[grade], now }).card;
      const latest = now.getTime() + longestWait * DAY_MS;
      if (new Date(next.dueAt).getTime() <= latest) return next;
      return { ...next, dueAt: new Date(latest), scheduledDays: longestWait };
    },
    recall(card, now, speed = 1) {
      if (!card.lastReviewAt) return 0;
      const last = new Date(card.lastReviewAt).getTime();
      const as = new Date(last + (now.getTime() - last) * speed);
      const elapsed = library.chrono.difference(card.lastReviewAt, as);
      const r = library.model.forgettingCurve(card, elapsed);
      return Number.isFinite(r) ? Math.min(1, Math.max(0, r)) : 0;
    },
  };
}

/**
 * How many of the learner's days after its last review a card comes back: at
 * least one. The library names a moment, such as 6.9 days from now, and nobody
 * practises at the same minute every day. So the wait is rounded up to whole
 * days, and what falls due on a day may be asked for during all of that day.
 * Somebody who forgets `speed` times as fast as the model expects waits that
 * much less.
 */
export function waitOf(card: CardState, speed = 1): number {
  if (!card.lastReviewAt) return 1;
  const wait = new Date(card.dueAt).getTime() - new Date(card.lastReviewAt).getTime();
  return Math.max(1, Math.ceil(wait / speed / DAY_MS));
}

/**
 * The learner's day as "YYYY-MM-DD" in local time, with the day starting at
 * four in the morning unless the learner has set another hour. Stored with each
 * review so that a record made in one time zone replays the same way in another.
 */
export function learnerDay(date: Date, dayStartsAt = rules().dayStartsAt): string {
  const at = new Date(date.getTime());
  // By the clock on the wall, which on two nights of the year is not the same as by hours passed.
  if (at.getHours() < dayStartsAt) at.setDate(at.getDate() - 1);
  const y = at.getFullYear();
  const m = String(at.getMonth() + 1).padStart(2, '0');
  const d = String(at.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** The moment a learner day starts. */
export function startOfDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, rules().dayStartsAt);
}

/** The learner day a number of days after another: "2026-12-31" and 1 give "2027-01-01". */
export function dayAfter(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + days)).toISOString().slice(0, 10);
}

/** Whole days between two learner days ("2026-12-19" to "2026-12-21" is 2). */
export function daysBetween(fromDay: string, toDay: string): number {
  const parse = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  };
  return Math.round((parse(toDay) - parse(fromDay)) / DAY_MS);
}

/**
 * The days from each review to the next, for something that is right every
 * time and a learner who practises once a day and forgets at some speed.
 */
export function waitsAhead(scheduler: Scheduler, count: number, speed = 1): number[] {
  let now = new Date(Date.UTC(2026, 0, 1));
  let card = scheduler.newCard(now);
  return Array.from({ length: count }, () => {
    card = scheduler.review(card, 3, now);
    const wait = Math.min(waitOf(card, speed), scheduler.longestWait);
    now = new Date(now.getTime() + wait * DAY_MS);
    return wait;
  });
}
