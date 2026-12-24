// Pitch arithmetic. Everything the app hears stays in hertz and cents; a
// frequency is only rounded to a named note at the last moment, for display
// or for a yes/no check. That keeps notes that sit between the piano keys
// (Persian koron and sori, a singer sliding into a note) measurable.

import { rules, STANDARD_RULES } from '../rules';

/** Concert pitch: the A above middle C. The learner can set another one, for an instrument tuned to it. */
export const A4_HZ = STANDARD_RULES.a4;
/** MIDI number of that A. Middle C is 60. */
export const A4_MIDI = 69;

/** Frequency of a MIDI note number. Fractions are allowed: 60.5 is a quarter tone above middle C. */
export function midiToHz(midi: number, a4 = rules().a4): number {
  return a4 * 2 ** ((midi - A4_MIDI) / 12);
}

/** Fractional MIDI number of a frequency. 261.63 Hz gives about 60. */
export function hzToMidi(hz: number, a4 = rules().a4): number {
  return A4_MIDI + 12 * Math.log2(hz / a4);
}

/** How far `hz` is from `targetHz`, in cents. Positive means sharp. 100 cents is one semitone. */
export function centsBetween(hz: number, targetHz: number): number {
  return 1200 * Math.log2(hz / targetHz);
}

export interface NearestNote {
  /** Nearest equal-tempered MIDI note. */
  midi: number;
  /** Signed distance from that note in cents, between -50 and +50. */
  cents: number;
}

/** The nearest piano key to a frequency, and how far off it is. */
export function nearestNote(hz: number, a4 = rules().a4): NearestNote {
  const exact = hzToMidi(hz, a4);
  const midi = Math.round(exact);
  return { midi, cents: (exact - midi) * 100 };
}

/** Signed distance in cents from `hz` to a target MIDI note (which may be fractional). */
export function centsFromMidi(hz: number, targetMidi: number, a4 = rules().a4): number {
  return (hzToMidi(hz, a4) - targetMidi) * 100;
}

/** The pitch class 0..11 of a MIDI note (C = 0). */
export function pitchClass(midi: number): number {
  return ((Math.round(midi) % 12) + 12) % 12;
}

/**
 * Folds a cents value into the range (-600, 600]: the distance to the nearest
 * octave copy. Used when a singer is asked for a note name in any octave.
 */
export function foldCents(cents: number): number {
  let c = cents % 1200;
  if (c > 600) c -= 1200;
  if (c <= -600) c += 1200;
  return c;
}
