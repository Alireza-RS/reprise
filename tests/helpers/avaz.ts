// A made-up singer of a solo without bars: phrases on one breath, notes held
// where a real singer was measured to hold them, slides, and tahrir. No
// recording of anybody was used.

import { dice } from '../../src/engine/random';
import { sing, type Singer, type SungTone } from './voice';

/**
 * The heights at which one master sang the mode shur, in cents, as they were
 * measured in fifteen recordings (Shafiei 2021). They are counted from the note
 * under the home of shur. That is the note on which this singer comes to rest.
 */
export const SHUR = [0, 210, 347, 498, 696, 836, 985, 1190] as const;

/** What is sung: a rung and its length in seconds, tahrir on a rung, or a breath. */
export type Part =
  | { rung: number; long: number; vibrato?: number }
  | { rung: number; flips: number; up?: number; flip?: number; main?: number }
  | { breath: number };

export interface Solo {
  /** The home note as a piano key with decimals. */
  home: number;
  /** How far each note strays by itself, in cents. */
  strays?: number;
  singer?: Singer;
  seed?: number;
}

/** The tones of it, from `at` on, in seconds, and where each held note and each flip is. */
export function tonesOf(
  parts: readonly Part[],
  { home, strays = 8, seed = 7 }: Solo,
  at = 0.6,
): { tones: SungTone[]; held: SungTone[]; flips: SungTone[]; end: number } {
  const roll = dice(seed);
  const tones: SungTone[] = [];
  const [held, flips]: [SungTone[], SungTone[]] = [[], []];
  let isJoined = false;
  const add = (tone: Omit<SungTone, 'at'>): SungTone => {
    const one: SungTone = { at, ...tone, ...(isJoined ? { joined: true } : {}) };
    tones.push(one);
    at += tone.dur;
    isJoined = true;
    return one;
  };
  const heightOf = (rung: number) =>
    home + (SHUR[((rung % 7) + 7) % 7]! + 1200 * Math.floor(rung / 7)) / 100;
  for (const part of parts) {
    if ('breath' in part) {
      at += part.breath;
      isJoined = false;
      continue;
    }
    const midi = heightOf(part.rung) + (strays * (roll() + roll() - 1) * 1.7) / 100;
    if ('long' in part) {
      const slide = isJoined ? 0.09 : 0.05;
      held.push(
        add({ dur: part.long, midi, slide, ...(part.vibrato ? { vibrato: part.vibrato } : {}) }),
      );
      continue;
    }
    const { up = 4.9, flip = 0.045, main = 0.11 } = part;
    for (let i = 0; i < part.flips; i += 1) {
      add({ dur: main, midi, slide: isJoined ? 0.012 : 0.02 });
      flips.push(add({ dur: flip * (0.85 + 0.3 * roll()), midi: midi + up, slide: 0.008 }));
    }
    add({ dur: main, midi, slide: 0.012 });
  }
  return { tones, held, flips, end: at };
}

/** A solo of five phrases that goes up from the home note and comes back to it. */
export const DARAMAD: readonly Part[] = [
  { rung: 0, long: 1.1 },
  { rung: 1, long: 0.5 },
  { rung: 2, long: 0.9 },
  { rung: 1, long: 0.4 },
  { rung: 0, long: 1.6, vibrato: 35 },
  { breath: 0.9 },
  { rung: 1, long: 0.45 },
  { rung: 2, long: 0.6 },
  { rung: 3, long: 1.5, vibrato: 40 },
  { rung: 3, flips: 6 },
  { rung: 2, long: 0.5 },
  { rung: 1, long: 1.2 },
  { breath: 1.2 },
  { rung: 3, long: 0.5 },
  { rung: 4, long: 1.8, vibrato: 45 },
  { rung: 5, long: 0.4 },
  { rung: 4, flips: 8, up: 6.2, flip: 0.035 },
  { rung: 3, flips: 5, up: 5.5 },
  { rung: 3, long: 0.8 },
  { breath: 1 },
  { rung: 4, long: 0.4 },
  { rung: 3, long: 0.5 },
  { rung: 2, long: 1.1 },
  { rung: 1, long: 0.4 },
  { rung: 2, long: 0.4 },
  { rung: 1, long: 0.9 },
  { breath: 0.8 },
  { rung: -1, long: 0.5 },
  { rung: 0, long: 0.5 },
  { rung: 1, long: 0.5 },
  { rung: 0, long: 2.2, vibrato: 30 },
];

/** The sound of it. */
export function solo(
  parts: readonly Part[],
  how: Solo,
): ReturnType<typeof tonesOf> & { sound: Float32Array; seconds: number } {
  const made = tonesOf(parts, how);
  const seconds = made.end + 0.8;
  return { ...made, seconds, sound: sing(made.tones, seconds, { seed: 11, ...how.singer }) };
}
