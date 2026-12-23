// Splitting a short slice of sound by frequency, and the balance point of the
// result.
//
// The splitting is the fast Fourier transform: the slice is compared with a
// ladder of pure vibrations, and the strength of each one in it is read off.
// Before that the slice is faded in and out (a Hann window), because a slice
// with cut-off ends would show frequencies that are only in the cut.

/** Reads the strength of every frequency in slices of one fixed length. */
export class SpectrumReader {
  private readonly window: Float32Array;
  private readonly cos: Float32Array;
  private readonly sin: Float32Array;
  private readonly re: Float32Array;
  private readonly im: Float32Array;
  private readonly reversed: Uint32Array;

  /** `size` is the number of samples in a slice and must be a power of two. */
  constructor(readonly size: number) {
    if (size < 4 || (size & (size - 1)) !== 0)
      throw new Error(`The length of a slice must be a power of two, not ${size}`);
    this.window = new Float32Array(size);
    this.cos = new Float32Array(size / 2);
    this.sin = new Float32Array(size / 2);
    this.re = new Float32Array(size);
    this.im = new Float32Array(size);
    this.reversed = new Uint32Array(size);
    const bits = Math.log2(size);
    for (let i = 0; i < size; i += 1) {
      this.window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size);
      let r = 0;
      for (let b = 0; b < bits; b += 1) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
      this.reversed[i] = r;
    }
    for (let i = 0; i < size / 2; i += 1) {
      this.cos[i] = Math.cos((2 * Math.PI * i) / size);
      this.sin[i] = Math.sin((2 * Math.PI * i) / size);
    }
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
    const { size, re, im, window, reversed, cos, sin } = this;
    for (let i = 0; i < size; i += 1) {
      const k = reversed[i]!;
      re[k] = (samples[from + i] ?? 0) * window[i]!;
      im[k] = 0;
    }
    for (let half = 1; half < size; half *= 2) {
      const stride = size / (2 * half);
      for (let start = 0; start < size; start += 2 * half) {
        for (let j = 0; j < half; j += 1) {
          const c = cos[j * stride]!;
          const s = sin[j * stride]!;
          const a = start + j;
          const b = a + half;
          const tr = re[b]! * c + im[b]! * s;
          const ti = im[b]! * c - re[b]! * s;
          re[b] = re[a]! - tr;
          im[b] = im[a]! - ti;
          re[a] = re[a]! + tr;
          im[a] = im[a]! + ti;
        }
      }
    }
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
