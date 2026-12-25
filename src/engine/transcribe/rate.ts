// From the samples a microphone gives to those the network wants.
//
// A microphone is read 44,100 or 48,000 times a second, and the network was
// trained on 22,050. Taking every second or so of the samples would not do:
// whatever is faster than half the new rate would come out as a tone that was
// never there, as a wheel in a film seems to turn backwards. So each new sample
// is a mean of the old ones around it, with weights that let everything slow
// pass and stop everything fast. The weights come from a wave that fades out to
// both sides (a windowed sinc), and they are worked out beforehand for a number
// of places between two samples, for the new ones seldom fall on an old one.

import { RATE } from './picture';

/** Waves of the fading wave on each side. More of them make a sharper edge between what passes and what does not. */
const REACH = 16;
/** Places between two samples for which there are weights of their own. */
const PLACES = 64;

/** Changes the rate of a sound that arrives in pieces. */
export class Resampler {
  /** Old samples to a new one. */
  private readonly step: number;
  /** Old samples on each side that a new one looks at. */
  private readonly side: number;
  private readonly weights: Float32Array[];
  /** The last old samples, and where among them the next new one lies. */
  private kept: Float32Array;
  private at: number;

  constructor(from: number, to = RATE) {
    this.step = from / to;
    // (A sound that has room for more than there is loses nothing.)
    const slow = Math.min(1, to / from);
    this.side = Math.ceil(REACH / slow);
    this.weights = Array.from({ length: PLACES }, (_, place) => {
      const row = Float32Array.from({ length: 2 * this.side }, (_, i) => {
        const x = i - this.side + 1 - place / PLACES;
        const angle = Math.PI * x * slow;
        const wave = x === 0 ? 1 : Math.sin(angle) / angle;
        const fade = Math.abs(x) >= this.side ? 0 : 0.5 + 0.5 * Math.cos((Math.PI * x) / this.side);
        return wave * fade;
      });
      const sum = row.reduce((all, one) => all + one, 0);
      return row.map((one) => one / sum);
    });
    // Before the first sample there was silence.
    this.kept = new Float32Array(this.side);
    this.at = this.side;
  }

  /** The new samples that can be told now. */
  push(samples: Float32Array): Float32Array {
    const { side, step, weights } = this;
    const all = new Float32Array(this.kept.length + samples.length);
    all.set(this.kept);
    all.set(samples, this.kept.length);
    const count = Math.max(0, Math.ceil((all.length - side - this.at) / step));
    const out = new Float32Array(count);
    for (let n = 0; n < count; n += 1) {
      const place = this.at + n * step;
      const whole = Math.floor(place);
      const row = weights[Math.floor((place - whole) * PLACES)]!;
      let sum = 0;
      for (let i = 0; i < row.length; i += 1) sum += row[i]! * all[whole - side + 1 + i]!;
      out[n] = sum;
    }
    this.at += count * step;
    const drop = Math.max(0, Math.min(all.length, Math.floor(this.at) - side + 1));
    this.kept = all.slice(drop);
    this.at -= drop;
    return out;
  }
}
