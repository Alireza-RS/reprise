// Sound out: one audio context, a small synthesiser and a click.
// Nothing here is a recording; every sound is made from oscillators.

import { midiToHz } from '../engine/music/pitch';

let context: AudioContext | null = null;
let master: GainNode | null = null;

/** The shared audio context. Browsers only let sound start after a tap or key press, so call this from one. */
export function audio(): AudioContext {
  if (!context) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    context = new Ctor({ latencyHint: 'interactive' });
    master = context.createGain();
    master.gain.value = 0.9;
    master.connect(context.destination);
  }
  if (context.state === 'suspended') void context.resume();
  return context;
}

export function output(): AudioNode {
  audio();
  return master!;
}

/** Seconds on the audio clock for a moment given on the page's clock (performance.now, in ms). */
export function audioTimeOf(perfMs: number): number {
  const ctx = audio();
  const stamp = ctx.getOutputTimestamp?.();
  if (stamp && stamp.performanceTime && stamp.contextTime) {
    return stamp.contextTime + (perfMs - stamp.performanceTime) / 1000;
  }
  return ctx.currentTime + (perfMs - performance.now()) / 1000;
}

/** The page-clock time (ms) of a moment on the audio clock. */
export function perfTimeOf(audioSeconds: number): number {
  const ctx = audio();
  const stamp = ctx.getOutputTimestamp?.();
  if (stamp && stamp.performanceTime && stamp.contextTime) {
    return stamp.performanceTime + (audioSeconds - stamp.contextTime) * 1000;
  }
  return performance.now() + (audioSeconds - ctx.currentTime) * 1000;
}

export type Voice = 'keys' | 'pluck' | 'sine' | 'hum' | 'bright';

export interface PlayOptions {
  /** Start, in seconds on the audio clock. Default: now. */
  when?: number;
  /** Length in seconds. Default 0.6. */
  dur?: number;
  gain?: number;
  voice?: Voice;
  /** Low-pass cutoff in hertz, for the "bright" voice. */
  cutoff?: number;
}

/** Plays one tone at a frequency. Returns the time it ends. */
export function playHz(hz: number, options: PlayOptions = {}): number {
  const ctx = audio();
  const when = Math.max(ctx.currentTime, options.when ?? ctx.currentTime);
  const dur = options.dur ?? 0.6;
  const peak = options.gain ?? 0.28;
  const voice = options.voice ?? 'keys';
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, when);
  env.gain.exponentialRampToValueAtTime(peak, when + 0.008);
  let tail = 0.08;
  if (voice === 'keys' || voice === 'pluck') {
    // A struck or plucked string: loud at once, then dying away.
    env.gain.exponentialRampToValueAtTime(peak * 0.35, when + Math.min(dur, 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.25);
    tail = 0.3;
  } else {
    env.gain.setValueAtTime(peak, when + Math.max(0.01, dur - 0.03));
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.05);
  }
  let target: AudioNode = env;
  if (voice === 'bright' || voice === 'pluck') {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = options.cutoff ?? (voice === 'pluck' ? Math.min(6000, hz * 6) : 2000);
    filter.connect(env);
    target = filter;
  }
  env.connect(output());
  const partials: [OscillatorType, number, number][] =
    voice === 'sine'
      ? [['sine', 1, 1]]
      : voice === 'hum'
        ? [
            ['sine', 1, 1],
            ['sine', 2, 0.25],
          ]
        : voice === 'bright' || voice === 'pluck'
          ? [['sawtooth', 1, 0.8]]
          : [
              ['triangle', 1, 1],
              ['sine', 2, 0.35],
              ['sine', 3, 0.12],
            ];
  for (const [type, multiple, level] of partials) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = hz * multiple;
    const g = ctx.createGain();
    g.gain.value = level;
    osc.connect(g).connect(target);
    osc.start(when);
    osc.stop(when + dur + tail + 0.05);
  }
  return when + dur;
}

/** Plays a note by its MIDI number. */
export function playNote(midi: number, options: PlayOptions = {}): number {
  return playHz(midiToHz(midi), options);
}

/** Plays several notes together. */
export function playChord(midis: readonly number[], options: PlayOptions = {}): number {
  const gain = (options.gain ?? 0.28) / Math.sqrt(Math.max(1, midis.length));
  let end = 0;
  for (const midi of midis) end = playNote(midi, { ...options, gain });
  return end;
}

/** A metronome click. The accented one is higher. */
export function click(when?: number, accent = false, gain = 0.5): void {
  const ctx = audio();
  const t = Math.max(ctx.currentTime, when ?? ctx.currentTime);
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.frequency.value = accent ? 1500 : 1000;
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(gain, t + 0.001);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
  osc.connect(env).connect(output());
  osc.start(t);
  osc.stop(t + 0.05);
}

/** A soft two-note chime for a right answer, a low thud for a wrong one. Kept short and quiet. */
export function feedbackSound(right: boolean): void {
  const ctx = audio();
  if (right) {
    playHz(880, { dur: 0.08, gain: 0.08, voice: 'sine' });
    playHz(1318.5, { when: ctx.currentTime + 0.08, dur: 0.12, gain: 0.08, voice: 'sine' });
  } else {
    playHz(196, { dur: 0.18, gain: 0.1, voice: 'sine' });
  }
}

export interface Sequence {
  stop(): void;
  /** Audio-clock time at which the sequence ends. */
  end: number;
}

/**
 * Plays a list of timed notes. Times are in seconds from `startIn` seconds
 * ahead. `onNote` is called (roughly on time) as each note sounds, for
 * moving a cursor.
 */
export function playSequence(
  events: readonly { at: number; dur: number; midi: number | readonly number[] }[],
  options: PlayOptions & {
    startIn?: number;
    onNote?: (index: number) => void;
    onEnd?: () => void;
  } = {},
): Sequence {
  const ctx = audio();
  const start = ctx.currentTime + (options.startIn ?? 0.08);
  const timers: number[] = [];
  let end = start;
  events.forEach((e, index) => {
    const when = start + e.at;
    const midis = typeof e.midi === 'number' ? [e.midi] : e.midi;
    if (midis.length > 1) playChord(midis, { ...options, when, dur: e.dur });
    else if (midis.length === 1) playNote(midis[0]!, { ...options, when, dur: e.dur });
    end = Math.max(end, when + e.dur);
    if (options.onNote) {
      timers.push(
        window.setTimeout(
          () => options.onNote!(index),
          Math.max(0, (when - ctx.currentTime) * 1000),
        ),
      );
    }
  });
  if (options.onEnd)
    timers.push(window.setTimeout(options.onEnd, Math.max(0, (end - ctx.currentTime) * 1000 + 60)));
  let stopped = false;
  return {
    end,
    stop() {
      if (stopped) return;
      stopped = true;
      timers.forEach((id) => window.clearTimeout(id));
      // Notes already handed to the audio clock cannot be recalled one by one; duck the output instead.
      const m = master;
      if (m) {
        const t = ctx.currentTime;
        m.gain.cancelScheduledValues(t);
        m.gain.setValueAtTime(m.gain.value, t);
        m.gain.linearRampToValueAtTime(0.0001, t + 0.03);
        m.gain.setValueAtTime(0.0001, Math.max(end, t) + 0.35);
        m.gain.linearRampToValueAtTime(0.9, Math.max(end, t) + 0.4);
      }
    },
  };
}
