// Half as many samples, where the fast vibrations are not wanted anyway: half
// the work for everything that follows.

import { LowPass } from './biquad';

/** Nothing above so many vibrations a second survives. */
export const HIGHEST = 10_000;

export class Halver {
  /** Samples in a second of what comes out. */
  readonly sampleRate: number;
  private readonly filter: LowPass | null;
  /** Whether the next sample is one of those left out. */
  private isOdd = false;

  constructor(given: number) {
    // Without the filter, what is too fast for the slower rate would turn into tones that never were.
    this.filter = given >= 4 * HIGHEST ? new LowPass(given, HIGHEST, 4) : null;
    this.sampleRate = this.filter ? given / 2 : given;
  }

  /** Sound that comes with few samples a second already is passed on as it is. */
  push(sound: Float32Array): Float32Array {
    if (!this.filter) return sound;
    const smooth = this.filter.process(sound);
    const from = this.isOdd ? 1 : 0;
    const out = new Float32Array(Math.max(0, Math.ceil((smooth.length - from) / 2)));
    for (let i = 0; i < out.length; i += 1) out[i] = smooth[from + 2 * i]!;
    this.isOdd = (smooth.length - from) % 2 === 1;
    return out;
  }
}
