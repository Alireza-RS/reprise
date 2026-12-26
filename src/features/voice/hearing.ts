// The learner's voice as it comes in, for as long as something on the page
// listens for it.

import { useLayoutEffect, useRef } from 'preact/hooks';
import { prefs, savePrefs } from '../../app/state';
import { soundingOwn } from '../../audio/engine';
import { holdNotes, micSampleRate, onMicFrame } from '../../audio/mic';
import { VoiceEar, type Moment } from '../../engine/voice/ear';
import { LiveLine, wholeLine, type VoicePoint } from '../../engine/voice/line';
import { inOctaveOf, Octave } from '../../engine/voice/octave';

export class Hearing {
  /** The line so far, its times on the page's clock in ms. Shown in the octave asked for by `clear`. */
  points: VoicePoint[] = [];
  private ear: VoiceEar | null = null;
  private live = new LiveLine();
  private moments: Moment[] = [];
  private octave: Octave | null = null;

  /** Begins a new line. What the room sounds like is still known. */
  clear(about?: number): void {
    this.points = [];
    this.live = new LiveLine();
    this.moments = [];
    this.octave = about === undefined ? null : new Octave(about);
  }

  /** Takes what the microphone gave. `isOwn`: it is most likely the app that is sounding, and not the learner. */
  hear(samples: Float32Array, t: number, isOwn: boolean): void {
    this.ear ??= new VoiceEar(micSampleRate());
    const heard = this.ear.hear(samples, t);
    const moment = isOwn ? { ...heard, fits: [] } : heard;
    this.moments.push(moment);
    const point = this.live.push(moment);
    if (point) this.points.push({ ...point, midi: this.octave?.shown(point.midi) ?? point.midi });
  }

  /** The line looked back on, with all of it in view: what a try is judged by. */
  whole(): VoicePoint[] {
    const line = wholeLine(this.moments);
    return this.octave ? inOctaveOf(this.octave.about, line) : line;
  }
}

/** How long after one of the app's own notes the room may still ring with it, in seconds. */
const ECHO = 0.35;
/** Whether what the microphone gives at a moment of the sound card's clock is most likely the app. */
export const isOwn = (audioTime: number): boolean => soundingOwn(audioTime, undefined, ECHO);

/** So many points of a line are a voice, and no accident. */
const SURELY = 20;

/**
 * Hears the voice while the component is on the page. `onHeard` is called
 * about a hundred times a second with the moment on the page's clock.
 */
export function useHearing(
  onHeard: (hearing: Hearing, now: number) => void,
  options: {
    /** The app may be sounding along with the learner, and that is no reason to stop listening. */
    besideApp?: boolean;
  } = {},
): Hearing {
  const kept = useRef<Hearing | null>(null);
  const hearing = (kept.current ??= new Hearing());
  const latest = useRef({ onHeard, options });
  latest.current = { onHeard, options };
  useLayoutEffect(() => {
    // A sung note is no key pressed.
    const release = holdNotes();
    const stop = onMicFrame(({ samples, t, audioTime }) => {
      const { options: now, onHeard: tell } = latest.current;
      hearing.hear(samples, t, !now.besideApp && isOwn(audioTime));
      // From now on sessions may ask for singing: here is a microphone that works.
      if (!prefs.value.micOk && hearing.points.length > SURELY) void savePrefs({ micOk: true });
      tell(hearing, t);
    });
    return () => {
      stop();
      release();
    };
  }, []);
  return hearing;
}
