// The drum beat (see engine/flow/drums) as sound: one bar, made once and then
// played round and round by the sound card itself, so that it cannot drift.

import { drumBar } from '../engine/flow/drums';
import type { Cut } from '../engine/flow/snap';
import { audio, endOwnSounds, noteOwnSound, output } from './engine';

export interface Drums {
  /** Audio-clock time of the first stroke, in seconds. */
  readonly start: number;
  stop(): void;
}

/** Starts the drums at a moment on the audio clock. They go on until that of `until`, or until they are stopped. */
export function startDrums(options: {
  bpm: number;
  cut?: Cut;
  at: number;
  until?: number;
  gain?: number;
}): Drums {
  const { bpm, cut = 4, at, until, gain = 0.5 } = options;
  const ctx = audio();
  const bar = drumBar(bpm, cut, ctx.sampleRate);
  const buffer = ctx.createBuffer(1, bar.length, ctx.sampleRate);
  buffer.getChannelData(0).set(bar);
  const source = ctx.createBufferSource();
  const level = ctx.createGain();
  level.gain.value = gain;
  source.buffer = buffer;
  source.loop = true;
  // A bar is hardly ever a whole number of samples long. This keeps every round exact all the same.
  source.loopEnd = Math.min(buffer.duration, (4 * 60) / bpm);
  source.connect(level).connect(output());
  source.start(at);
  if (until !== undefined) source.stop(until);
  noteOwnSound(null, at, until ?? Infinity, level);
  let isOn = true;
  return {
    start: at,
    stop() {
      if (!isOn) return;
      isOn = false;
      const t = ctx.currentTime;
      level.gain.setValueAtTime(gain, t);
      level.gain.linearRampToValueAtTime(0, t + 0.03);
      source.stop(t + 0.04);
      endOwnSounds(level, t + 0.03);
      window.setTimeout(() => level.disconnect(), 100);
    },
  };
}
