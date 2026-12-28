// Plays a recording again, and over it whatever the learner wants to compare
// with it: the notes that were heard, and a click on every beat. All three run
// from the same moment on the same clock, and each can be switched on and off
// while they play.

import {
  audio,
  audioTimeOf,
  goesOn,
  output,
  playSequence,
  type Sequence,
} from '../../audio/engine';
import { RATE } from '../../engine/transcribe/picture';
import type { HeardNote } from '../../engine/transcribe/notes';

export const TRACKS = ['recording', 'notes', 'beat'] as const;
export type Track = (typeof TRACKS)[number];

/** How loud each of them is. The notes have to be heard over the recording, and the click over both. */
const LEVEL: Record<Track, number> = { recording: 0.8, notes: 0.9, beat: 1 };
/** The recording is this much softer while the notes that were heard play over it. */
const BEHIND = 0.45;
/** The loudest a quiet recording is raised, as a factor, and the peak it is raised to. */
const MOST_GAIN = 20;
const PEAK = 0.7;

export interface Mix {
  /** How far into the recording it is, in seconds, as it is heard: now, or at a moment of the page's clock. */
  position(perfMs?: number): number;
  /** Which of the three are heard. */
  hear(tracks: ReadonlySet<Track>): void;
  stop(): void;
}

/** The recording as the sound card wants it. Making it takes a moment for a long one, so it is made once. */
const ready = new WeakMap<Float32Array, { buffer: AudioBuffer; gain: number }>();

function bufferOf(sound: Float32Array): { buffer: AudioBuffer; gain: number } {
  let one = ready.get(sound);
  if (!one) {
    let peak = 0;
    for (const sample of sound) peak = Math.max(peak, Math.abs(sample));
    const buffer = audio().createBuffer(1, Math.max(1, sound.length), RATE);
    buffer.getChannelData(0).set(sound);
    one = { buffer, gain: Math.min(MOST_GAIN, PEAK / Math.max(peak, 1e-4)) };
    ready.set(sound, one);
  }
  return one;
}

/** Begins at a moment of the recording. `onEnd` is called when it has run out, not when it is stopped. */
export function playTake(
  take: {
    sound: Float32Array;
    notes: readonly HeardNote[];
    /** When each beat falls, and whether a bar begins with it. */
    beats: readonly { at: number; isFirst: boolean }[];
  },
  from: number,
  heard: ReadonlySet<Track>,
  onEnd: () => void,
): Mix {
  const ctx = audio();
  const { buffer, gain } = bufferOf(take.sound);
  const start = ctx.currentTime + 0.1;
  const into = Object.fromEntries(
    TRACKS.map((track) => {
      const node = ctx.createGain();
      node.connect(output());
      return [track, node];
    }),
  ) as Record<Track, GainNode>;
  const set = (tracks: ReadonlySet<Track>, over: number) => {
    for (const track of TRACKS) {
      const behind = track === 'recording' && tracks.has('notes') ? BEHIND : 1;
      const level = tracks.has(track) ? LEVEL[track] * behind : 0;
      const { gain: value } = into[track];
      value.cancelScheduledValues(ctx.currentTime);
      value.setValueAtTime(value.value, ctx.currentTime);
      value.linearRampToValueAtTime(level, ctx.currentTime + over);
    }
  };
  set(heard, 0);

  const source = ctx.createBufferSource();
  const loud = ctx.createGain();
  source.buffer = buffer;
  loud.gain.value = gain;
  source.connect(loud).connect(into.recording);
  source.onended = () => {
    stop();
    onEnd();
  };
  source.start(start, from);
  const isOver = goesOn(loud);

  const sequences: Sequence[] = [
    playSequence(
      take.notes
        .filter((note) => note.from >= from - 0.05)
        .map((note) => ({
          at: note.from - from,
          dur: Math.max(0.1, note.to - note.from),
          midi: note.midi,
        })),
      { startAt: start, target: into.notes, gain: 0.2 },
    ),
    playSequence(
      take.beats
        .filter(({ at }) => at >= from - 0.02)
        .map(({ at, isFirst }) => ({
          at: at - from,
          dur: 0.05,
          midi: [],
          click: isFirst ? ('first' as const) : ('other' as const),
        })),
      { startAt: start, target: into.beat },
    ),
  ];
  const stop = () => {
    source.onended = null;
    isOver();
    try {
      source.stop();
    } catch {
      // (It has run out by itself.)
    }
    for (const sequence of sequences) sequence.stop();
    setTimeout(() => TRACKS.forEach((track) => into[track].disconnect()), 150);
  };
  return {
    position: (perfMs = performance.now()) => Math.max(from, audioTimeOf(perfMs) - start + from),
    hear: (tracks) => set(tracks, 0.03),
    stop,
  };
}
