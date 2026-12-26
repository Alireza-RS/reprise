// Ears for the tests: what is in a recording of the loudspeakers, held against
// the notes that are printed.

import { expect } from '@playwright/test';
import { TICKS_PER_QUARTER } from '../src/engine/score/score';
import type { Recording } from './room';

export const hz = (key: number) => 440 * 2 ** ((key - 69) / 12);

/** How strong a vibration is in a stretch of a recording. */
export function levelAt(
  { rate, samples }: Recording,
  at: number,
  seconds: number,
  pitch: number,
): number {
  const first = Math.round(at * rate);
  const length = Math.round(seconds * rate);
  let [re, im] = [0, 0];
  for (let i = 0; i < length; i += 1) {
    const x = (samples[first + i] ?? 0) * (1 - Math.cos((2 * Math.PI * i) / length));
    re += x * Math.cos((2 * Math.PI * pitch * i) / rate);
    im += x * Math.sin((2 * Math.PI * pitch * i) / rate);
  }
  return (2 * Math.hypot(re, im)) / length;
}

/** How loud a stretch of a recording is, with all its vibrations. A pipe of an organ is not steady in each of them. */
export function loudAt({ rate, samples }: Recording, at: number, seconds: number): number {
  const part = samples.subarray(Math.round(at * rate), Math.round((at + seconds) * rate));
  return Math.sqrt(part.reduce((sum, x) => sum + x * x, 0) / part.length);
}

export function loudest({ samples }: Pick<Recording, 'samples'>): number {
  let peak = 0;
  for (const x of samples) peak = Math.max(peak, Math.abs(x));
  return peak;
}

/** The moments at which something is struck after a silence, in seconds from the beginning of a recording. */
export function begins({ rate, samples }: Recording): number {
  const peak = loudest({ samples });
  return samples.findIndex((x) => Math.abs(x) > 0.05 * peak) / rate;
}

/**
 * Whether every key that is printed is struck when it is due, and stands out from all that are not
 * printed there. Looks at the first `until` quarter notes. What is struck may ring on for `rings` of them.
 */
export function struckIn(
  recording: Recording,
  notes: readonly { midi: number; start: number }[],
  pace: number,
  { until, rings }: { until: number; rings: number },
): { moments: number; struck: number } {
  const zero = begins(recording);
  const from = Math.min(...notes.map(({ start }) => start));
  const quarter = (tick: number) => (tick - from) / TICKS_PER_QUARTER;
  const moments = [...new Set(notes.map(({ start }) => start))]
    .sort((a, b) => a - b)
    .filter((tick) => quarter(tick) < until);
  // Strings have tones above their own.
  const tonesOf = (some: typeof notes) =>
    new Set(some.flatMap(({ midi }) => [0, 12, 19, 24, 28, 31, 34, 36].map((up) => midi + up)));
  const level = (key: number, when: number) => levelAt(recording, when, 0.22, hz(key));
  let struck = 0;
  for (const tick of moments) {
    const at = zero + quarter(tick) * pace;
    const due = notes.filter(({ start }) => start === tick).map(({ midi }) => midi);
    const past = (longest: number) =>
      notes.filter(({ start }) => start <= tick && quarter(tick) - quarter(start) < longest);
    const tones = tonesOf(past(2 * rings));
    const already = tonesOf(past(rings).filter(({ start }) => start < tick));
    // (Further down two neighbours cannot be told apart in so short a time.)
    const others = Array.from({ length: 28 }, (_, i) => 56 + i).filter((key) => !tones.has(key));
    const most = Math.max(...others.map((key) => level(key, at + 0.05)));
    for (const key of due) {
      const now = level(key, at + 0.05) + level(key + 12, at + 0.05);
      expect(now, `${key} at ${quarter(tick)}`).toBeGreaterThan(2.5 * most);
      // Whether it is struck just then can only be told where nothing that rings already has that tone in it.
      if (already.has(key) || already.has(key + 12)) continue;
      const before = level(key, at - 0.25) + level(key + 12, at - 0.25);
      expect(now, `${key} is struck at ${quarter(tick)}`).toBeGreaterThan(3 * before);
      struck += 1;
    }
  }
  return { moments: moments.length, struck };
}
