// The fast Fourier transform: a slice of sound is compared with a ladder of
// pure vibrations, and how much of each is in it is read off.
//
// Each comparison gives two numbers, the strength of the vibration in step
// with the middle of the ladder and a quarter turn beside it. With both of
// them the slice can be put together again, by the same way back.

export class Fourier {
  /** What goes in, in the order of `place`, and what comes out, in the order of the frequencies. */
  readonly re: Float32Array;
  readonly im: Float32Array;
  /** Where each value of the slice has to be put. */
  readonly place: Uint32Array;
  private readonly cos: Float32Array;
  private readonly sin: Float32Array;

  /** `size` is the number of samples in a slice and must be a power of two. */
  constructor(readonly size: number) {
    if (size < 4 || (size & (size - 1)) !== 0)
      throw new Error(`The length of a slice must be a power of two, not ${size}`);
    this.re = new Float32Array(size);
    this.im = new Float32Array(size);
    this.place = new Uint32Array(size);
    this.cos = new Float32Array(size / 2);
    this.sin = new Float32Array(size / 2);
    const bits = Math.log2(size);
    for (let i = 0; i < size; i += 1) {
      let r = 0;
      for (let b = 0; b < bits; b += 1) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
      this.place[i] = r;
    }
    for (let i = 0; i < size / 2; i += 1) {
      this.cos[i] = Math.cos((2 * Math.PI * i) / size);
      this.sin[i] = Math.sin((2 * Math.PI * i) / size);
    }
  }

  /** Turns what lies in `re` and `im` into frequencies. */
  run(): void {
    const { size, re, im, cos, sin } = this;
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
  }
}
