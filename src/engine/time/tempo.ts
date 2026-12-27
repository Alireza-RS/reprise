// The tempo ladder: a passage is learned slowly and raised in steps to the
// tempo the tune is marked at.
//
// The steps are about 70, 80, 90 and 100 per cent of the marked tempo, unless
// the learner has set another beginning or number (engine/rules), rounded to
// the numbers a metronome usually shows. A tune marked at 116 climbs 80, 92,
// 104, 116.
//
// A metronome goes no slower than 40. Music does: an adagio may stand at 24, and
// whoever learns it begins slower still. So a passage has bounds of its own.

import { rules, type Rules } from '../rules';

export const TEMPO_MIN = 40;
export const TEMPO_MAX = 220;

/** A speed that the metronome has. */
export function clampTempo(bpm: number): number {
  return Math.min(TEMPO_MAX, Math.max(TEMPO_MIN, Math.round(bpm)));
}

const SLOWEST = 4;

/** The speed a passage is marked at, in whole beats a minute, however slow that is. */
export function markedTempo(bpm: number): number {
  return Math.min(TEMPO_MAX, Math.max(SLOWEST, Math.round(bpm)));
}

/** By how much a passage gets faster or slower at a time: less where it is slow. */
export function tempoStep(target: number): number {
  if (target >= TEMPO_MIN) return 4;
  return target >= 20 ? 2 : 1;
}

/** A speed that a passage marked at `target` can be practised at: from two fifths of it upwards, or from the slowest a metronome has if that is less. */
export function practiceTempo(bpm: number, target: number): number {
  const slowest = Math.max(SLOWEST, Math.min(TEMPO_MIN, Math.floor(target * 0.4)));
  return Math.min(TEMPO_MAX, Math.max(slowest, Math.round(bpm)));
}

/** The nearest of the round numbers. */
function near(bpm: number, target: number): number {
  const by = tempoStep(target);
  return practiceTempo(Math.round(bpm / by) * by, target);
}

/** The steps for a tune marked at `target` beats a minute, slowest first, ending on the target itself. */
export function tempoLadder(
  target: number,
  { firstTempo, tempoSteps }: Pick<Rules, 'firstTempo' | 'tempoSteps'> = rules(),
): number[] {
  const top = markedTempo(target);
  const out: number[] = [];
  for (let i = 0; i < tempoSteps - 1; i += 1) {
    const share = firstTempo + ((1 - firstTempo) * i) / (tempoSteps - 1);
    const step = near(top * share, top);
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
    else return near(ladder[0]! * 0.85, top);
  }
  return ladder[index]!;
}

/** True when a tempo counts as "at the marked speed": within three per cent of it, or faster. */
export function atTarget(bpm: number, target: number): boolean {
  return bpm >= target * 0.97;
}
