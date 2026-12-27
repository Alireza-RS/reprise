// The metronome's sound: beats from the beat clock, handed to the sound card
// a moment before they are due so that each click lands on its exact sample.
// (Why it is done this way is explained in engine/time/beatclock.)

import { BeatClock, type Beat } from '../engine/time/beatclock';
import { audio, audioTimeOf, click, output, perfTimeOf } from './engine';

/** How far ahead beats are handed to the sound card, in seconds, and how often the page looks, in ms. */
const LOOK_AHEAD = 0.12;
const LOOK_EVERY_MS = 25;
/** A hidden tab's timers are slowed to about one a second, so it must look further ahead. */
const LOOK_AHEAD_HIDDEN = 1.6;

/** How loud a click between two beats is, against one on the beat. */
const BETWEEN = 0.45;

export interface TransportOptions {
  bpm: number;
  beatsPerBar: number;
  /** Where the beats of the music are longer than the ones counted here: every how many of these one of them falls. The rest are softer. */
  clicksPerBeat?: number;
  /** Stop by itself after this many beats. Leave out for a metronome that runs until stopped. */
  beats?: number;
  /** Seconds from now to the first beat. Default 0.25: long enough to be ready, short enough not to feel like waiting. */
  startIn?: number;
  /** Loudness of the click, 0 to 1. Zero is a silent metronome: the beat is still kept and shown. */
  volume?: number;
  /** Click only on the beats before this one. Later beats are kept and shown in silence. */
  clickUntil?: number;
  /** Click higher on the first beat of each bar. Default true. */
  accent?: boolean;
  /** Called at about the moment each beat sounds, for drawing. `perfMs` is the exact moment on the page's clock. */
  onBeat?: (beat: Beat, perfMs: number) => void;
  /** With `beats`: called once the time of the last beat has fully passed, plus `tailMs`. */
  onEnd?: () => void;
  tailMs?: number;
}

export interface Transport {
  /** Audio-clock time of the first beat, in seconds. */
  readonly start: number;
  /** The same moment on the page's clock, in ms, as it was known when the transport started. */
  readonly startPerf: number;
  readonly running: boolean;
  bpm: number;
  volume: number;
  /** Milliseconds from the first beat to a moment given on the page's clock. Negative before it. */
  msSinceStart(perfMs: number): number;
  /** The beats handed to the sound card so far, with the page-clock time each one sounds at. */
  sounded(): readonly { index: number; perf: number; audio: number }[];
  stop(): void;
}

/**
 * Starts clicking. The audio clock must be running already: wait for
 * `audioReady()` first, from a tap or key press.
 */
export function startTransport(options: TransportOptions): Transport {
  const ctx = audio();
  const start = ctx.currentTime + (options.startIn ?? 0.25);
  const startPerf = perfTimeOf(start);
  const clock = new BeatClock(start, options.bpm, options.beatsPerBar, options.beats ?? Infinity);
  const gain = ctx.createGain();
  gain.connect(output());
  const timers = new Set<number>();
  const history: { index: number; perf: number; audio: number }[] = [];
  const { accent = true, clickUntil = Infinity, clicksPerBeat = 1 } = options;
  let volume = options.volume ?? 0.5;
  let running = true;
  let lastTime = start;

  const silence = () => {
    // Clicks already handed to the sound card cannot be taken back; turn their path down instead.
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + 0.01);
    window.setTimeout(() => gain.disconnect(), 400);
  };

  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(
      () => {
        timers.delete(id);
        if (running) fn();
      },
      Math.max(0, ms),
    );
    timers.add(id);
  };

  const pump = () => {
    if (!running) return;
    const now = ctx.currentTime;
    for (const beat of clock.due(now, document.hidden ? LOOK_AHEAD_HIDDEN : LOOK_AHEAD)) {
      // A beat asked for too late (the page froze) sounds at once instead of being dropped.
      const strength = beat.index % clicksPerBeat === 0 ? 1 : BETWEEN;
      const loud = beat.index < clickUntil ? volume * strength : 0;
      const when = click(Math.max(beat.time, now), accent && beat.inBar === 0, loud, gain);
      const perf = perfTimeOf(when);
      lastTime = when;
      history.push({ index: beat.index, perf, audio: when });
      if (history.length > 512) history.shift();
      if (options.onBeat) later(() => options.onBeat!(beat, perf), perf - performance.now());
    }
    if (clock.done) {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', pump);
      // The last beat lasts one beat: the run is over when that beat has passed.
      const end = lastTime + 60 / clock.bpm;
      later(
        () => {
          running = false;
          silence();
          options.onEnd?.();
        },
        perfTimeOf(end) - performance.now() + (options.tailMs ?? 0),
      );
    }
  };
  const interval = window.setInterval(pump, LOOK_EVERY_MS);
  // When the tab is hidden, look far ahead at once, before the timers slow down.
  document.addEventListener('visibilitychange', pump);
  pump();

  return {
    start,
    startPerf,
    get running() {
      return running;
    },
    get bpm() {
      return clock.bpm;
    },
    set bpm(value: number) {
      clock.setTempo(value);
    },
    get volume() {
      return volume;
    },
    set volume(value: number) {
      volume = Math.min(1, Math.max(0, value));
    },
    msSinceStart(perfMs: number): number {
      return (audioTimeOf(perfMs) - start) * 1000;
    },
    sounded() {
      return history;
    },
    stop() {
      if (!running && timers.size === 0) return;
      running = false;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', pump);
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      silence();
    },
  };
}
