// Tempo from taps.
//
// The beat is a steady pulse. Tap along with it and the time between taps
// is the length of one beat; sixty seconds divided by that length is the
// number of beats in a minute. The median gap is used instead of the
// average because one missed tap doubles a single gap, and a median does
// not care about one odd value.

export interface TapReading {
  /** Beats per minute from the median gap. */
  bpm: number;
  /** Median time between taps, in milliseconds. */
  gapMs: number;
  /** How many gaps the reading rests on. */
  gaps: number;
  /** Typical distance of a gap from the median, in milliseconds. */
  wobbleMs: number;
  /** True when the taps were even enough to trust the number. */
  steady: boolean;
}

/** Taps needed before a number is shown: four taps give three gaps. */
export const MIN_TAPS = 4;
/** A pause this long starts a new count. */
export const TAP_RESET_MS = 3000;
/** Only the latest gaps count, so the number follows a change of mind about the beat. */
export const MAX_GAPS = 16;

export function median(values: readonly number[]): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** The taps that belong to the current count: everything since the last long pause. */
export function currentTaps(times: readonly number[]): number[] {
  let start = 0;
  for (let i = 1; i < times.length; i += 1) {
    if (times[i]! - times[i - 1]! > TAP_RESET_MS) start = i;
  }
  return times.slice(Math.max(start, times.length - (MAX_GAPS + 1)));
}

/** Reads a tempo from tap times in milliseconds. Null until there are enough taps. */
export function tapTempo(times: readonly number[]): TapReading | null {
  const taps = currentTaps(times);
  if (taps.length < MIN_TAPS) return null;
  const gaps: number[] = [];
  for (let i = 1; i < taps.length; i += 1) gaps.push(taps[i]! - taps[i - 1]!);
  const gapMs = median(gaps);
  if (!(gapMs > 0)) return null;
  const wobbleMs = median(gaps.map((g) => Math.abs(g - gapMs)));
  return {
    bpm: 60_000 / gapMs,
    gapMs,
    gaps: gaps.length,
    wobbleMs,
    steady: wobbleMs <= gapMs * 0.08,
  };
}

export type TempoRelation = 'same' | 'double' | 'half' | 'different';

/**
 * How a second tempo relates to a first. Nothing in the sound marks which
 * pulse is "the" beat, so two honest counts of one song are often a factor
 * of two apart. "double" means `other` is about twice `mine`.
 */
export function tempoRelation(mine: number, other: number, tolerance = 0.05): TempoRelation {
  if (!(mine > 0) || !(other > 0)) return 'different';
  const near = (ratio: number, target: number) => Math.abs(ratio / target - 1) <= tolerance;
  const ratio = other / mine;
  if (near(ratio, 1)) return 'same';
  if (near(ratio, 2)) return 'double';
  if (near(ratio, 0.5)) return 'half';
  return 'different';
}

/** A plain word for a pace. The borders are rough: tempo words never had exact ones. */
export function paceWord(bpm: number): string {
  if (bpm < 66) return 'very slow';
  if (bpm < 84) return 'a slow stroll';
  if (bpm < 104) return 'walking pace';
  if (bpm < 126) return 'a brisk walk, close to a march';
  if (bpm < 152) return 'lively';
  return 'fast';
}
