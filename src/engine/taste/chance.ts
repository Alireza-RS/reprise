// How easily chance alone could have made what was found.
//
// With a few dozen songs almost anything looks like a pattern somewhere. The
// cure is always the same question: if the verdicts had nothing to do with the
// songs, how often would something as striking as this turn up all the same?
// For that the verdicts are dealt out again at random, many times over, and
// counted. Where the count can be worked out exactly, it is.

import { dice } from '../random';

/** So many times the verdicts are dealt out again. */
export const DEALS = 2000;

/** Places in the order of all values, the lowest first. Equal values share the middle of their places. */
function places(values: readonly number[]): number[] {
  const order = values.map((_, i) => i).sort((a, b) => values[a]! - values[b]!);
  const out = new Array<number>(values.length).fill(0);
  for (let i = 0; i < order.length;) {
    let j = i;
    while (j + 1 < order.length && values[order[j + 1]!] === values[order[i]!]) j += 1;
    for (let k = i; k <= j; k += 1) out[order[k]!] = (i + j) / 2;
    i = j + 1;
  }
  return out;
}

export interface Gap {
  /**
   * Take one from the first group and one from the second: the share of all
   * such pairs in which the first is the higher one. Equal ones count half.
   * One half says that the two groups do not differ.
   */
  higher: number;
  /** How often chance alone would part them at least as far. */
  chance: number;
}

/** Numbers that belong together, such as those of one record, some of the first group and some of the second. */
export interface Bunch {
  first: readonly number[];
  second: readonly number[];
}

/**
 * How far two groups of numbers lie apart, and how easily chance would do that.
 *
 * Songs of one record have much in common, so ten of them are not ten
 * witnesses. Whatever parts the groups is therefore split in two. What differs
 * inside a bunch is dealt out again among its own members. What differs between
 * the bunches counts as one witness each: for every one of them a coin decides
 * whether it speaks for the difference or against it.
 */
export function gapBetween(bunches: readonly Bunch[], seed = 1, deals = DEALS): Gap | null {
  const m = bunches.reduce((sum, { first }) => sum + first.length, 0);
  const n = bunches.reduce((sum, { second }) => sum + second.length, 0);
  if (m === 0 || n === 0) return null;
  const place = places(bunches.flatMap(({ first, second }) => [...first, ...second]));
  const middle = (m + n - 1) / 2;
  let next = 0;
  const parts = bunches.map(({ first, second }) => {
    const size = first.length + second.length;
    const own = place.slice(next, (next += size)).map((x) => x - middle);
    const mean = own.reduce((a, b) => a + b, 0) / Math.max(1, size);
    return {
      own: own.map((x) => x - mean),
      take: first.length,
      /** How far the whole bunch leans, times how many more of the first group it holds than its share. */
      asOne: mean * (first.length - (size * m) / (m + n)),
    };
  });
  const inside = ({ own, take }: (typeof parts)[number]) => {
    let sum = 0;
    for (let i = 0; i < take; i += 1) sum += own[i]!;
    return sum;
  };
  const won = parts.reduce((sum, part) => sum + inside(part) + part.asOne, 0);
  const roll = dice(seed);
  let asFar = 0;
  for (let deal = 0; deal < deals; deal += 1) {
    let sum = 0;
    for (const part of parts) {
      const { own, take } = part;
      for (let i = 0; i < take && take < own.length; i += 1) {
        const j = i + Math.floor(roll() * (own.length - i));
        [own[i], own[j]] = [own[j]!, own[i]!];
      }
      sum += inside(part) + (roll() < 0.5 ? part.asOne : -part.asOne);
    }
    if (Math.abs(sum) >= Math.abs(won) - 1e-9) asFar += 1;
  }
  // What was found is itself one of the ways to deal.
  return { higher: 0.5 + won / (m * n), chance: (asFar + 1) / (deals + 1) };
}

/** The logarithms of 0!, 1!, 2! and so on, as far as they have been needed. */
const factorials = [0];
function logFactorial(n: number): number {
  while (factorials.length <= n) factorials.push(factorials.at(-1)! + Math.log(factorials.length));
  return factorials[n]!;
}
const logWays = (n: number, k: number) =>
  k < 0 || k > n ? -Infinity : logFactorial(n) - logFactorial(k) - logFactorial(n - k);

/**
 * Of `all` songs `liked` are liked. A handful of `size` songs is drawn blindly:
 * how likely it is to hold no liked one, one, two, and so on.
 */
export const handful = (size: number, liked: number, all: number): number[] =>
  Array.from({ length: size + 1 }, (_, k) =>
    Math.exp(logWays(liked, k) + logWays(all - liked, size - k) - logWays(all, size)),
  );

/** A coin is thrown `throws` times: how likely no heads are, one, two, and so on. */
export const coins = (throws: number): number[] =>
  Array.from({ length: throws + 1 }, (_, k) => Math.exp(logWays(throws, k) - throws * Math.LN2));

/** How often chance does something that is at least as unusual as what happened. */
export function asUnusual(odds: readonly number[], happened: number): number {
  const limit = odds[happened]! * (1 + 1e-7);
  return Math.min(
    1,
    odds.reduce((sum, p) => (p <= limit ? sum + p : sum), 0),
  );
}
