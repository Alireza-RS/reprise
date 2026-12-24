// A made-up singer: a buzz with the strong and weak places of an "ah" in it,
// breath noise, and all that people do on the way to a note. No recording of
// anybody was used, so this says how the app does on a voice of this kind and
// not how it does on yours.

import { dice } from '../../src/engine/random';
import { VoiceEar, type Moment, type VoicePoint } from '../../src/engine/voice/ear';
import { LiveLine, wholeLine } from '../../src/engine/voice/line';
import type { SungTarget } from '../../src/engine/voice/sung';

export const RATE = 48_000;

export interface SungTone {
  /** Start and length, in seconds. */
  at: number;
  dur: number;
  /** The key it settles on. Decimals are allowed: 60.3 is a little above middle C. */
  midi: number;
  /** Comes in this many cents away from it, and slides there. */
  from?: number;
  /** Seconds the slide takes. */
  slide?: number;
  /** Moves by this many cents over its last 0.6 seconds. */
  sag?: number;
  /** Quick and even waver, in cents to either side. */
  vibrato?: number;
  /** Goes on from the tone before it without a break. */
  joined?: boolean;
}

export interface Singer {
  /** Breath noise as a share of the voice: 0.1 is a clear voice, 0.35 a breathy one. */
  breath?: number;
  /** How far the voice strays by itself, in cents. */
  stray?: number;
  /** Loudness, 0 to 1. */
  level?: number;
  vowel?: keyof typeof VOWELS;
  seed?: number;
}

/** Where the mouth is loudest for each vowel, in hertz (rough values for an adult), how wide, and how strongly. */
const VOWELS = {
  ah: [
    [700, 130, 1],
    [1200, 160, 0.6],
    [2600, 250, 0.25],
  ],
  ee: [
    [290, 70, 1],
    [2250, 220, 0.35],
    [2950, 280, 0.25],
  ],
  oo: [
    [310, 70, 1],
    [850, 120, 0.25],
    [2300, 250, 0.05],
  ],
} as const;

/** How strongly the mouth lets a pitch through. */
const throughMouth = (hz: number, vowel: keyof typeof VOWELS): number =>
  VOWELS[vowel].reduce(
    (sum, [at, width, gain]) => sum + gain / (1 + ((hz - at) / width) ** 2),
    0.05,
  );

const WAVE = 2048;
const waves = new Map<string, Float32Array>();

/** One vibration of a voice on a key: every multiple of its pitch, as strong as the mouth lets it be. */
function waveOf(vowel: keyof typeof VOWELS, key: number): Float32Array {
  const name = `${vowel} ${key}`;
  let wave = waves.get(name);
  if (!wave) {
    wave = new Float32Array(WAVE + 1);
    const hz = 440 * 2 ** ((key - 69) / 12);
    for (let k = 1; k * hz < 3800; k += 1) {
      const strength = throughMouth(k * hz, vowel) / k ** 0.8;
      for (let i = 0; i <= WAVE; i += 1)
        wave[i]! += strength * Math.sin((2 * Math.PI * k * i) / WAVE);
    }
    waves.set(name, wave);
  }
  return wave;
}

/** The sound of a voice, `seconds` long. */
export function sing(
  tones: readonly SungTone[],
  seconds: number,
  { breath = 0.1, stray = 5, level = 0.12, vowel = 'ah', seed = 1 }: Singer = {},
): Float32Array {
  const roll = dice(seed);
  const out = new Float32Array(Math.round(seconds * RATE));
  let phase = 0;
  let pull = 0;
  let wander = 0;
  tones.forEach((tone, i) => {
    const before = tone.joined ? tones[i - 1] : undefined;
    const next = tones[i + 1]?.joined ? tones[i + 1] : undefined;
    const from = before ? (before.midi - tone.midi) * 100 + (before.sag ?? 0) : (tone.from ?? 0);
    const slide = tone.slide ?? (from === 0 ? 0 : 0.09);
    const first = Math.round(tone.at * RATE);
    const last = Math.min(out.length, Math.round((next ? next.at : tone.at + tone.dur) * RATE));
    let hz = 0;
    let wave = waveOf(vowel, 60);
    for (let n = first; n < last; n += 1) {
      const t = (n - first) / RATE;
      const left = (last - n) / RATE;
      if ((n - first) % 480 === 0) {
        // It wanders a little and is pulled back, as a hand that holds something out does.
        pull += (roll() - 0.5) * stray * 0.8 - pull * 0.1;
        wander += pull - wander * 0.15;
      }
      if ((n - first) % 24 === 0) {
        let cents = wander * 0.35;
        if (slide > 0 && t < slide) cents += from * (0.5 + 0.5 * Math.cos((Math.PI * t) / slide));
        if (tone.sag && left < 0.6) cents += tone.sag * (1 - left / 0.6);
        if (tone.vibrato)
          cents += tone.vibrato * Math.min(1, t / 0.4) * Math.sin(2 * Math.PI * 5.5 * t);
        hz = 440 * 2 ** ((tone.midi + cents / 100 - 69) / 12);
        wave = waveOf(vowel, Math.round(tone.midi + cents / 100));
      }
      phase = (phase + hz / RATE) % 1;
      const place = phase * WAVE;
      const [a, b] = [wave[Math.floor(place)]!, wave[Math.floor(place) + 1]!];
      const sound = a + (b - a) * (place % 1);
      const comesIn = before ? 1 : Math.min(1, t / 0.03);
      const goesOut = next ? 1 : Math.min(1, left / 0.05);
      out[n]! += level * comesIn * goesOut * (sound * 0.9 + breath * 2 * (roll() - 0.5) * 2);
    }
  });
  // A room is never quite silent.
  for (let n = 0; n < out.length; n += 1) out[n]! += (roll() - 0.5) * 0.0006;
  return out;
}

