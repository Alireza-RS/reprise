// Made-up recordings whose notes are known. Strings are struck, each with its
// ladder of overtones, and die away; hands are a little early or late, and the
// speed wanders. That is not a real recording: there is no room in it and no
// voice. But whoever cannot read this cannot read a real one either.

import { readFileSync } from 'node:fs';
import { chordVoicing } from '../../src/engine/music/chords';
import { dice } from '../../src/engine/random';
import { melodyRange, performVoice, type Score } from '../../src/engine/score/score';
import { builtInSongs } from '../../src/engine/songs/library';
import { Ear } from '../../src/engine/transcribe/ear';
import { KEYS, LOWEST_KEY, columnAt, type Activity } from '../../src/engine/transcribe/net';
import type { HeardNote } from '../../src/engine/transcribe/notes';
import { RATE } from '../../src/engine/transcribe/picture';
import { takeDown, type Helpers, type Whole } from '../../src/engine/transcribe/whole';
import { midiHz, render } from './synth';

/** A note that is played: a key, and from when to when, in seconds. */
export interface Struck {
  midi: number;
  from: number;
  to: number;
  /** How hard, 1 being usual. */
  force?: number;
}

export interface Strings {
  rate?: number;
  /** By how much everything is out of tune with a piano. */
  cents?: number;
  hiss?: number;
}

/** The sound of strings that are struck. High ones die away sooner than low ones. */
export function strings(
  notes: readonly Struck[],
  seconds: number,
  { rate = RATE, cents = 0, hiss = 0.0003 }: Strings = {},
): Float32Array {
  return render(
    notes.map(({ midi, from, to, force = 1 }) => {
      const hz = midiHz(midi + cents / 100);
      return {
        hz,
        at: from,
        dur: Math.max(0.05, to - from),
        gain: 0.16 * force,
        decay: 1.4 * 2 ** ((60 - midi) / 24),
        harmonics: [1, 0.6, 0.35, 0.22, 0.14, 0.09, 0.05].filter((_, i) => hz * (i + 1) < rate / 2),
      };
    }),
    seconds,
    rate,
    hiss,
  );
}

export interface Played {
  sound: Float32Array;
  notes: Struck[];
  /** The notes of the tune among them, as they were played. */
  tune: Struck[];
  /** When each beat of the song came, and which of them begin a bar. */
  beats: number[];
  bars: number[];
  score: Score;
}

export interface Playing extends Strings {
  bpm?: number;
  /** How far a hand may be off, in seconds, and by what share the speed wanders. */
  off?: number;
  wander?: number;
  seed?: number;
  /** Chords under the tune, struck so often in each bar: twice, or on each beat of three. None: the tune alone. */
  chords?: number;
  /** Seconds of nothing before it begins. */
  before?: number;
}

/** One of the app's own songs, or another one, played by somebody. */
export function played(
  song: string | Score,
  { bpm, off = 0.012, wander = 0.03, seed = 1, chords, before = 0.6, ...how }: Playing = {},
): Played {
  const score =
    typeof song === 'string' ? builtInSongs().find(({ id }) => id === song)!.score : song;
  const often = chords ?? (score.meter.num === 3 ? 3 : 2);
  const roll = dice(seed);
  const beat = 60 / (bpm ?? score.tempoBpm);
  const ticks = score.beatTicks;
  const long = score.playOrder.reduce((sum, bar) => sum + score.bars[bar]!.lengthTicks, 0);
  // The speed swings slowly to and fro.
  const beats = [before];
  while ((beats.length - 1) * ticks < long)
    beats.push(beats.at(-1)! + beat * (1 + wander * Math.sin(beats.length / 5 + seed)));
  const when = (tick: number) => {
    const at = tick / ticks;
    const i = Math.min(beats.length - 2, Math.floor(at));
    return beats[i]! + (at - i) * (beats[i + 1]! - beats[i]!);
  };
  const struck = (midi: number, from: number, to: number, force: number): Struck => {
    const at = when(from) + (2 * roll() - 1) * off;
    return { midi, from: at, to: Math.max(at + 0.08, when(to) - 0.03), force };
  };
  const tune = performVoice(score, 0).map(({ note, startTick }) =>
    struck(note.midi, startTick, startTick + note.durTicks, 1.3),
  );
  const notes = [...tune];
  const bars: number[] = [];
  const floor = Math.round(melodyRange(score).low);
  let from = 0;
  for (const index of score.playOrder) {
    const bar = score.bars[index]!;
    const isFull = bar.lengthTicks >= bar.nominalTicks;
    if (isFull) bars.push(when(from));
    const name = score.chordSymbols.findLast(({ startTick }) => startTick <= bar.startTick);
    if (often > 0 && name && isFull) {
      let shape = chordVoicing(name.chord, floor - 8);
      while (Math.max(...shape) >= floor) shape = shape.map((key) => key - 12);
      const step = bar.lengthTicks / often;
      for (let i = 0; i < often; i += 1)
        for (const midi of shape)
          notes.push(struck(midi, from + i * step, from + (i + 1) * step, 0.7));
    }
    from += bar.lengthTicks;
  }
  notes.sort((a, b) => a.from - b.from);
  return { sound: strings(notes, beats.at(-1)! + 1, how), notes, tune, beats, bars, score };
}

/** The numbers of the network, as the app fetches them. */
export const numbers = (() => {
  const { buffer, byteOffset, byteLength } = readFileSync('borrowed/basic-pitch/numbers.f32');
  return new Float32Array(buffer.slice(byteOffset, byteOffset + byteLength));
})();

/** Ears that do their work here, one piece after the other, as the app does without workers. */
export function ears(count = 1): Helpers {
  const ear = new Ear(numbers);
  return { count, do: async (work, given) => ear.do(work, given) };
}

/** Everything that is heard in a sound. */
export const listenTo = (sound: Float32Array): Promise<Whole> => takeDown(sound, ears());

/** Notes as they would be heard if nothing were ever missed, and the picture that goes with them. */
export function perfectly(notes: readonly Struck[]): { notes: HeardNote[]; activity: Activity } {
  const columns = columnAt(notes.reduce((end, note) => Math.max(end, note.to), 0)) + 40;
  const activity = {
    columns,
    sounds: new Float32Array(columns * KEYS),
    begins: new Float32Array(columns * KEYS),
  };
  for (const { midi, from, to } of notes) {
    const key = midi - LOWEST_KEY;
    for (let column = columnAt(from); column < columnAt(to); column += 1)
      activity.sounds[column * KEYS + key] = 0.9;
    activity.begins[columnAt(from) * KEYS + key] = 0.9;
  }
  return {
    notes: notes.map(({ force = 1, ...note }) => ({ ...note, sure: 0.95, loud: 0.45 * force })),
    activity,
  };
}
