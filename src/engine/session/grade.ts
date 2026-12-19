// Turns what happened in a drill into a mark for the schedule.
// 3 is Good, 2 is Hard (right, but slow or with slips), 1 is Again.

import type { Grade } from '../schedule/scheduler';

/** A slow answer with no history to compare against. */
const SLOW_WITHOUT_HISTORY_MS = 9000;

/**
 * An answer this quick is fluent whatever the learner's usual time is.
 * "Slow" is meant to catch an answer that had to be worked out (counting up
 * the lines of the staff, say). Below a couple of seconds nobody is working
 * anything out, and the differences are only how fast a finger moved.
 */
export const FLUENT_MS = 2500;

/**
 * A single answer: right and at the learner's usual speed is Good; right
 * but more than twice their own usual time is Hard; wrong is Again.
 */
export function gradeAnswer(correct: boolean, ms: number, usualMs: number | null): Grade {
  if (!correct) return 1;
  if (ms <= FLUENT_MS) return 3;
  if (usualMs !== null ? ms > 2 * usualMs : ms > SLOW_WITHOUT_HISTORY_MS) return 2;
  return 3;
}

/** Share of wrong notes or taps a run may hold and still pass. */
export const RUN_TOLERANCE = 0.15;

/** A run of notes or taps: none wrong is Good, up to about 15% wrong is Hard, more is Again. */
export function gradeRun(wrong: number, total: number): { correct: boolean; grade: Grade } {
  if (wrong <= 0) return { correct: true, grade: 3 };
  if (total > 0 && wrong / total <= RUN_TOLERANCE) return { correct: true, grade: 2 };
  return { correct: false, grade: 1 };
}
