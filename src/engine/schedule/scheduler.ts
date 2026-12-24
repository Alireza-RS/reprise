// The review scheduler: FSRS through the ts-fsrs library, behind a small
// adapter so the rest of the app never touches the library directly.
//
// Two decisions from the plan live here:
//  1. The target is 97% recall, not the library's 90%. At 90% a new skill
//     would come back after five days; at 97% it comes back on days
//     1, 3, 7, 14, 27 and 49.
//  2. Only the first attempt at a skill on a given day is a review. Later
//     attempts that day are practice and do not move the schedule.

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
  /** Predicted chance of recall at `now`, 0..1. A card never reviewed gives 0. */
  recall(card: CardState, now: Date): number;
  /** Whether the card's next review time has come. */
  isDue(card: CardState, now: Date): boolean;
  readonly retention: number;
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
    recall(card, now) {
      if (!card.lastReviewAt) return 0;
      const elapsed = library.chrono.difference(card.lastReviewAt, now);
      const r = library.model.forgettingCurve(card, elapsed);
      return Number.isFinite(r) ? Math.min(1, Math.max(0, r)) : 0;
    },
    isDue(card, now) {
      return new Date(card.dueAt).getTime() <= now.getTime();
    },
  };
}

/**
 * The learner's day as "YYYY-MM-DD" in local time, with the day starting at
 * four in the morning unless the learner has set another hour. Stored with each
 * review so that a record made in one time zone replays the same way in another.
 */
export function learnerDay(date: Date, rolloverHour = rules().dayStartsAt): string {
  const shifted = new Date(date.getTime() - rolloverHour * 3600_000);
  const y = shifted.getFullYear();
  const m = String(shifted.getMonth() + 1).padStart(2, '0');
  const d = String(shifted.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Whole days between two learner days ("2026-12-19" to "2026-12-21" is 2). */
export function daysBetween(fromDay: string, toDay: string): number {
  const parse = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  };
  return Math.round((parse(toDay) - parse(fromDay)) / 86_400_000);
}

/**
 * The days from each review to the next, for something that is right every
 * time and a learner who practises once a day.
 */
export function waitsAhead(scheduler: Scheduler, count: number): number[] {
  const at = (day: number) => new Date(2026, 0, 1 + day, 10);
  let card = scheduler.newCard(at(0));
  let day = 0;
  return Array.from({ length: count }, () => {
    card = scheduler.review(card, 3, at(day));
    let next = day + 1;
    while (!scheduler.isDue(card, at(next))) next += 1;
    const wait = next - day;
    day = next;
    return wait;
  });
}
