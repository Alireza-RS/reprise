// The tempo ladder: a passage is learned slowly and raised in steps to the
// tempo the tune is marked at.
//
// The steps are about 70, 80, 90 and 100 per cent of the marked tempo, unless
// the learner has set another beginning or number (engine/rules), rounded to
// the numbers a metronome usually shows. A tune marked at 116 climbs 80, 92,
// 104, 116.

import { rules, type Rules } from '../rules';

export const TEMPO_MIN = 40;
export const TEMPO_MAX = 220;

export function clampTempo(bpm: number): number {
  return Math.min(TEMPO_MAX, Math.max(TEMPO_MIN, Math.round(bpm)));
}

/** The steps for a tune marked at `target` beats a minute, slowest first, ending on the target itself. */
export function tempoLadder(
  target: number,
  { firstTempo, tempoSteps }: Pick<Rules, 'firstTempo' | 'tempoSteps'> = rules(),
): number[] {
  const top = clampTempo(target);
  const out: number[] = [];
  for (let i = 0; i < tempoSteps - 1; i += 1) {
    const share = firstTempo + ((1 - firstTempo) * i) / (tempoSteps - 1);
    const step = clampTempo(Math.round((top * share) / 4) * 4);
    if (step < top && (out.length === 0 || step > out[out.length - 1]!)) out.push(step);
  }
  out.push(top);
  return out;
}

/**
 * The tempo to offer next.
 * `best` is the fastest tempo the passage has been played through at (0 if
 * never). After two misses in a row the offer drops a step, and below the
 * ladder if it has to, unless the learner has asked it not to.
 */
export function nextTempo(best: number, target: number, missesInARow = 0): number {
  const ladder = tempoLadder(target);
  const top = ladder[ladder.length - 1]!;
  let index = ladder.findIndex((step) => step > best);
  if (index < 0) index = ladder.length - 1;
  if (best >= top) index = ladder.length - 1;
  if (missesInARow >= 2 && rules().easeOff) {
    if (index > 0) index -= 1;
    else return clampTempo(Math.round((ladder[0]! * 0.85) / 4) * 4);
  }
  return ladder[index]!;
}

/** True when a tempo counts as "at the marked speed": within three per cent of it, or faster. */
export function atTarget(bpm: number, target: number): boolean {
  return bpm >= target * 0.97;
}
