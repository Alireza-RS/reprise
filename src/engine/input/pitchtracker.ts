// Turns a stream of pitch readings from the microphone into notes.
//
// A pitch detector gives a reading every few milliseconds: a frequency and
// how clearly periodic the sound was. Readings flicker, especially at the
// start of a note. This tracker waits until the pitch has stayed within half
// a semitone, clearly, for about 80 ms before it calls it a note, and tells
// the listener again once the note has been held for about 150 ms, so that a
// wrong note is only counted when it was really played and not a flicker.
//
// Pitch stays in hertz and cents throughout; the note number is only the
// nearest key.

import { hzToMidi } from '../music/pitch';

export interface PitchFrame {
  /** Time of the reading in milliseconds, on any steady clock. */
  t: number;
  /** Detected frequency in hertz. 0 or NaN when nothing was found. */
  hz: number;
  /** How periodic the sound was, 0..1. */
  clarity: number;
  /** Loudness of the block as a root mean square, 0..1. */
  rms: number;
}

export interface TrackerOptions {
  /** Clarity a reading needs to count. */
  clarity: number;
  /** How long a pitch must hold before it is a note, in ms. */
  startMs: number;
  /** How long a note must hold before it is confirmed, in ms. */
  confirmMs: number;
  /** Below this loudness the input counts as silence. */
  silence: number;
  minHz: number;
  maxHz: number;
  /** Silence this long ends a note, in ms. */
  releaseMs: number;
}

export const TRACKER_DEFAULTS: TrackerOptions = {
  clarity: 0.9,
  startMs: 80,
  confirmMs: 150,
  silence: 0.01,
  minHz: 60,
  maxHz: 2000,
  releaseMs: 60,
};

export interface TrackedNote {
  /** "start" when the note is first recognised, "confirm" when it has been held. */
  stage: 'start' | 'confirm';
  midi: number;
  /** Distance from that key in cents, negative when flat. */
  cents: number;
  hz: number;
  /** When the note began (the first reading of the steady stretch), in ms. */
  t: number;
}

export class PitchTracker {
  private readonly options: TrackerOptions;
  private runStart = 0;
  private runSum = 0;
  private runCount = 0;
  private lastValid = -Infinity;
  private started = false;
  private confirmed = false;
  private quietest = Infinity;
  private startedAt = 0;

  constructor(options: Partial<TrackerOptions> = {}) {
    this.options = { ...TRACKER_DEFAULTS, ...options };
  }

  reset(): void {
    this.runCount = 0;
    this.runSum = 0;
    this.started = false;
    this.confirmed = false;
    this.quietest = Infinity;
    this.lastValid = -Infinity;
  }

  /** The pitch being held right now, or null in silence. */
  get current(): { midi: number; cents: number } | null {
    if (this.runCount === 0) return null;
    const mean = this.runSum / this.runCount;
    const midi = Math.round(mean);
    return { midi, cents: (mean - midi) * 100 };
  }

  /** Feeds one reading. Returns a note when one starts or is confirmed, else null. */
  push(frame: PitchFrame): TrackedNote | null {
    const o = this.options;
    const valid =
      Number.isFinite(frame.hz) &&
      frame.hz >= o.minHz &&
      frame.hz <= o.maxHz &&
      frame.clarity >= o.clarity &&
      frame.rms >= o.silence;
    if (!valid) {
      if (this.runCount > 0 && frame.t - this.lastValid >= o.releaseMs) this.reset();
      return null;
    }
    const midi = hzToMidi(frame.hz);
    const mean = this.runCount > 0 ? this.runSum / this.runCount : midi;
    const sameNote = this.runCount > 0 && Math.abs(midi - mean) < 0.5;

    // The same key struck again: the sound had faded and now jumps back up.
    const struckAgain =
      sameNote &&
      this.started &&
      frame.t - this.startedAt >= 120 &&
      frame.rms > this.quietest * 1.8 &&
      frame.rms - this.quietest > 0.015;

    if (!sameNote || struckAgain) {
      this.runStart = frame.t;
      this.runSum = 0;
      this.runCount = 0;
      this.started = false;
      this.confirmed = false;
      this.quietest = Infinity;
    }
    this.runSum += midi;
    this.runCount += 1;
    this.lastValid = frame.t;
    if (this.started) this.quietest = Math.min(this.quietest, frame.rms);

    const held = frame.t - this.runStart;
    const now = this.runSum / this.runCount;
    const key = Math.round(now);
    const note = (stage: TrackedNote['stage']): TrackedNote => ({
      stage,
      midi: key,
      cents: (now - key) * 100,
      hz: 440 * 2 ** ((now - 69) / 12),
      t: this.runStart,
    });
    if (!this.started && held >= o.startMs) {
      this.started = true;
      this.startedAt = frame.t;
      this.quietest = frame.rms;
      return note('start');
    }
    if (this.started && !this.confirmed && held >= o.confirmMs) {
      this.confirmed = true;
      return note('confirm');
    }
    return null;
  }
}

/** Root mean square of a block of samples: a plain measure of loudness. */
export function rms(samples: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) sum += samples[i]! * samples[i]!;
  return samples.length > 0 ? Math.sqrt(sum / samples.length) : 0;
}
