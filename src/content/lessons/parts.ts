// How long a lesson takes to read, and where to pause it.
//
// A session lasts a few minutes, and most lessons are longer than the time a
// session has for one. So a lesson is read in parts: as many steps as fit
// into a little under two minutes, and at least one. The end of a lesson (the
// argument in short, saying it back, and a question) counts as one more piece.

import type { Lesson, LessonStep } from './types';

/** Slower than a story: text that explains something is read with stops. */
const WORDS_PER_MINUTE = 180;
const GUESS_SECONDS = 10;
const DEMO_SECONDS = 20;
/** Saying it back, and then one question. */
const SAY_SECONDS = 35;
const QUESTION_SECONDS = 20;

/** How much of a lesson a session takes on at once. */
export const PART_SECONDS = 110;

const reading = (texts: readonly string[]): number =>
  (texts.join(' ').split(/\s+/).filter(Boolean).length / WORDS_PER_MINUTE) * 60;

function stepSeconds(step: LessonStep): number {
  return (
    reading([step.title, ...step.text, ...(step.after ?? [])]) +
    (step.guess ? reading([step.guess.prompt]) + GUESS_SECONDS : 0) +
    (step.demo ? reading([step.hint ?? '']) + DEMO_SECONDS : 0)
  );
}

/** Seconds for every piece of a lesson: each step, and then its end. */
export function pieceSeconds(lesson: Lesson): number[] {
  const steps = lesson.steps.map(stepSeconds);
  steps[0] = (steps[0] ?? 0) + reading([lesson.opening]);
  return [...steps, reading(lesson.chain) + SAY_SECONDS + QUESTION_SECONDS];
}

/** Whole minutes for a lesson read in one go. */
export function lessonMinutes(lesson: Lesson): number {
  return Math.max(1, Math.round(pieceSeconds(lesson).reduce((a, b) => a + b, 0) / 60));
}

export interface LessonPart {
  /** How many steps will have been read after it. */
  to: number;
  /** Whether it goes to the very end, with the question. */
  ends: boolean;
  seconds: number;
}

/** The next part for someone who has read `from` steps. */
export function nextPart(lesson: Lesson, from: number, room: number = PART_SECONDS): LessonPart {
  const pieces = pieceSeconds(lesson);
  const last = pieces.length;
  let at = Math.min(Math.max(0, from), last - 1);
  let seconds = pieces[at]!;
  at += 1;
  while (at < last && seconds + pieces[at]! <= room) {
    seconds += pieces[at]!;
    at += 1;
  }
  return { to: Math.min(at, lesson.steps.length), ends: at === last, seconds: Math.round(seconds) };
}
