// Which question of a lesson to ask next, and in what order to show its answers.

import { seedFrom, shuffled } from '../../engine/random';
import type { Asked } from '../../engine/skills/learner';

/**
 * The question to ask next, by its number. Never the one asked last, where
 * there is another: an answer that was on the screen a minute ago tests
 * nothing. Then the ones that went wrong last time, the oldest miss first,
 * and then whichever has been asked least.
 */
export function nextQuestion(
  count: number,
  asked: ReadonlyMap<number, Asked> = new Map<number, Asked>(),
): number {
  const all = Array.from({ length: count }, (_, i) => i);
  let latest = -1;
  let latestAt = -Infinity;
  for (const [number, { lastAt }] of asked)
    if (number < count && lastAt >= latestAt) [latest, latestAt] = [number, lastAt];
  const open = count > 1 ? all.filter((i) => i !== latest) : all;
  const missed = open.filter((i) => asked.get(i)?.lastCorrect === false);
  if (missed.length > 0)
    return missed.reduce((a, b) => (asked.get(b)!.lastAt < asked.get(a)!.lastAt ? b : a));
  const times = (i: number) => asked.get(i)?.times ?? 0;
  return open.reduce((a, b) => (times(b) < times(a) ? b : a), open[0] ?? 0);
}

/** The first number in an answer, or NaN: "About 52 Hz" is 52. */
const amount = (option: string) => Number(/\d+(?:\.\d+)?/.exec(option)?.[0] ?? NaN);

/** Whether answers go up in a natural order, as numbers do. Shuffling those only makes them harder to read. */
export function inNaturalOrder(question: { options: string[]; inOrder?: boolean }): boolean {
  if (question.inOrder !== undefined) return question.inOrder;
  const amounts = question.options.map(amount);
  return amounts.every((n, i) => i === 0 || n >= amounts[i - 1]!) && !Number.isNaN(amounts[0]!);
}

/**
 * The order in which the answers are shown, as numbers into the list of
 * options. It changes from one asking to the next, so that what is learned is
 * the answer and not its place, and it stays the same while one is on the screen.
 */
export function optionOrder(
  question: { options: string[]; inOrder?: boolean },
  seed: string,
): number[] {
  if (inNaturalOrder(question)) return question.options.map((_, i) => i);
  return shuffled(question.options.length, seedFrom(seed));
}
