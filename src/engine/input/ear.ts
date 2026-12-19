// Everything that happens to the microphone's sound before a drill sees it,
// in one place and with no browser in it, so that it can be tested on
// generated sound.
//
// Each block of samples goes through four steps:
//
//  1. A low-pass filter removes everything above 2000 vibrations a second.
//     That takes out the metronome's own click (see time/clicksound) and
//     leaves the notes.
//  2. A pitch detector looks at the last twentieth of a second and finds how
//     long the wave takes to repeat. That length is the pitch.
//  3. A start finder marks the instant the sound got suddenly louder.
//  4. A tracker turns the stream of pitch readings into notes.
//
// A note found in step 4 is given the start found in step 3. The reason: a
// pitch can only be read once a few vibrations have gone by, so the note is
// recognised a few hundredths of a second after the key was struck, and by
// an amount that changes from note to note. The jump in loudness happens at
// the strike itself. Timing is judged from that.

import { PitchDetector } from 'pitchy';
import { LowPass } from '../dsp/biquad';
import { LISTEN_BELOW_HZ } from '../time/clicksound';
import { OnsetDetector } from '../time/onsets';
import { PitchTracker, rms, type PitchFrame, type TrackedNote } from './pitchtracker';

/** Samples the pitch detector looks at: about a twentieth of a second. */
export const EAR_WINDOW = 2048;
/** How far before a note's first pitch reading its start may lie, in ms. */
const ONSET_REACH_MS = 120;
/** A first guess at the gap between a sound starting and its pitch becoming readable, in ms. */
const USUAL_LAG_MS = 30;

export interface EarFrame extends PitchFrame {
  /** Loudness of everything the microphone picked up, the click included. `rms` is the loudness below 2000 Hz. */
  raw: number;
}

export interface HeardNote extends TrackedNote {
  /** When the sound of the note began, in ms. */
  onset: number;
  /** True when the start was seen as a jump in loudness; false when it had to be estimated. */
  onsetSeen: boolean;
}

export interface EarOutput {
  frame: EarFrame;
  /** Starts of sounds found in this block, in ms. */
  onsets: number[];
  /** A note that has just been recognised or confirmed, or null. */
  note: HeardNote | null;
}

export class Ear {
  private readonly filter: LowPass;
  private readonly detector: PitchDetector<Float32Array>;
  private readonly window = new Float32Array(EAR_WINDOW);
  private readonly onsetFinder: OnsetDetector;
  private tracker = new PitchTracker();
  private clean = new Float32Array(512);
  private recent: number[] = [];
  private lag = USUAL_LAG_MS;
  private lastStart: { t: number; onset: number; seen: boolean } | null = null;
  /** Whether readings are turned into notes. Singing drills read the pitch line and switch this off. */
  tracking = true;

  constructor(readonly sampleRate: number) {
    this.filter = new LowPass(sampleRate, LISTEN_BELOW_HZ);
    this.detector = PitchDetector.forFloat32Array(EAR_WINDOW);
    this.onsetFinder = new OnsetDetector(sampleRate);
  }

  /** Forgets the note in progress (not the filter's memory, which belongs to the sound itself). */
  resetNotes(): void {
    this.tracker.reset();
    this.lastStart = null;
  }

  /** The gap this ear has been seeing between a sound starting and its pitch becoming readable, in ms. */
  get usualLag(): number {
    return this.lag;
  }

  /** Feeds one block of samples that ended at `endMs`. Blocks must come in order with no gaps. */
  push(samples: Float32Array, endMs: number): EarOutput {
    if (this.clean.length !== samples.length) this.clean = new Float32Array(samples.length);
    const clean = this.filter.process(samples, this.clean);
    if (clean.length >= EAR_WINDOW) {
      this.window.set(clean.subarray(clean.length - EAR_WINDOW));
    } else {
      this.window.copyWithin(0, clean.length);
      this.window.set(clean, EAR_WINDOW - clean.length);
    }
    const level = rms(clean);
    const [hz, clarity] = this.detector.findPitch(this.window, this.sampleRate);
    const frame: EarFrame = { t: endMs, hz, clarity, rms: level, raw: rms(samples) };

    const onsets = this.onsetFinder.push(clean, endMs).map((o) => o.t);
    this.recent.push(...onsets);
    while (this.recent.length > 0 && this.recent[0]! < endMs - 1000) this.recent.shift();

    let note: HeardNote | null = null;
    if (this.tracking) {
      const tracked = this.tracker.push(frame);
      if (tracked) {
        if (tracked.stage === 'confirm' && this.lastStart && this.lastStart.t === tracked.t) {
          note = { ...tracked, onset: this.lastStart.onset, onsetSeen: this.lastStart.seen };
        } else {
          let seen: number | undefined;
          for (const o of this.recent) {
            if (o >= tracked.t - ONSET_REACH_MS && o <= tracked.t + 15) seen = o;
          }
          if (seen !== undefined) {
            // Learn this microphone's usual gap, slowly, for the notes whose start cannot be seen.
            const gap = Math.min(80, Math.max(0, tracked.t - seen));
            this.lag += 0.2 * (gap - this.lag);
          }
          const onset = seen ?? tracked.t - this.lag;
          this.lastStart = { t: tracked.t, onset, seen: seen !== undefined };
          note = { ...tracked, onset, onsetSeen: seen !== undefined };
        }
      }
    }
    return { frame, onsets, note };
  }
}
