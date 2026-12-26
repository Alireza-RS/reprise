// Made-up guitar sound for the tests: plucked strings by the Karplus-Strong
// method. The shape that a finger leaves in a string goes round a delay that
// is as long as one wave of the note, and each time round it loses a little,
// the high waves most. That is what a plucked string does: bright at first,
// then duller and softer.
//
// No real guitar is in here. What the tests prove with it is that the app's
// arithmetic is right, not that it hears a real instrument.

/** Random numbers that are the same at every run. */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PluckOptions {
  rate?: number;
  seed?: number;
  /** Seconds until the string has fallen to a thousandth. */
  ring?: number;
  /** Where along the string it is plucked, as a share of its length. */
  where?: number;
  /** How loud, from 0 to 1. */
  level?: number;
}

/** One plucked string at a pitch in hertz. */
export function pluck(hz: number, seconds: number, options: PluckOptions = {}): Float32Array {
  const { rate = 48000, seed = 1, ring = 3, where = 0.18, level = 0.3 } = options;
  const random = seeded(seed);
  const period = rate / hz;
  // The two filters in the loop hold a sound back by half a sample and by `late` samples.
  const whole = Math.floor(period - 0.6);
  const late = period - 0.5 - whole;
  const turn = (1 - late) / (1 + late);
  const keep = 0.001 ** (1 / (hz * ring));
  // What the finger leaves in the string, as the bridge feels it: wave number k is as strong as
  // sin(k * pi * where) / k, so the waves with a still point under the finger are missing. A
  // little noise on top, for the finger's own scrape.
  const line = new Float32Array(whole);
  for (let k = 1; k * hz < 5000 && k <= 24; k += 1) {
    const strength = Math.sin(k * Math.PI * where) / k;
    for (let i = 0; i < whole; i += 1)
      line[i] = line[i]! + strength * Math.sin((2 * Math.PI * k * i) / whole);
  }
  for (let i = 0; i < whole; i += 1) line[i] = line[i]! + (random() * 2 - 1) * 0.04;

  const out = new Float32Array(Math.round(seconds * rate));
  let at = 0;
  let before = 0;
  let turnedIn = 0;
  let turnedOut = 0;
  let peak = 0;
  for (let i = 0; i < out.length; i += 1) {
    const value = line[at]!;
    out[i] = value;
    peak = Math.max(peak, Math.abs(value));
    const dull = keep * 0.5 * (value + before);
    before = value;
    const turned = turn * dull + turnedIn - turn * turnedOut;
    turnedIn = dull;
    turnedOut = turned;
    line[at] = turned;
    at = (at + 1) % whole;
  }
  if (peak > 0) for (let i = 0; i < out.length; i += 1) out[i] = (out[i]! / peak) * level;
  return out;
}

export interface StrumOptions extends PluckOptions {
  /** Seconds from the first string to the last. */
  across?: number;
  /** From the highest string to the lowest. */
  isUp?: boolean;
  /** How far each string is off its note, in cents, in the order of `notes`. */
  off?: readonly number[];
}

/** Several strings one after the other: MIDI notes from the lowest string to the highest. */
export function strum(
  notes: readonly number[],
  seconds: number,
  options: StrumOptions = {},
): Float32Array {
  const { rate = 48000, across = 0.025, isUp = false, off = [], seed = 1 } = options;
  const out = new Float32Array(Math.round(seconds * rate));
  const order = isUp ? [...notes.keys()].reverse() : [...notes.keys()];
  order.forEach((index, turn) => {
    const hz = 440 * 2 ** ((notes[index]! - 69 + (off[index] ?? 0) / 100) / 12);
    const from = Math.round(((turn * across) / Math.max(1, notes.length - 1)) * rate);
    const one = pluck(hz, seconds, {
      ...options,
      seed: seed * 31 + index,
      level: (options.level ?? 0.3) / Math.sqrt(notes.length),
    });
    for (let i = 0; from + i < out.length; i += 1) out[from + i] = out[from + i]! + one[i]!;
  });
  return out;
}

/** Lays one sound over another from a moment on, in place. */
export function lay(onto: Float32Array, sound: Float32Array, atSeconds: number, rate = 48000) {
  const from = Math.round(atSeconds * rate);
  for (let i = 0; i < sound.length && from + i < onto.length; i += 1)
    onto[from + i] = onto[from + i]! + sound[i]!;
}

/** The hiss of a room, in place. */
export function hiss(onto: Float32Array, level: number, seed = 7): Float32Array {
  const random = seeded(seed);
  for (let i = 0; i < onto.length; i += 1) onto[i] = onto[i]! + (random() * 2 - 1) * level;
  return onto;
}

/**
 * Fingers sliding along a wound string on the way to the next chord: a short rush of noise
 * between about one and four thousand vibrations a second, with no note in it.
 */
export function squeak(level: number, seed = 11, rate = 48000): Float32Array {
  const random = seeded(seed);
  const n = Math.round(0.08 * rate);
  const out = new Float32Array(n);
  // The band, crudely: what a quick smoothing lets through, less what a slow one does.
  let quick = 0;
  let slow = 0;
  for (let i = 0; i < n; i += 1) {
    const white = random() * 2 - 1;
    quick += 0.45 * (white - quick);
    slow += 0.12 * (white - slow);
    out[i] = (quick - slow) * level * 3 * Math.sin((Math.PI * i) / n);
  }
  return out;
}
