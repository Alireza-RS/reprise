// How high a voice is, moment by moment.
//
// A sung note is a wave that repeats. Lay the wave over itself, moved along a
// little, and compare: where it has been moved by one whole vibration the two
// fit, and the length of that move is the pitch. This is the way the ear for
// notes works too (input/ear.ts). A voice is harder than a string, for three
// reasons, and each has its answer here.
//
//  - It has breath in it. So everything above the highest sung note is taken
//    away first, and a looser fit still counts. What is left changes slowly
//    enough to be written down with a quarter of the samples.
//  - A wave that fits after one vibration also fits after two, and nearly fits
//    after a half when the mouth makes the second harmonic strong ("ee", "oo").
//    So every good fit is kept, and not only the best.
//  - But a voice cannot leap. In a hundredth of a second it moves by a fraction
//    of a semitone. So of the fits the one is right that goes on from the
//    moments before and after. Noise fits here and there, never twice in the
//    same place, and that is how it is told from a voice.
//
// Heights are piano keys with decimals: 60.5 is halfway between middle C and
// the black key above it. Nothing is rounded to a key.

import { Autocorrelator } from 'pitchy';
import { LowPass } from '../dsp/biquad';
import { hzToMidi } from '../music/pitch';

/** Everything above this is taken away before looking, in hertz: about the highest note a soprano part asks for. */
const HIGHEST = 1200;
/** The lowest pitch looked for, in hertz. */
const LOWEST = 55;
/** Samples a second that are enough for what is left. */
const ENOUGH = 11_000;
/** Samples looked at together, of those that are kept: about a twentieth of a second. */
const WINDOW = 512;
/** A fit looser than this is not kept. 1 is a perfect one. */
const LOOSEST = 0.45;
/** How many fits are kept of each moment. */
const KEPT = 5;

/** Loudness from 0 to 1: the faintest sound that is looked at, the loudest hum that may still be the room, */
const FAINTEST = 0.0012;
const LOUDEST_ROOM = 0.0024;
/** and what comes from a microphone that has not begun to listen. */
const SWITCHED_OFF = 1e-5;

/** One way to read a moment: a height, and how well the wave fits itself there. */
export interface Fit {
  midi: number;
  /** 0 to 1. */
  fit: number;
}

/** What repeats after one vibration also repeats after two, an octave lower: of fits about as good the highest is right. */
const LOWER_COSTS = 0.06;

/** How unlikely a fit is: nothing for a perfect one, and a little more for each octave further down. */
export const costOf = ({ midi, fit }: Fit): number => 1 - fit + (LOWER_COSTS * (84 - midi)) / 12;

export interface Moment {
  /** The middle of the stretch of sound that was looked at, in milliseconds. */
  ms: number;
  /** Loudness of what is left of the sound below the highest note, 0 to 1. */
  level: number;
  /** The likeliest first. None: nothing repeats. */
  fits: readonly Fit[];
}

/** A place on the line of a voice: when, how high, how loud. */
export interface VoicePoint {
  ms: number;
  midi: number;
  level: number;
}

export class VoiceEar {
  private readonly filter: LowPass;
  private readonly window = new Float32Array(WINDOW);
  private readonly matcher = Autocorrelator.forFloat32Array(WINDOW);
  private readonly overlap = new Float32Array(WINDOW);
  private readonly values = new Float32Array(WINDOW + 2);
  /** One sample in so many is kept. */
  private readonly every: number;
  private readonly rate: number;
  private readonly shortest: number;
  private readonly longest: number;
  private clean = new Float32Array(512);
  /** The quietest it has been lately: what the room sounds like when nobody sings. */
  private hush = LOUDEST_ROOM;

  constructor(sampleRate: number) {
    this.filter = new LowPass(sampleRate, HIGHEST, 4);
    // A power of two, so that every block holds a whole number of the samples kept.
    this.every = 2 ** Math.max(0, Math.floor(Math.log2(sampleRate / ENOUGH)));
    this.rate = sampleRate / this.every;
    this.shortest = Math.floor(this.rate / (HIGHEST * 1.06));
    this.longest = Math.ceil(this.rate / LOWEST);
  }

  /** Takes the next samples (a few hundred), which ended at `endMs`. Blocks must come in order and without gaps. */
  hear(samples: Float32Array, endMs: number): Moment {
    if (this.clean.length !== samples.length) this.clean = new Float32Array(samples.length);
    const clean = this.filter.process(samples, this.clean);
    const { window, every } = this;
    const kept = Math.floor(clean.length / every);
    window.copyWithin(0, kept);
    for (let i = 1; i <= kept; i += 1)
      window[WINDOW - i] = clean[clean.length - 1 - (i - 1) * every]!;
    let energy = 0;
    for (const x of clean) energy += x * x;
    const level = Math.sqrt(energy / clean.length);
    // It is learned in the first quiet moment, and forgotten so slowly that a held note never becomes the room.
    if (level > SWITCHED_OFF) this.hush = Math.min(level, this.hush * 1.0007, LOUDEST_ROOM);
    const isSound = level >= Math.max(FAINTEST, this.hush * 2.5);
    return {
      ms: endMs - (WINDOW / this.rate / 2) * 1000,
      level,
      fits: isSound ? this.fits() : [],
    };
  }

  /** Every length by which the wave can be moved so that it fits itself again. */
  private fits(): Fit[] {
    const { window, overlap, shortest, longest } = this;
    this.matcher.autocorrelate(window, overlap);
    const found: { at: number; fit: number }[] = [];
    /** Twice the energy of the two parts that lie over each other. */
    let both = 2 * overlap[0]!;
    if (both <= 0) return [];
    const values = this.values;
    for (let lag = 0; lag <= longest + 1; lag += 1) {
      values[lag] = both > 0 ? (2 * overlap[lag]!) / both : 0;
      both -= window[lag]! ** 2 + window[WINDOW - 1 - lag]! ** 2;
    }
    let isPast = false;
    let best = -1;
    for (let lag = 1; lag <= longest; lag += 1) {
      const value = values[lag]!;
      // The hill around no move at all is no fit: it ends where the value first falls below zero.
      if (value < 0) {
        isPast = true;
        if (best > 0) found.push(this.peak(best));
        best = -1;
      } else if (isPast && lag >= shortest) {
        const isTop = value >= values[lag - 1]! && value >= values[lag + 1]!;
        if (isTop && value >= LOOSEST && (best < 0 || value > values[best]!)) best = lag;
      }
    }
    if (best > 0) found.push(this.peak(best));
    return found
      .map(({ at, fit }) => ({ midi: hzToMidi(this.rate / at), fit: Math.min(1, fit) }))
      .sort((a, b) => costOf(a) - costOf(b))
      .slice(0, KEPT);
  }

  /** The top of a hill lies between the samples: it is found from the three highest. */
  private peak(lag: number): { at: number; fit: number } {
    const [a, b, c] = [this.values[lag - 1]!, this.values[lag]!, this.values[lag + 1]!];
    const bend = a - 2 * b + c;
    const shift = bend < 0 ? (a - c) / (2 * bend) : 0;
    return { at: lag + shift, fit: b - ((a - c) * shift) / 4 };
  }
}
