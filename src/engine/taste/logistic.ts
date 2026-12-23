// The simplest honest model of a yes-or-no verdict: a few numbers about a
// thing, a weight for each, their sum, and that sum squeezed into a chance
// between 0 and 1 (logistic regression).
//
// Fitting finds the weights under which the verdicts it is shown are least
// surprising. A small pull towards zero (the ridge) keeps the weights finite
// when the verdicts can be matched perfectly, which with many numbers and few
// verdicts they nearly always can. That is also why a fit says nothing by how
// well it matches what it was shown.

export interface TasteModel {
  bias: number;
  weights: number[];
}

/** Squeezes any sum into a chance: 0 gives one half, 2 gives 88 percent, -2 gives 12. */
export function chanceOf(sum: number): number {
  return 1 / (1 + Math.exp(-sum));
}

export function predict(model: TasteModel, row: readonly number[]): number {
  let sum = model.bias;
  for (let i = 0; i < model.weights.length; i += 1) sum += model.weights[i]! * row[i]!;
  return chanceOf(sum);
}

/** Solves a square system of equations in place (elimination, largest pivot first). */
function solve(a: number[][], b: number[]): number[] {
  const n = b.length;
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < n; r += 1)
      if (Math.abs(a[r]![col]!) > Math.abs(a[pivot]![col]!)) pivot = r;
    [a[col], a[pivot]] = [a[pivot]!, a[col]!];
    [b[col], b[pivot]] = [b[pivot]!, b[col]!];
    const p = a[col]![col]!;
    if (p === 0) continue;
    for (let r = col + 1; r < n; r += 1) {
      const f = a[r]![col]! / p;
      if (f === 0) continue;
      for (let c = col; c < n; c += 1) a[r]![c]! -= f * a[col]![c]!;
      b[r]! -= f * b[col]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r -= 1) {
    let sum = b[r]!;
    for (let c = r + 1; c < n; c += 1) sum -= a[r]![c]! * x[c]!;
    x[r] = a[r]![r]! === 0 ? 0 : sum / a[r]![r]!;
  }
  return x;
}

export interface FitOptions {
  /** How strongly the weights are pulled towards zero. The bias is left alone. */
  ridge: number;
  /** Rounds of improvement at most. Each lands much closer than the last; about ten are enough. */
  rounds: number;
}

/** Fits a model to rows of numbers and the verdict on each. */
export function fitTaste(
  rows: readonly (readonly number[])[],
  liked: readonly boolean[],
  options: Partial<FitOptions> = {},
): TasteModel {
  const { ridge = 1, rounds = 30 } = options;
  const width = rows[0]?.length ?? 0;
  const n = width + 1;
  let beta = new Array<number>(n).fill(0);
  for (let round = 0; round < rounds; round += 1) {
    // Newton's method: the slope of the surprise, and how fast that slope itself changes.
    const slope = new Array<number>(n).fill(0);
    const bend = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    rows.forEach((row, i) => {
      const x = [1, ...row];
      const p = chanceOf(x.reduce((s, v, j) => s + v * beta[j]!, 0));
      const miss = (liked[i] ? 1 : 0) - p;
      const w = Math.max(p * (1 - p), 1e-9);
      for (let j = 0; j < n; j += 1) {
        slope[j]! += miss * x[j]!;
        for (let k = 0; k < n; k += 1) bend[j]![k]! += w * x[j]! * x[k]!;
      }
    });
    for (let j = 1; j < n; j += 1) {
      slope[j]! -= ridge * beta[j]!;
      bend[j]![j]! += ridge;
    }
    bend[0]![0]! += 1e-6;
    const step = solve(bend, slope);
    // A step too far can overshoot when the verdicts are matched perfectly: walk at most this much.
    const longest = Math.max(...step.map(Math.abs), 0);
    const scale = longest > 4 ? 4 / longest : 1;
    beta = beta.map((b, j) => b + scale * step[j]!);
    if (longest < 1e-6) break;
  }
  return { bias: beta[0]!, weights: beta.slice(1) };
}

/** The share of verdicts a model gets right. */
export function shareRight(
  model: TasteModel,
  rows: readonly (readonly number[])[],
  liked: readonly boolean[],
): number {
  if (rows.length === 0) return 0;
  let right = 0;
  rows.forEach((row, i) => {
    if (predict(model, row) >= 0.5 === liked[i]) right += 1;
  });
  return right / rows.length;
}
