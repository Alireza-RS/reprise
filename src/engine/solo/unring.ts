// What a room adds to a voice, taken out again.
//
// In a room, and in most recordings, a note goes on sounding for a while after
// the voice has left it. When the voice leaps, the old note and the new one are
// in the air together, and an ear that asks how long one vibration lasts gets
// an answer that fits both: a vibration so long that a whole number of either
// goes into it. That is a note far below the two, and nobody sang it.
//
// What still rings can be foretold. In a room all sound dies away evenly: in
// every instant each frequency loses the same share of its strength. So the
// sound is cut into short slices, each is split by frequency, and for every
// frequency an account is kept. What was sung a moment ago is paid in, and what
// lies there fades. As much as the account holds is taken out of the slice, and
// what is left is what is being sung now.

import { Fourier } from '../dsp/fourier';

/** The length of a slice, in samples, and how far it is from one to the next. */
const SLICE = 512;
const HOP = SLICE / 4;
/** In a room that rings for very long a sound needs so many seconds to become a million times weaker. */
const FADES = 3.5;
/** For so long after its beginning a sound still counts as sung, in seconds. */
const FRESH = 0.03;
/** Ringing flickers: so many times as much is taken out as was foretold. */
const OVER = 1.4;
/** And so much of a frequency is left at least. */
const LEFT = 0.02;

/** Takes a sound piece by piece, and gives it back without its ringing. */
export class Unringing {
  private readonly there = new Fourier(SLICE);
  private readonly back = new Fourier(SLICE);
  private readonly window: Float32Array;
  /** What each frequency still rings with, and what was sung of it in the last few slices. */
  private readonly rings = new Float32Array(SLICE / 2 + 1);
  private readonly sung: Float32Array[];
  private turn = 0;
  /** The share of the ringing that is left after one slice, and the share of what was sung that begins to ring. */
  private readonly keeps: number;
  private readonly begins: number;
  /** The end of the sound so far, for which there was no slice yet. (The first slice begins before the sound.) */
  private waiting = new Float32Array(SLICE - HOP);
  /** Slices that lie over each other, added up as far as they go. */
  private readonly out = new Float32Array(SLICE);
  /** How many of the samples that come out lie before the sound. */
  private before = SLICE - HOP;

  constructor(sampleRate: number) {
    this.window = Float32Array.from({ length: SLICE }, (_, i) =>
      Math.sin((Math.PI * (i + 0.5)) / SLICE),
    );
    const late = Math.max(1, Math.round((FRESH * sampleRate) / HOP));
    this.keeps = 10 ** ((-6 * HOP) / sampleRate / FADES);
    this.begins = (1 - this.keeps) * this.keeps ** late;
    this.sung = Array.from({ length: late }, () => new Float32Array(SLICE / 2 + 1));
  }

  /** The next samples, and those that are ready: a slice later than they came. With `isEnd` all that are left. */
  push(samples: Float32Array, isEnd = false): Float32Array {
    const { waiting } = this;
    const all = new Float32Array(waiting.length + samples.length + (isEnd ? SLICE : 0));
    all.set(waiting);
    all.set(samples, waiting.length);
    const count = Math.max(0, Math.floor((all.length - SLICE) / HOP) + 1);
    const done = new Float32Array(count * HOP);
    for (let k = 0; k < count; k += 1) {
      this.slice(all.subarray(k * HOP, k * HOP + SLICE));
      done.set(this.out.subarray(0, HOP), k * HOP);
      this.out.copyWithin(0, HOP);
      this.out.fill(0, SLICE - HOP);
    }
    this.waiting = all.slice(count * HOP);
    const cut = Math.min(done.length, this.before);
    this.before -= cut;
    return done.subarray(cut);
  }

  private slice(sound: Float32Array): void {
    const { there, back, window, rings, keeps, begins, out } = this;
    for (let i = 0; i < SLICE; i += 1) {
      there.re[there.place[i]!] = sound[i]! * window[i]!;
      there.im[i] = 0;
    }
    there.run();
    const sung = this.sung[this.turn]!;
    this.turn = (this.turn + 1) % this.sung.length;
    for (let i = 0; i <= SLICE / 2; i += 1) {
      const [x, y] = [there.re[i]!, there.im[i]!];
      const power = x * x + y * y;
      const ring = keeps * rings[i]! + begins * sung[i]!;
      rings[i] = ring;
      sung[i] = Math.max(0, power - ring);
      const share = power > 0 ? Math.sqrt(Math.max(0, 1 - (OVER * ring) / power)) : 0;
      const stays = Math.max(LEFT, share);
      // The way back is the way there with one of the two numbers turned round, and with a mirror image beside each frequency.
      const at = back.place[i]!;
      back.re[at] = x * stays;
      back.im[at] = -y * stays;
      if (i > 0 && i < SLICE / 2) {
        const mirror = back.place[SLICE - i]!;
        back.re[mirror] = x * stays;
        back.im[mirror] = y * stays;
      }
    }
    back.run();
    // Four slices lie over each place, each faded in and out twice: together they are twice too loud.
    for (let i = 0; i < SLICE; i += 1) out[i] = out[i]! + (back.re[i]! * window[i]!) / (2 * SLICE);
  }
}
