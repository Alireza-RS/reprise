// A round of an ear game: a handful of questions at one level, one slip
// allowed.
//
// One question with two answers proves next to nothing: half of all guesses
// are right. Six of them with at most one slip are got through by guessing in
// about one round of nine. When a second one goes wrong the round is lost, and
// the rest of it is asked a level lower, so that it ends on something that can
// be heard.

import type { Grade } from '../schedule/scheduler';
import type { Question } from './games';

/** So many may go wrong in a round that still counts as got through. */
export const SLIPS = 1;

/** Questions in a round: more where a guess is right more often. */
export const questionsFor = (answers: number): number => (answers <= 2 ? 6 : 5);

/** How likely somebody gets through a round who only guesses. */
export function throughByLuck(answers: number, questions = questionsFor(answers)): number {
  const right = 1 / answers;
  const all = right ** questions;
  return all + questions * right ** (questions - 1) * (1 - right);
}

/** How far a skill has been taken, as the learner's record has it. */
export interface Before {
  /** The hardest level got through so far, or 0. */
  level: number;
  /** Rounds lost in a row. */
  missesInARow: number;
}

/** The levels of a game: the one that music asks for, and the last one there is. */
export interface Steps {
  needed: number;
  levels: number;
}

/**
 * The level to play next. After two lost rounds it is a step easier. `isFree`
 * says that the learner has come for this game, and not for a session in which
 * it is one of many.
 */
export function levelFor(before: Before | null, steps: Steps, isFree: boolean): number {
  const { level, missesInARow } = before ?? { level: 0, missesInARow: 0 };
  const next = Math.min(level + 1, isFree ? steps.levels : steps.needed);
  return Math.max(1, next - (missesInARow >= 2 ? 1 : 0));
}

/** A finished round as the practice log takes it. */
export interface Ended {
  correct: boolean;
  grade: Grade;
  wrong: number;
  total: number;
  level: number;
  beyond?: boolean;
}

/** What a round of so many questions comes to, and the level that is offered after it. */
export function endOfRound(
  round: { wrong: number; of: number; level: number },
  before: Before | null,
  steps: Steps,
  isFree: boolean,
): { result: Ended; next: number } {
  const { wrong, of, level } = round;
  const isLost = wrong > SLIPS;
  const isBeyond = level > steps.needed;
  // Losing at more than music asks for is not held against anybody.
  const after = {
    level: Math.max(before?.level ?? 0, isLost ? 0 : level),
    missesInARow: isLost && !isBeyond ? (before?.missesInARow ?? 0) + 1 : 0,
  };
  return {
    result: {
      correct: !isLost,
      grade: isLost ? 1 : wrong > 0 ? 2 : 3,
      wrong,
      total: of,
      level,
      ...(isBeyond ? { beyond: true } : {}),
    },
    next: levelFor(after, steps, isFree),
  };
}

export interface Asked {
  level: number;
  right: string;
  said: string;
}

/** The same answer comes at most so many times in a row: a fourth time nobody trusts their ear any more. */
const IN_A_ROW = 3;

/** What a round needs of a game: its answers, and questions that have one of them for the right one. */
export interface Asking<Q extends { right: string }> {
  answers: readonly string[];
  make: (level: number, right: string, roll: () => number) => Q;
}

export class Round<Q extends { right: string } = Question> {
  readonly asked: Asked[] = [];
  readonly of: number;
  question: Q;
  /** The level of the question in hand. */
  at: number;
  /** An answer that was missed comes back in the question after the next. */
  private readonly again: { answer: string; from: number }[] = [];

  constructor(
    private readonly game: Asking<Q>,
    /** The level that this round is about. */
    readonly level: number,
    private readonly roll: () => number,
  ) {
    this.of = questionsFor(game.answers.length);
    this.at = level;
    this.question = this.make();
  }

  private make(): Q {
    const { answers } = this.game;
    const lately = this.asked.slice(-IN_A_ROW).map((one) => one.right);
    const isStale = (answer: string) =>
      lately.length === IN_A_ROW && lately.every((one) => one === answer);
    const due = this.again.findIndex((one) => one.from <= this.asked.length);
    const back = due >= 0 ? this.again.splice(due, 1)[0]!.answer : null;
    const open = answers.filter((answer) => !isStale(answer));
    const right =
      back !== null && open.includes(back) ? back : open[Math.floor(this.roll() * open.length)]!;
    return this.game.make(this.at, right, this.roll);
  }

  get wrong(): number {
    return this.asked.filter((one) => one.said !== one.right).length;
  }

  get isLost(): boolean {
    return this.wrong > SLIPS;
  }

  get isOver(): boolean {
    return this.asked.length >= this.of;
  }

  /** Takes an answer to the question in hand and says whether it was right. */
  answer(said: string): boolean {
    const { right } = this.question;
    this.asked.push({ level: this.at, right, said });
    if (said !== right && this.game.answers.length > 2)
      this.again.push({ answer: right, from: this.asked.length + 1 });
    return said === right;
  }

  /** Goes on to the next question. */
  next(): void {
    if (this.isLost) this.at = Math.max(1, this.level - 1);
    this.question = this.make();
  }
}
