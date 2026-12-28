// Splitting a short slice of sound by frequency, and the balance point of the
// result.
//
// Before a slice is split it is faded in and out (a Hann window), because a
// slice with cut-off ends would show frequencies that are only in the cut.

import { Fourier } from './fourier';

/** Reads the strength of every frequency in slices of one fixed length. */
export class SpectrumReader {
  private readonly window: Float32Array;
  private readonly fourier: Fourier;

  /** `size` is the number of samples in a slice and must be a power of two. */
  constructor(readonly size: number) {
    this.fourier = new Fourier(size);
    this.window = new Float32Array(size);
    for (let i = 0; i < size; i += 1)
      this.window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size);
  }

  /**
   * The strength of each frequency in the slice that starts at `from`; past
   * the end of the samples counts as silence. Entry k stands for the
   * frequency k * sampleRate / size. A steady sine of amplitude 1 whose
   * frequency is one of these reads 1.
   */
  read(
    samples: ArrayLike<number>,
    from = 0,
    out: Float32Array = new Float32Array(this.size / 2),
  ): Float32Array {
    const { size, window } = this;
    const { re, im, place } = this.fourier;
    for (let i = 0; i < size; i += 1) {
      const k = place[i]!;
      re[k] = (samples[from + i] ?? 0) * window[i]!;
      im[k] = 0;
    }
    this.fourier.run();
    // The window lets half of the sound through on average, and a sine splits its strength between
    // a frequency and its mirror image: together a factor of four over the length.
    for (let k = 0; k < size / 2; k += 1) out[k] = (Math.hypot(re[k]!, im[k]!) * 4) / size;
    return out;
  }
}

/**
 * The balance point of a mixture of frequencies: each frequency weighted by
 * its strength. Null when nothing sounds. This is the "spectral centroid",
 * and it follows how bright a sound is heard to be.
 */
export function balancePoint(
  levels: ArrayLike<number>,
  hzOf: (index: number) => number,
): number | null {
  let weighted = 0;
  let total = 0;
  for (let i = 0; i < levels.length; i += 1) {
    weighted += levels[i]! * hzOf(i);
    total += levels[i]!;
  }
  return total > 0 ? weighted / total : null;
}
