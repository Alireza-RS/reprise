// Finding where notes begin in a sound where several things ring at once.
//
// Loudness cannot do it: a second note over a ringing first one hardly adds
// to the total. So each slice is split by frequency and compared with the one
// before, one frequency at a time. Only growth is counted, because a sound
// that fades is not a new one. The sum of all growth, slice by slice, is the
// "spectral flux", and its peaks are the starts of notes.
//
// What it misses: a pure, flute-like tone that swells in slowly. It lives in
// very few frequencies, and adds too little to the sum to stand out.
//
// Method: Bello and others (2005), A tutorial on onset detection in music
// signals, doi 10.1109/tsa.2005.851998.

import { SpectrumReader } from './spectrum';

export interface FluxOptions {
  /** Samples in a slice; a power of two. */
  size: number;
  /** Samples from the start of one slice to the start of the next. */
  hop: number;
  /**
   * How strongly quiet frequencies count beside loud ones. Strengths are
   * compared after taking log(1 + weight * strength), much as the ear does,
   * and measured against the loudest slice, so that turning the whole sound
   * up or down changes nothing.
   */
  weight: number;
}

export const FLUX_DEFAULTS: FluxOptions = { size: 1024, hop: 256, weight: 20 };

export interface FluxCurve {
  /** The middle of each slice, in seconds. */
  times: number[];
  /** How loud each slice is (root mean square). */
  loudness: number[];
  /** How much each slice adds to the one before, over all frequencies. */
  growth: number[];
}

export function spectralFlux(
  samples: ArrayLike<number>,
  sampleRate: number,
  options: Partial<FluxOptions> = {},
): FluxCurve {
  const { size, hop, weight } = { ...FLUX_DEFAULTS, ...options };
  const out: FluxCurve = { times: [], loudness: [], growth: [] };
  let loudest = 0;
  for (let from = 0; from + size <= samples.length; from += hop) {
    let energy = 0;
    for (let i = from; i < from + size; i += 1) energy += samples[i]! * samples[i]!;
    const loudness = Math.sqrt(energy / size);
    loudest = Math.max(loudest, loudness);
    out.times.push((from + size / 2) / sampleRate);
    out.loudness.push(loudness);
  }
  const scale = loudest > 0 ? weight / loudest : 0;
  const reader = new SpectrumReader(size);
  let before = new Float32Array(size / 2);
  let now = new Float32Array(size / 2);
  for (let slice = 0; slice < out.times.length; slice += 1) {
    reader.read(samples, slice * hop, now);
    let growth = 0;
    for (let k = 0; k < now.length; k += 1) {
      now[k] = Math.log1p(scale * now[k]!);
      const more = now[k]! - before[k]!;
      if (more > 0) growth += more;
    }
    // The first slice has nothing before it to have grown from.
    out.growth.push(slice === 0 ? 0 : growth / now.length);
    [before, now] = [now, before];
  }
  return out;
}

export interface PeakOptions {
  /** A peak is the highest point within this many slices on either side. */
  reach: number;
  /** Its surroundings: this many slices before it, and a third as many after. */
  around: number;
  /** How many times the average of its surroundings it must reach, */
  times: number;
  /** and how far above that. This keeps the faint stirring of a steady sound from counting. */
  above: number;
}

export const PEAK_DEFAULTS: PeakOptions = { reach: 4, around: 24, times: 1.5, above: 0.01 };

/**
 * The slices where a note starts: peaks that stand out from what surrounds
 * them. Each is measured against its own neighbourhood and not against one
 * line for the whole piece, so a busy chorus does not hide the starts in a
 * calm verse.
 */
export function pickStarts(
  growth: readonly number[],
  options: Partial<PeakOptions> = {},
): number[] {
  const { reach, around, times, above } = { ...PEAK_DEFAULTS, ...options };
  const out: number[] = [];
  for (let i = 0; i < growth.length; i += 1) {
    const here = growth[i]!;
    let highest = here > 0;
    for (
      let j = Math.max(0, i - reach);
      highest && j <= Math.min(growth.length - 1, i + reach);
      j++
    )
      if (growth[j]! > here || (growth[j]! === here && j < i)) highest = false;
    if (!highest) continue;
    const from = Math.max(0, i - around);
    const to = Math.min(growth.length, i + Math.ceil(around / 3) + 1);
    let sum = 0;
    for (let j = from; j < to; j += 1) sum += growth[j]!;
    if (here > (times * sum) / (to - from) + above) out.push(i);
  }
  return out;
}
