// Judges two hands: which of the written notes were there, when, and whether
// the hands came down together.
//
// Each hand has to pass by itself. Counted in one pile, a quick tune would hide
// a left hand that is hardly there. And beside right and wrong there is one
// thing that only two hands can show: how far apart they land where they are
// meant to land together. The usual distance is a habit, like speaking with an
// accent, and nobody notices their own.

import type { Grade } from '../schedule/scheduler';
import { isLittleBefore } from '../score/little';
import { gradeRun } from '../session/grade';
import { isLoose, median, robustSpread, windowFor } from '../time/match';
import { SIDES, type HandNote, type Moment, type Side } from './meet';

export interface HandsEvent {
  /** Milliseconds from the first bar line, with the usual lateness of the input taken off. */
  ms: number;
  midi: number;
}

export interface Mark {
  moment: number;
  note: HandNote;
  outcome: 'right' | 'wrong' | 'missed';
  /** Milliseconds early (negative) or late. */
  error?: number;
  /** What was played in its place. */
  got?: number;
}

export interface HandsJudgement {
  windowMs: number;
  /** One for each written note, in the order of the moments. */
  marks: Mark[];
  /** Keys that belong to no note, and the hand that was nearest to them. */
  extras: (HandsEvent & { side: Side })[];
  hands: Record<Side, { wrong: number; total: number }>;
  /** How far the notes scatter around their own middle, both hands together. */
  spread: number | null;
  /** Where both are to come together: so much later the left hand came each time, in milliseconds. */
  gaps: number[];
  /** The middle of these, or null where there are too few to speak of a habit. */
  apart: number | null;
}

/** Fewer places than this where the hands meet say nothing about a habit. */
const ENOUGH = 3;
/** A key this close behind a right one, in milliseconds, belongs to the same press: an effect of the keyboard. */
const COMPANION = 50;

export function judgeHands(
  moments: readonly Moment[],
  events: readonly HandsEvent[],
  lengthMs: number,
): HandsJudgement {
  const windowMs = windowFor(moments);
  const marks: Mark[] = moments.flatMap(({ notes }, moment) =>
    notes.map((note) => ({ moment, note, outcome: 'missed' as const })),
  );
  const msOf = (mark: Mark) => moments[mark.moment]!.ms;
  const free = new Set(events);

  /** Joins notes with keys, those that are closest to each other first. */
  const join = (
    fits: (mark: Mark, event: HandsEvent) => boolean,
    cost: (mark: Mark, event: HandsEvent) => number,
    tell: (mark: Mark, event: HandsEvent) => void,
  ) => {
    const pairs = marks
      .filter(({ outcome }) => outcome === 'missed')
      .flatMap((mark) =>
        [...free]
          .filter((event) => Math.abs(event.ms - msOf(mark)) <= windowMs && fits(mark, event))
          .map((event) => ({ mark, event, cost: cost(mark, event) })),
      )
      .sort((a, b) => a.cost - b.cost);
    for (const { mark, event } of pairs) {
      if (mark.outcome !== 'missed' || !free.has(event)) continue;
      free.delete(event);
      mark.error = event.ms - msOf(mark);
      tell(mark, event);
    }
  };
  join(
    ({ note }, { midi }) => note.midi === midi,
    (mark, { ms }) => Math.abs(ms - msOf(mark)),
    (mark) => (mark.outcome = 'right'),
  );
  const adorned = marks.map((mark) => ({ ms: msOf(mark), little: mark.note.little }));
  for (const event of [...free]) if (isLittleBefore(event, adorned)) free.delete(event);
  // What is left over in the place of a missing note was meant to be that note.
  const hits = marks.filter(({ outcome }) => outcome === 'right');
  for (const event of [...free])
    if (hits.some((mark) => Math.abs(msOf(mark) + mark.error! - event.ms) <= COMPANION))
      if (
        !marks.some(
          (mark) => mark.outcome === 'missed' && Math.abs(msOf(mark) - event.ms) <= windowMs,
        )
      )
        free.delete(event);
  join(
    ({ note }, { midi }) => Math.abs(note.midi - midi) <= 12,
    ({ note }, { midi }) => Math.abs(note.midi - midi),
    (mark, { midi }) => {
      mark.outcome = 'wrong';
      mark.got = midi;
    },
  );

  // The hand that was nearer: each of them is where it last had, or next has, something to play.
  const nearest = (midi: number, ms: number): Side => {
    const where = SIDES.map((side) => {
      const mine = marks.filter(({ note }) => note.side === side);
      const soonest = Math.min(...mine.map((mark) => Math.abs(msOf(mark) - ms)));
      const there = mine.filter((mark) => Math.abs(msOf(mark) - ms) === soonest);
      return Math.min(...there.map(({ note }) => Math.abs(note.midi - midi)));
    });
    return SIDES[where[0]! <= where[1]! ? 0 : 1]!;
  };
  const extras = [...free]
    .filter(({ ms }) => marks.length > 0 && ms >= -windowMs && ms <= lengthMs)
    .map((event) => ({ ...event, side: nearest(event.midi, event.ms) }));

  const right = marks.filter(({ outcome }) => outcome === 'right');
  const errors = right.map(({ error }) => error!);
  const gaps = moments.flatMap(({ turn }, moment) => {
    if (turn !== 'both') return [];
    const of = SIDES.map((side) =>
      right.filter((mark) => mark.moment === moment && mark.note.side === side),
    );
    const [upper, lower] = of.map((some) =>
      some.length > 0 ? median(some.map(({ error }) => error!)) : null,
    );
    return upper === null || lower === null ? [] : [lower! - upper!];
  });
  const of = (side: Side) => {
    const mine = marks.filter(({ note }) => note.side === side);
    const wrong =
      mine.filter(({ outcome }) => outcome !== 'right').length +
      extras.filter((extra) => extra.side === side).length;
    return { wrong, total: mine.length };
  };
  return {
    windowMs,
    marks,
    extras,
    hands: { right: of('right'), left: of('left') },
    spread: errors.length >= ENOUGH ? robustSpread(errors) : null,
    gaps,
    apart: gaps.length >= ENOUGH ? median(gaps) : null,
  };
}

/** The mark for both hands: each has to pass by itself. */
export function gradeHands({ hands, spread }: HandsJudgement): {
  correct: boolean;
  grade: Grade;
  wrong: number;
  total: number;
} {
  const some = SIDES.map((side) => hands[side]).filter(({ total }) => total > 0);
  const each = some.map(({ wrong, total }) => gradeRun(wrong, total));
  const correct = each.length > 0 && each.every((one) => one.correct);
  const least = Math.min(...each.map(({ grade }) => grade)) as Grade;
  return {
    correct,
    grade: !correct ? 1 : least === 3 && isLoose(spread) ? 2 : least,
    wrong: some.reduce((sum, { wrong }) => sum + wrong, 0),
    total: some.reduce((sum, { total }) => sum + total, 0),
  };
}
