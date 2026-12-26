// Finds the moments a sound starts: a clap, a tap on the table, a plucked
// string, a struck key.
//
// A sound that starts is a sudden jump in loudness. The detector cuts the
// incoming sound into slices about a thousandth and a half of a second long,
// measures the loudness of each, and compares it with the loudness just
// before. A slice at least three times louder than the last fortieth of a
// second, and above the room's hiss, is a start. A steady sound, however
// loud, is not: its slices match what came before.
//
// Because the slices are so short, the start is placed to within a couple of
// milliseconds, far finer than the blocks the sound arrives in.

export interface OnsetOptions {
  /** Samples per slice. */
  hop: number;
  /** Loudness below which nothing counts (0..1). */
  floor: number;
  /** The same where it moves with the room: asked for every slice, and used in place of `floor`. */
  floorNow?: () => number;
  /** How many times louder than just before a slice must be. */
  rise: number;
  /** How far back "just before" reaches, in milliseconds. */
  lookbackMs: number;
  /** After a start, ignore further starts for this long, in milliseconds. */
  refractoryMs: number;
  /**
   * How to measure a slice. The default is plain loudness (root mean square).
   * Passing a single-frequency measure makes the detector listen for one
   * pitch only, which is how the loopback check finds the app's own click.
   */
  level?: (slice: Float32Array) => number;
}

export const ONSET_DEFAULTS: Omit<OnsetOptions, 'level'> = {
  hop: 64,
  floor: 0.012,
  rise: 3,
  lookbackMs: 25,
  refractoryMs: 70,
};

export interface DetectedOnset {
  /** When the sound started, in milliseconds on the caller's clock. */
  t: number;
  /** Loudness of the slice that crossed. */
  level: number;
}

function rmsOf(slice: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < slice.length; i += 1) sum += slice[i]! * slice[i]!;
  return Math.sqrt(sum / Math.max(1, slice.length));
}

export class OnsetDetector {
  private readonly options: OnsetOptions;
  private readonly history: number[] = [];
  private readonly historyLength: number;
  private readonly pending: number[] = [];
  private last = -Infinity;

  constructor(
    readonly sampleRate: number,
    options: Partial<OnsetOptions> = {},
  ) {
    this.options = { ...ONSET_DEFAULTS, ...options };
    const hopMs = (this.options.hop / sampleRate) * 1000;
    this.historyLength = Math.max(2, Math.round(this.options.lookbackMs / hopMs));
  }

  reset(): void {
    this.history.length = 0;
    this.pending.length = 0;
    this.last = -Infinity;
  }

  /**
   * Feeds a block of samples that ended at `endMs`. Returns the starts found
   * in it. Blocks must be fed in order with no gaps.
   */
  push(samples: ArrayLike<number>, endMs: number): DetectedOnset[] {
    const { hop, rise, refractoryMs } = this.options;
    const measure = this.options.level ?? rmsOf;
    const out: DetectedOnset[] = [];
    // Samples left over from the last block come first.
    const carried = this.pending.length;
    const total = carried + samples.length;
    const msPerSample = 1000 / this.sampleRate;
    const startMs = endMs - samples.length * msPerSample - carried * msPerSample;
    const slice = new Float32Array(hop);
    let position = 0;
    while (position + hop <= total) {
      for (let i = 0; i < hop; i += 1) {
        const at = position + i;
        slice[i] = at < carried ? this.pending[at]! : samples[at - carried]!;
      }
      const level = measure(slice);
      const floor = this.options.floorNow?.() ?? this.options.floor;
      const t = startMs + position * msPerSample;
      if (this.history.length >= 2) {
        let before = 0;
        for (const h of this.history) before += h;
        before /= this.history.length;
        if (
          level >= floor &&
          level >= rise * Math.max(before, floor / 4) &&
          t - this.last >= refractoryMs
        ) {
          out.push({ t, level });
          this.last = t;
        }
      }
      this.history.push(level);
      if (this.history.length > this.historyLength) this.history.shift();
      position += hop;
    }
    const rest: number[] = [];
    for (let at = position; at < total; at += 1)
      rest.push(at < carried ? this.pending[at]! : samples[at - carried]!);
    this.pending.length = 0;
    this.pending.push(...rest);
    return out;
  }
}
