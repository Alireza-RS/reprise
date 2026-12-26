// A low-pass filter: it lets slow vibrations through and holds fast ones back.
//
// The app listens for notes and taps below about 2000 vibrations a second,
// and makes its own metronome click above 3000. Putting this filter in front
// of the listening code means the app does not mistake its own click, picked
// up by the microphone, for something the learner did.
//
// The filter is three standard two-pole sections in a row (a sixth-order
// Butterworth design): flat below the cutoff, falling by 36 decibels for
// every doubling of frequency above it. The section formulas are the widely
// used ones from Robert Bristow-Johnson's "Audio EQ Cookbook". Its counterpart
// holds slow vibrations back and lets fast ones through.

interface Section {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
  z1: number;
  z2: number;
}

/** Sharpness of each two-pole section for a Butterworth filter of a given order. */
function butterworthQs(order: number): number[] {
  const qs: number[] = [];
  for (let k = 0; k < order / 2; k += 1) {
    qs.push(1 / (2 * Math.cos(((2 * k + 1) * Math.PI) / (2 * order))));
  }
  return qs;
}

export class LowPass {
  private readonly sections: Section[];

  constructor(
    readonly sampleRate: number,
    readonly cutoffHz: number,
    readonly order: 2 | 4 | 6 = 6,
    lets: 'low' | 'high' = 'low',
  ) {
    const w0 = (2 * Math.PI * cutoffHz) / sampleRate;
    const cos = Math.cos(w0);
    const sin = Math.sin(w0);
    // What the two kinds differ in: which end of the scale the three samples add up to.
    const side = lets === 'low' ? 1 - cos : 1 + cos;
    this.sections = butterworthQs(order).map((q) => {
      const alpha = sin / (2 * q);
      const a0 = 1 + alpha;
      return {
        b0: side / 2 / a0,
        b1: (lets === 'low' ? side : -side) / a0,
        b2: side / 2 / a0,
        a1: (-2 * cos) / a0,
        a2: (1 - alpha) / a0,
        z1: 0,
        z2: 0,
      };
    });
  }

  reset(): void {
    for (const s of this.sections) {
      s.z1 = 0;
      s.z2 = 0;
    }
  }

  /** Filters a block. The filter remembers where it was, so blocks can be fed one after another. */
  process(
    input: ArrayLike<number>,
    out: Float32Array = new Float32Array(input.length),
  ): Float32Array {
    for (let i = 0; i < input.length; i += 1) {
      let x = input[i]!;
      for (const s of this.sections) {
        const y = s.b0 * x + s.z1;
        s.z1 = s.b1 * x - s.a1 * y + s.z2;
        s.z2 = s.b2 * x - s.a2 * y;
        x = y;
      }
      out[i] = x;
    }
    return out;
  }

  /** How much of a steady tone at a frequency gets through, as a ratio of amplitudes (1 is all of it). */
  gainAt(hz: number): number {
    const w = (2 * Math.PI * hz) / this.sampleRate;
    let gain = 1;
    for (const s of this.sections) {
      const numRe = s.b0 + s.b1 * Math.cos(w) + s.b2 * Math.cos(2 * w);
      const numIm = -(s.b1 * Math.sin(w) + s.b2 * Math.sin(2 * w));
      const denRe = 1 + s.a1 * Math.cos(w) + s.a2 * Math.cos(2 * w);
      const denIm = -(s.a1 * Math.sin(w) + s.a2 * Math.sin(2 * w));
      gain *= Math.hypot(numRe, numIm) / Math.hypot(denRe, denIm);
    }
    return gain;
  }
}

/** Lets fast vibrations through and holds slow ones back. */
export class HighPass extends LowPass {
  constructor(sampleRate: number, cutoffHz: number, order: 2 | 4 | 6 = 6) {
    super(sampleRate, cutoffHz, order, 'high');
  }
}

/**
 * Energy of a block at one frequency (the Goertzel method): how strongly the
 * block vibrates at exactly that rate, whatever else is in it. Returns the
 * amplitude a steady sine of that frequency would need to give this reading.
 */
export function toneLevel(samples: ArrayLike<number>, hz: number, sampleRate: number): number {
  const n = samples.length;
  if (n === 0) return 0;
  const w = (2 * Math.PI * hz) / sampleRate;
  const coeff = 2 * Math.cos(w);
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < n; i += 1) {
    const s0 = samples[i]! + coeff * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  const power = s1 * s1 + s2 * s2 - coeff * s1 * s2;
  return (2 * Math.sqrt(Math.max(0, power))) / n;
}