/** What the app makes of a sound: all it can be, the line while it sounds, and the line looked back on. Times count from its beginning. */
export function listenTo(
  sound: Float32Array,
  rate = RATE,
): { moments: Moment[]; live: VoicePoint[]; points: VoicePoint[] } {
  const ear = new VoiceEar(rate);
  const live = new LiveLine();
  const moments: Moment[] = [];
  for (let n = 0; n + 512 <= sound.length; n += 512) {
    const moment = ear.hear(sound.slice(n, n + 512), ((n + 512) / rate) * 1000);
    moments.push(moment);
    live.push(moment);
  }
  return { moments, live: live.points, points: wholeLine(moments) };
}

/** Straight from the tones to the line. */
export const lineOf = (tones: readonly SungTone[], seconds: number, singer?: Singer) =>
  listenTo(sing(tones, seconds, singer)).points;

/** Notes one after the other: a key and its length in beats each, or null and a length for a rest. */
export function passage(
  notes: readonly (readonly [number | null, number])[],
  bpm = 90,
): SungTarget[] {
  const beat = 60_000 / bpm;
  const out: SungTarget[] = [];
  let ms = 0;
  for (const [midi, beats] of notes) {
    if (midi !== null) out.push({ ms, lengthMs: beats * beat, midi });
    ms += beats * beat;
  }
  return out;
}

/** How somebody sings a passage. Each part can be told for every note by its number. */
export interface Manner {
  /** All of it so many semitones away. */
  by?: number;
  /** Cents off each note. */
  off?: (i: number) => number;
  /** All of it so many ms late, and each note besides. */
  late?: number;
  lateBy?: (i: number) => number;
  /** Cents by which each note is come in from after a silence, and how long the slide lasts, in seconds. */
  from?: number;
  slide?: number;
  /** Cents by which a long note sinks at its end. */
  sag?: number;
  /** Silence before each note, in ms: 0 joins it to the one before. */
  apart?: (i: number) => number;
  /** Notes that are not sung at all. */
  without?: readonly number[];
}

/** The tones of a passage sung in some manner. The passage begins `lead` seconds into them. */
export function sungAs(
  targets: readonly SungTarget[],
  manner: Manner = {},
  lead = 0.8,
): SungTone[] {
  const {
    by = 0,
    off = () => 0,
    late = 0,
    lateBy = () => 0,
    apart = () => 0,
    without = [],
  } = manner;
  const out: SungTone[] = [];
  targets.forEach((target, i) => {
    if (without.includes(i)) return;
    const start = (n: number) => targets[n]!.ms + late + lateBy(n);
    const before = targets[i - 1];
    const follows = !!before && Math.abs(before.ms + before.lengthMs - target.ms) < 1;
    const joined = follows && apart(i) === 0 && !without.includes(i - 1);
    const from = start(i) + (joined ? 0 : apart(i));
    const next = targets[i + 1];
    const isFollowed = !!next && Math.abs(target.ms + target.lengthMs - next.ms) < 1;
    const to = isFollowed ? start(i + 1) : target.ms + target.lengthMs + late;
    out.push({
      at: lead + from / 1000,
      dur: (to - from) / 1000,
      midi: target.midi + by + off(i) / 100,
      ...(joined
        ? { joined }
        : manner.from
          ? { from: manner.from, slide: manner.slide ?? 0.2 }
          : {}),
      ...(manner.sag && target.lengthMs >= 900 ? { sag: manner.sag } : {}),
    });
  });
  return out;
}

/** The line of a passage sung in some manner, its times counted from the passage's beginning. */
export function lineSungAs(
  targets: readonly SungTarget[],
  manner?: Manner,
  singer?: Singer,
): VoicePoint[] {
  const last = targets.at(-1)!;
  const seconds = (last.ms + last.lengthMs) / 1000 + 1.4;
  return lineOf(sungAs(targets, manner), seconds, singer).map((p) => ({ ...p, ms: p.ms - 800 }));
}
