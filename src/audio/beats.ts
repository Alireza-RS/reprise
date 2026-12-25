// A beat as sound (see engine/flow/grooves and round): one round of it, made
// once and then played round and round by the sound card itself, so that it
// cannot drift.

import {
  changed,
  countedAt,
  feelOf,
  grooveOf,
  type Changes,
  type GrooveId,
} from '../engine/flow/grooves';
import { readKit, type Kit } from '../engine/flow/kit';
import { roundOf } from '../engine/flow/round';
import type { Cut } from '../engine/flow/snap';
import { inflate } from '../engine/files/zip';
import { audio, endOwnSounds, noteOwnSound, output } from './engine';

let kit: Promise<Kit> | null = null;

/** The recordings, unpacked when the first beat, or the band, is wanted. */
export function theKit(): Promise<Kit> {
  kit ??= import('../../borrowed/drums/sounds.bin?packed').then(async ({ default: packed }) => {
    const bytes = Uint8Array.from(atob(packed), (letter) => letter.charCodeAt(0));
    return readKit(await inflate(bytes, 'deflate-raw', 'sounds'));
  });
  // (A web page fetches them from its own site, which can fail. Then the next beat tries again.)
  kit.catch(() => (kit = null));
  return kit;
}

/** Which beat, and how. */
export interface BeatSaid extends Changes {
  id: GrooveId;
  /** Its speed as it is counted, in beats a minute. */
  bpm: number;
  /** Into how many slots the flow over it cuts a beat. */
  cut?: Cut;
}

/** A beat that can be played at once. */
export interface ReadyBeat {
  buffer: AudioBuffer;
  /** How long one round of it is, and one bar as it is counted, in seconds. */
  seconds: number;
  bar: number;
}

/** Those that were made last, by what was said. */
const made = new Map<string, Promise<ReadyBeat>>();
const KEPT = 6;

/** Works a beat out, or finds it again. */
export function readyBeat(said: BeatSaid): Promise<ReadyBeat> {
  const name = JSON.stringify([
    said.id,
    said.bpm,
    said.cut,
    said.without,
    said.straight,
    said.even,
  ]);
  const known = made.get(name);
  // The one that was wanted last is forgotten last.
  made.delete(name);
  const beat = known ?? make(said);
  made.set(name, beat);
  beat.catch(() => made.delete(name));
  for (const old of [...made.keys()].slice(0, -KEPT)) made.delete(old);
  return beat;
}

async function make({ id, bpm, cut = 4, ...changes }: BeatSaid): Promise<ReadyBeat> {
  const sounds = await theKit();
  const groove = grooveOf(id);
  const counted = countedAt(groove, bpm);
  const { sampleRate } = audio();
  const { left, right, seconds } = roundOf(sounds, changed(groove, changes), {
    bpm: counted.bpm,
    feel: feelOf(groove, cut, counted.of),
    rate: sampleRate,
  });
  const buffer = audio().createBuffer(2, left.length, sampleRate);
  buffer.getChannelData(0).set(left);
  buffer.getChannelData(1).set(right);
  return { buffer, seconds, bar: seconds / counted.bars };
}

export interface Beating {
  /** Audio-clock time of the first stroke, in seconds. */
  readonly start: number;
  stop(): void;
}

/** How loud a beat is, next to everything else that sounds. */
const LOUD = 0.6;

/** Plays a beat from a moment on the audio clock on, until that of `until` or until it is stopped. */
export function startBeat(
  { buffer, seconds, bar }: ReadyBeat,
  options: {
    at: number;
    until?: number;
    /** So many bars before its first one it begins: they lead up to it. */
    before?: number;
    /** Or somewhere in its round, in seconds. */
    from?: number;
    gain?: number;
  },
): Beating {
  const { at, until, before = 0, from = 0, gain = LOUD } = options;
  const ctx = audio();
  const source = ctx.createBufferSource();
  const level = ctx.createGain();
  level.gain.value = gain;
  source.buffer = buffer;
  source.loop = true;
  // A round is hardly ever a whole number of samples long. This keeps every one of them exact all the same.
  source.loopEnd = Math.min(buffer.duration, seconds);
  source.connect(level).connect(output());
  source.start(at, (((from - before * bar) % seconds) + seconds) % seconds);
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
