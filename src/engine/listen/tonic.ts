// The resting note of a song, from a hum.
//
// Most songs come to rest on one note, the home note of their key. Hum it
// and the app reads its pitch. Only the note's name matters here, not its
// octave: a low voice and a high voice humming the same home note are an
// octave or two apart.

import { hzToMidi, midiToHz } from '../music/pitch';
import type { Mode } from '../music/scales';
import type { PitchFrame } from '../input/pitchtracker';
import { median } from './tempo';

export interface HumReading {
  /** Median frequency of the steady stretch. */
  hz: number;
  /** Nearest key as a MIDI number. */
  midi: number;
  /** Note name as a number, 0 for C up to 11 for B. */
  pc: number;
  /** Distance from that key in cents, negative when flat. */
  cents: number;
  /** Length of the steady stretch in milliseconds. */
  ms: number;
}

export interface HumOptions {
  clarity: number;
  silence: number;
  /** How far the pitch may wander inside one stretch, in semitones. */
  wander: number;
  /** A stretch must last this long to be read. */
  minMs: number;
  /** Readings further apart than this are not one stretch. */
  breakMs: number;
}

export const HUM_DEFAULTS: HumOptions = {
  clarity: 0.9,
  silence: 0.01,
  wander: 0.6,
  minMs: 700,
  breakMs: 120,
};

/** Finds the longest steady stretch of pitch in a run of readings and returns its middle value. */
export function steadyPitch(
  frames: readonly PitchFrame[],
  options: Partial<HumOptions> = {},
): HumReading | null {
  const o = { ...HUM_DEFAULTS, ...options };
  let best: { values: number[]; ms: number } | null = null;
  let values: number[] = [];
  let start = 0;
  let last = -Infinity;
  let sum = 0;
  const close = () => {
    const ms = values.length > 0 ? last - start : 0;
    if (ms >= o.minMs && (!best || ms > best.ms)) best = { values, ms };
    values = [];
    sum = 0;
  };
  for (const f of frames) {
    const clear = f.clarity >= o.clarity && f.rms >= o.silence && f.hz >= 60 && f.hz <= 1200;
    if (!clear) {
      if (values.length > 0 && f.t - last > o.breakMs) close();
      continue;
    }
    const m = hzToMidi(f.hz);
    if (
      values.length > 0 &&
      (f.t - last > o.breakMs || Math.abs(m - sum / values.length) > o.wander)
    )
      close();
    if (values.length === 0) start = f.t;
    values.push(m);
    sum += m;
    last = f.t;
  }
  close();
  const found = best as { values: number[]; ms: number } | null;
  if (!found) return null;
  const exact = median(found.values);
  const midi = Math.round(exact);
  return {
    hz: midiToHz(exact),
    midi,
    pc: ((midi % 12) + 12) % 12,
    cents: (exact - midi) * 100,
    ms: found.ms,
  };
}

const MAJOR_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'] as const;
const MINOR_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'] as const;

/** The usual name of a note as the home of a key: 1 is D flat in major and C sharp in minor. */
export function homeName(pc: number, mode: Mode = 'major'): string {
  const table = mode === 'minor' ? MINOR_NAMES : MAJOR_NAMES;
  return table[((pc % 12) + 12) % 12]!;
}

export function keyLabel(pc: number, mode: Mode): string {
  return `${homeName(pc, mode)} ${mode}`;
}

const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Reads a key as people and apps write it: "A minor", "Am", "F# Major", "Bb", "C♯m". Null when it cannot be read. */
export function parseKey(text: string): { pc: number; mode: Mode } | null {
  const m = /^\s*([A-Ga-g])\s*(#|♯|b|♭|-?sharp|-?flat)?\s*(.*?)\s*$/.exec(text);
  if (!m) return null;
  let pc = LETTER_PC[m[1]!.toUpperCase()]!;
  const accidental = (m[2] ?? '').toLowerCase().replace('-', '');
  if (accidental === '#' || accidental === '♯' || accidental === 'sharp') pc += 1;
  if (accidental === 'b' || accidental === '♭' || accidental === 'flat') pc -= 1;
  const rest = m[3]!.toLowerCase();
  let mode: Mode;
  if (rest === '' || rest === 'maj' || rest === 'major') mode = 'major';
  else if (rest === 'm' || rest === 'min' || rest === 'minor') mode = 'minor';
  else return null;
  return { pc: ((pc % 12) + 12) % 12, mode };
}

export type KeyRelation = 'same' | 'relative' | 'parallel' | 'different';

/**
 * How two keys relate. "relative" keys share all seven notes and differ
 * only in which one is home (C major and A minor); software confuses them
 * easily. "parallel" keys share the home note and differ in colour.
 */
export function keyRelation(
  a: { pc: number; mode: Mode },
  b: { pc: number; mode: Mode },
): KeyRelation {
  if (a.pc === b.pc && a.mode === b.mode) return 'same';
  if (a.pc === b.pc) return 'parallel';
  const relativeOf = (k: { pc: number; mode: Mode }) =>
    k.mode === 'major' ? (k.pc + 9) % 12 : (k.pc + 3) % 12;
  if (a.mode !== b.mode && relativeOf(a) === b.pc) return 'relative';
  return 'different';
}
