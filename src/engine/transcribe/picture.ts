// A picture of sound: time from left to right, pitch from low to high, and
// how strong each pitch is at each moment.
//
// Each row of the picture belongs to one pitch, and neighbouring rows are a
// third of a semitone apart. A row is made by laying a short piece of a pure
// vibration of that pitch over the sound, moment after moment, and asking how
// well the two agree. A low note vibrates slowly, so its piece has to be
// longer to hold as many vibrations: every row looks at the same number of
// vibrations, not at the same length of time. (This is the "constant-Q
// transform": Brown 1991.)
//
// The low rows need long pieces, and long pieces are slow to compare. So the
// rows of the highest octave are made first; then every second sample of the
// sound is left out, which makes everything sound an octave higher and twice
// as fast, and the very same pieces read the octave below. That is done until
// the lowest row is reached. (Schörkhuber and Klapuri 2010.)
//
// The numbers here (sizes, windows, what happens at the edges) are those of
// Spotify's Basic Pitch, whose small network was trained on exactly this
// picture; see borrowed/basic-pitch.

/** Samples in a second of the sound that is taken in. */
export const RATE = 22_050;
/** Samples from one column of the picture to the next. */
export const HOP = 256;
/** Samples that go into one picture, and the columns it has. */
export const SAMPLES = 2 * RATE - HOP;
export const COLUMNS = 172;
/** Rows in an octave, and in the whole picture. The lowest is the lowest key of a piano, 27.5 Hz. */
export const PER_OCTAVE = 36;
export const ROWS = 309;
const LOWEST_HZ = 27.5;

const OCTAVES = Math.ceil(ROWS / PER_OCTAVE);
/** So many vibrations each piece holds. */
const VIBRATIONS = 1 / (2 ** (1 / PER_OCTAVE) - 1);
/** Where the highest octave that is read begins, in hertz: its last row is the last of the picture. */
const TOP_OCTAVE_HZ = LOWEST_HZ * 2 ** ((ROWS - PER_OCTAVE) / PER_OCTAVE);
/** Samples of the longest piece, rounded up to a power of two. */
const REACH = 256;

/** The pieces of pure vibration of the highest octave: a cosine and a sine for each row, faded in and out. */
function pieces(): { from: number; cos: Float64Array; sin: Float64Array }[] {
  return Array.from({ length: PER_OCTAVE }, (_, row) => {
    const hz = TOP_OCTAVE_HZ * 2 ** (row / PER_OCTAVE);
    const length = Math.ceil((VIBRATIONS * RATE) / hz);
    const first = Math.floor(-length / 2);
    const cos = new Float64Array(length);
    const sin = new Float64Array(length);
    // A faded piece adds up to half its length. Twice over its length makes them all count the same.
    let whole = 0;
    const fade = Float64Array.from(
      { length },
      (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / length),
    );
    for (const f of fade) whole += f;
    for (let i = 0; i < length; i += 1) {
      const angle = (2 * Math.PI * hz * (first + i)) / RATE;
      cos[i] = (fade[i]! / whole) * Math.cos(angle);
      sin[i] = (fade[i]! / whole) * Math.sin(angle);
    }
    return { from: Math.ceil(REACH / 2 - length / 2) - (length % 2), cos, sin };
  });
}

/** Taps of the filter that takes out whatever is too fast once every second sample is gone. */
const TAPS = 256;

/**
 * That filter: everything below half of what the sound can hold is let
 * through and everything above is not. Only its first half, for its second
 * half is the mirror image.
 */
function halvingFilter(): Float64Array {
  const steps = TAPS;
  const edge = [0.5 / 1.001, 0.5 * 1.001] as const;
  const passes = (at: number) =>
    at <= edge[0] ? 1 : at >= edge[1] ? 0 : (edge[1] - at) / (edge[1] - edge[0]);
  return Float64Array.from({ length: TAPS / 2 }, (_, n) => {
    let sum = passes(0);
    for (let k = 1; k < steps; k += 1)
      sum += 2 * passes(k / steps) * Math.cos((Math.PI * k * (n - (TAPS - 1) / 2)) / steps);
    const fade = 0.54 - 0.46 * Math.cos((2 * Math.PI * n) / (TAPS - 1));
    return (sum / (2 * steps)) * fade;
  });
}

/** Half as many samples, and nothing in them that was not there before. */
function halved(sound: Float64Array, filter: Float64Array): Float64Array {
  const pad = TAPS / 2 - 1;
  const padded = new Float64Array(sound.length + 2 * pad);
  padded.set(sound, pad);
  const out = new Float64Array(Math.floor((padded.length - TAPS) / 2) + 1);
  for (let i = 0; i < out.length; i += 1) {
    let sum = 0;
    let left = 2 * i;
    let right = left + TAPS - 1;
    for (let n = 0; n < filter.length; n += 1, left += 1, right -= 1)
      sum += filter[n]! * (padded[left]! + padded[right]!);
    out[i] = sum;
  }
  return out;
}

/** The sound with its beginning and its end mirrored outwards, so that a piece may reach past them. */
function mirrored(sound: Float64Array, by: number): Float64Array {
  const out = new Float64Array(sound.length + 2 * by);
  out.set(sound, by);
  for (let i = 1; i <= by; i += 1) {
    out[by - i] = sound[i]!;
    out[by + sound.length - 1 + i] = sound[sound.length - 1 - i]!;
  }
  return out;
}

export class PictureMaker {
  private readonly pieces = pieces();
  private readonly filter = halvingFilter();
  /** Low rows look at longer stretches; the root of the length keeps a steady sound from fading downwards. */
  private readonly weights = Float64Array.from({ length: ROWS }, (_, row) =>
    Math.sqrt(Math.ceil((VIBRATIONS * RATE) / (LOWEST_HZ * 2 ** (row / PER_OCTAVE)))),
  );

  /**
   * The picture of one stretch of sound, column by column, `ROWS` numbers
   * each. 0 is the faintest thing in it and 1 the strongest, with equal steps
   * between them in decibels, the way loudness is heard.
   */
  make(sound: Float32Array): Float32Array {
    const out = new Float32Array(COLUMNS * ROWS);
    let now: Float64Array = Float64Array.from({ length: SAMPLES }, (_, i) => sound[i] ?? 0);
    let hop = HOP;
    for (let octave = 0; octave < OCTAVES; octave += 1) {
      if (octave > 0) {
        now = halved(now, this.filter);
        hop /= 2;
      }
      const wide = mirrored(now, REACH / 2);
      const firstRow = ROWS - PER_OCTAVE * (octave + 1);
      for (let p = Math.max(0, -firstRow); p < PER_OCTAVE; p += 1) {
        const { from, cos, sin } = this.pieces[p]!;
        const row = firstRow + p;
        const weight = this.weights[row]! ** 2;
        for (let column = 0; column < COLUMNS; column += 1) {
          const start = column * hop + from;
          let a = 0;
          let b = 0;
          for (let i = 0; i < cos.length; i += 1) {
            const s = wide[start + i]!;
            a += cos[i]! * s;
            b += sin[i]! * s;
          }
          out[column * ROWS + row] = 10 * Math.log10((a * a + b * b) * weight + 1e-10);
        }
      }
    }
    let least = Infinity;
    let most = -Infinity;
    for (const v of out) {
      if (v < least) least = v;
      if (v > most) most = v;
    }
    const range = most - least;
    for (let i = 0; i < out.length; i += 1) out[i] = range > 0 ? (out[i]! - least) / range : 0;
    return out;
  }
}
