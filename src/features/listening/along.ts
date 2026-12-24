// The app's own ear, beside the learner's: it measures what the microphone
// hears of a record while the record plays.

import type { RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { soundingOwn } from '../../audio/engine';
import { holdNotes, micSampleRate, onMicFrame } from '../../audio/mic';
import { Tape } from '../../engine/dsp/tape';
import { songsOn, type Stretch } from '../../engine/listen/side';
import { SLICES, SoundMeter } from '../../engine/listen/sound';
import { GUT_SECONDS, type Heard } from '../../engine/listen/verdicts';

/** So much of each opening is kept, for somebody who wants it kept, in seconds. */
export const CLIP_SECONDS = 20;
/** Less than this is no whole song, in seconds. */
const WHOLE = 40;
/** The microphone may have come this much after the song began, and the opening still counts as heard. */
const LATE = 5;
/** Below this the record is hardly heard over the room. */
const FAINT = 0.004;
/** The room may still ring this long with one of the app's own notes, in seconds. */
const ECHO = 0.35;

/** What one stretch of sound says: its first fifteen seconds, and all of it. */
export function measured(meter: SoundMeter, by: Heard['by'], { from, to }: Stretch): Heard | null {
  const opening = meter.read(from, Math.min(to, from + GUT_SECONDS));
  const whole = to - from >= WHOLE ? meter.read(from, to) : null;
  return opening || whole ? { by, opening, whole } : null;
}

export class Along {
  /** Nothing is taken in while this is set: the learner is humming. */
  isPaused = false;
  private readonly meter = new SoundMeter(micSampleRate());
  private readonly tape: Tape | null;
  private readonly begun = performance.now();
  /** Seconds from the beginning to the first sound the microphone gave. */
  private late: number | null = null;
  private readonly leave: () => void;
  private readonly release = holdNotes();

  constructor(keep: { clips: boolean; all?: boolean }) {
    this.tape = keep.clips ? new Tape(micSampleRate()) : null;
    this.leave = onMicFrame(({ samples, audioTime }) => {
      // What the app plays itself is not the record.
      if (this.isPaused || soundingOwn(audioTime, undefined, ECHO)) return;
      this.late ??= (performance.now() - this.begun) / 1000;
      this.meter.push(samples);
      if (this.tape && (keep.all || this.tape.seconds < 2 * CLIP_SECONDS)) this.tape.push(samples);
    });
  }

  get seconds(): number {
    return this.meter.seconds;
  }

  /** Whether the last few seconds were loud enough to be measured. */
  get isFaint(): boolean {
    const { loud } = this.meter;
    return loud.length > 2 * SLICES && Math.max(...loud.subarray(-4 * SLICES)) < FAINT;
  }

  /** Seconds since it was last clearly louder than the quietest moments. */
  get quietFor(): number {
    const { loud } = this.meter;
    const block = SLICES / 2;
    const levels: number[] = [];
    for (let to = loud.length; to >= block && levels.length < 240; to -= block)
      levels.push([...loud.subarray(to - block, to)].sort((a, b) => a - b)[block >> 1]!);
    const top = Math.max(...levels, 0);
    const since = levels.findIndex((level) => level > top / 8);
    return since < 0 ? 0 : since / 2;
  }

  /** How many songs have most likely gone by, when this many are on the side. */
  songs(count: number) {
    return songsOn(this.meter.loud, SLICES, count);
  }

  stop(): void {
    this.leave();
    this.release();
  }

  /** What was heard of one song, or of the only one. */
  heard(stretch = this.songs(1)?.songs[0]): Heard | null {
    if (!stretch) return null;
    const found = measured(this.meter, 'mic', stretch);
    return found && (this.late ?? 0) > LATE ? { ...found, opening: null } : found;
  }

  /** The beginning of a song as a sound file, when clips are kept. */
  clip(stretch = this.songs(1)?.songs[0]): Blob | null {
    return this.tape && stretch
      ? this.tape.cut(stretch.from, Math.min(stretch.to, stretch.from + CLIP_SECONDS))
      : null;
  }
}

/** A place for the app's ear, which stops listening when the page is left. */
export function useAlong(): RefObject<Along | null> {
  const ear = useRef<Along | null>(null);
  useEffect(() => () => ear.current?.stop(), []);
  return ear;
}
