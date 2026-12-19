// Knowledge tracing: a running estimate of how likely it is that a skill is
// really known, updated after every answer with Bayes' rule.
//
// Each skill carries four numbers: the chance it is already known, the chance
// that one practice teaches it (learn), the chance of an error despite
// knowing it (slip), and the chance of a right answer without knowing it
// (guess). After Corbett and Anderson (1995).

export interface BktParams {
  /** Chance of a right answer without knowing the skill. */
  guess: number;
  /** Chance of a wrong answer despite knowing it. */
  slip: number;
  /** Chance that one practice turns "not known" into "known". */
  learn: number;
}

/** Starting belief for a skill never seen before. */
export const BKT_PRIOR = 0.3;

export const BKT_DEFAULT: BktParams = { guess: 0.25, slip: 0.1, learn: 0.1 };

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** The belief after seeing one answer, before any learning is added. */
export function bktPosterior(pKnow: number, correct: boolean, params: BktParams): number {
  const p = clamp01(pKnow);
  if (correct) {
    const knew = p * (1 - params.slip);
    const guessed = (1 - p) * params.guess;
    return knew + guessed === 0 ? p : knew / (knew + guessed);
  }
  const slipped = p * params.slip;
  const didNotKnow = (1 - p) * (1 - params.guess);
  return slipped + didNotKnow === 0 ? p : slipped / (slipped + didNotKnow);
}

/** One full update: read the answer, then add the chance that this practice taught the skill. */
export function bktUpdate(
  pKnow: number,
  correct: boolean,
  params: BktParams = BKT_DEFAULT,
): number {
  const posterior = bktPosterior(pKnow, correct, params);
  return clamp01(posterior + (1 - posterior) * params.learn);
}

/** The chance the next answer will be right, given the current belief. */
export function bktPredictCorrect(pKnow: number, params: BktParams = BKT_DEFAULT): number {
  const p = clamp01(pKnow);
  return p * (1 - params.slip) + (1 - p) * params.guess;
}

/** Guess rate for a question with a number of equally likely answers. */
export function guessForOptions(options: number): number {
  return options <= 1 ? 0.5 : 1 / options;
}

/** Below this belief, after two misses in a row, the app looks for the gap underneath. */
export const GAP_THRESHOLD = 0.5;
/** At or above this belief a skill counts as known for unlocking what rests on it. */
export const KNOWN_THRESHOLD = 0.8;
