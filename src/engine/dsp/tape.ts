// Sound that is kept for a while, so that a piece can be cut out of it later:
// at half the rate it came with and with sixteen bits to a sample. A quarter of an
// hour takes about forty megabytes.

import { Halver } from './halve';
import { headOfWave } from './wave';

const ONE_CHANNEL = { form: 1, channels: 1, bits: 16 } as const;

export class Tape {
  readonly sampleRate: number;
  private readonly halver: Halver;
  private readonly pieces: Int16Array[] = [];
  private length = 0;

  constructor(given: number) {
    this.halver = new Halver(given);
    this.sampleRate = this.halver.sampleRate;
  }

  get seconds(): number {
    return this.length / this.sampleRate;
  }

  push(sound: Float32Array): void {
    const piece = Int16Array.from(this.halver.push(sound), (x) =>
      Math.round(Math.max(-1, Math.min(1, x)) * 32_767),
    );
    this.pieces.push(piece);
    this.length += piece.length;
  }

  /** The sound between two moments as a file that any player can open (WAV). */
  cut(from: number, to: number): Blob {
    const first = Math.max(0, Math.round(from * this.sampleRate));
    const last = Math.min(this.length, Math.round(to * this.sampleRate));
    const samples = new Int16Array(Math.max(0, last - first));
    let at = 0;
    for (const piece of this.pieces) {
      const [begin, end] = [Math.max(first - at, 0), Math.min(last - at, piece.length)];
      if (begin < end) samples.set(piece.subarray(begin, end), at + begin - first);
      at += piece.length;
    }
    const head = headOfWave(ONE_CHANNEL, this.sampleRate, samples.byteLength);
    return new Blob([head, samples], { type: 'audio/wav' });
  }
}
