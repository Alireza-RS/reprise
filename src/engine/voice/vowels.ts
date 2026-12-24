// The sound of a sung vowel, made from what is known of its parts: folds that
// buzz, and a throat and mouth above them that let some of the buzz through
// better than the rest.

/** Where the throat and mouth ring for four vowels, in hertz: averages for men from Peterson and Barney (1952). */
export const VOWELS = {
  ee: [270, 2290, 3010],
  eh: [530, 1840, 2480],
  ah: [730, 1090, 2440],
  oo: [300, 870, 2240],
} as const;

export type Vowel = keyof typeof VOWELS;

/** How wide the three places are, in hertz. */
const RING_WIDTHS = [70, 100, 140];
/** Nothing above this is made: it adds little that is heard. */
const HIGHEST = 3600;

/** How much of a frequency a throat and mouth with these ringing places let through. */
export function vowelGain(rings: readonly number[], hz: number): number {
  return rings.reduce((gain, f, i) => {
    const width = RING_WIDTHS[i]!;
    return (gain * f * f) / Math.hypot(f * f - hz * hz, hz * width);
  }, 1);
}

/** The strength of every harmonic of a vowel sung at a pitch, the lowest first. */
export function vowelLevels(hz: number, vowel: Vowel = 'ah'): number[] {
  return Array.from(
    { length: Math.max(1, Math.floor(HIGHEST / hz)) },
    (_, i) => vowelGain(VOWELS[vowel], hz * (i + 1)) / (i + 1),
  );
}

const TABLE = 2048;

/** A vowel whose pitch may move while it sounds. Nothing in it is louder than 1. */
export function vowelSound(
  hzAt: (seconds: number) => number,
  seconds: number,
  sampleRate: number,
  vowel: Vowel = 'ah',
): Float32Array {
  // One vibration, at the strengths that belong to the pitch in the middle.
  const levels = vowelLevels(hzAt(seconds / 2), vowel);
  const wave = Float32Array.from({ length: TABLE + 1 }, (_, i) =>
    levels.reduce(
      (sum, level, k) => sum + level * Math.sin((2 * Math.PI * (k + 1) * i) / TABLE),
      0,
    ),
  );
  const peak = wave.reduce((most, x) => Math.max(most, Math.abs(x)), 1e-9);
  const out = new Float32Array(Math.round(seconds * sampleRate));
  const fade = 0.03 * sampleRate;
  let phase = 0;
  for (let n = 0; n < out.length; n += 1) {
    phase = (phase + hzAt(n / sampleRate) / sampleRate) % 1;
    const place = phase * TABLE;
    const at = Math.floor(place);
    const x = wave[at]! + (wave[at + 1]! - wave[at]!) * (place - at);
    out[n] = (x / peak) * Math.min(1, n / fade, (out.length - n) / fade);
  }
  return out;
}
