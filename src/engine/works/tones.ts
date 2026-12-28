// The sounds of the demonstrations about hearing several things at once: a
// tone whose parts need not begin together, two tones in turn at a distance
// and a pace that can be set, two short lines that begin together or in
// turns, and move side by side or each its own way, a tone in which one part
// after another grows louder, and two lines that differ in nothing but the
// side they come from. Everything is worked out here and
// only played elsewhere, so that it can be checked by counting.

/** A tone rises and falls for so long where it begins and ends, in seconds: without that it would click. */
const EDGE = 0.008;

/** How much of a tone there is at a moment between its two ends, from 0 to 1. */
function shape(i: number, from: number, to: number, edge: number): number {
  if (i < from || i >= to) return 0;
  const up = Math.min(1, (i - from) / edge);
  const down = Math.min(1, (to - i) / edge);
  return (0.5 - 0.5 * Math.cos(Math.PI * up)) * (0.5 - 0.5 * Math.cos(Math.PI * down));
}

export interface Bundle {
  /** The lowest of its parts, in vibrations a second. The others are at twice, three times that, and so on. */
  hz: number;
  /** How strong each part is, the lowest first. */
  levels: readonly number[];
  /** How long before the others each part begins, in seconds. All of them end together. */
  early: readonly number[];
  /** How long the parts sound that begin last. */
  seconds: number;
  rate: number;
}

/** One tone out of several parts. */
export function bundleSamples({ hz, levels, early, seconds, rate }: Bundle): Float32Array {
  const lead = Math.max(0, ...levels.map((_, k) => early[k] ?? 0));
  const total = Math.round((lead + seconds) * rate);
  const out = new Float32Array(total);
  const all = levels.reduce((sum, level) => sum + Math.abs(level), 0) || 1;
  // (A part that comes first rises more slowly: it is to be noticed, not to startle.)
  const edge = Math.round(0.02 * rate);
  levels.forEach((level, k) => {
    if (!level) return;
    const from = Math.round((lead - Math.max(0, early[k] ?? 0)) * rate);
    const turn = (2 * Math.PI * hz * (k + 1)) / rate;
    for (let i = from; i < total; i += 1)
      out[i]! += (level / all) * shape(i, from, total, edge) * Math.sin(turn * i);
  });
  return out;
}

/** The parts of the tone that the demonstration plays: eight of them, each weaker than the one below it. */
export const PARTS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => 1 / n);

export interface Gallop {
  /** The lower of the two tones, in vibrations a second. */
  low: number;
  /** How many piano keys the other one is above it. */
  keys: number;
  /** From the beginning of one tone to the beginning of the next, in seconds. */
  every: number;
  /** How often the group of three comes. */
  rounds: number;
  rate: number;
}

/** When the tones of such a row begin, in seconds, and which of them are the high ones: low, high, low, and a rest as long as a tone. */
export function gallopMoments({ every, rounds }: Pick<Gallop, 'every' | 'rounds'>): {
  at: number;
  isHigh: boolean;
}[] {
  return Array.from({ length: rounds * 3 }, (_, i) => ({
    at: (Math.floor(i / 3) * 4 + (i % 3)) * every,
    isHigh: i % 3 === 1,
  }));
}

/** How long each of its tones sounds: most of the room it has, and never long. */
export const gallopTone = (every: number): number => Math.min(0.8 * every, 0.12);

export function gallopSamples(gallop: Gallop): Float32Array {
  const { low, keys, every, rounds, rate } = gallop;
  const out = new Float32Array(Math.round(rounds * 4 * every * rate));
  const long = Math.round(gallopTone(every) * rate);
  const edge = Math.round(EDGE * rate);
  for (const { at, isHigh } of gallopMoments(gallop)) {
    const from = Math.round(at * rate);
    const turn = (2 * Math.PI * low * (isHigh ? 2 ** (keys / 12) : 1)) / rate;
    for (let i = from; i < from + long && i < out.length; i += 1)
      out[i]! += 0.5 * shape(i, from, from + long, edge) * Math.sin(turn * (i - from));
  }
  return out;
}

/** A note of a line: when it begins and how long it lasts, in seconds, and its piano key. */
export interface LineNote {
  at: number;
  dur: number;
  key: number;
}

/** The first notes of a major scale, in piano keys above its first one. */
const SCALE = [0, 2, 4] as const;
/** The upper line: up two steps of the scale and down again, twice. */
const TURNS = [0, 1, 2, 1, 0, 1, 2, 1, 0] as const;
/** Where the upper line begins, the C above middle C, and how long a note lasts. */
const UPPER = 72;
const NOTE = 0.42;

/**
 * Two lines of nine notes. The lower one either goes along with the upper
 * one, an octave below it, or is the upper one upside down: it begins a sixth
 * below, and goes down where the other goes up. And it either begins every
 * note together with the upper one, or half a note later.
 */
export function twoLines(how: { isTogether: boolean; isAlongside: boolean }): {
  upper: LineNote[];
  lower: LineNote[];
  seconds: number;
} {
  const late = how.isTogether ? 0 : NOTE / 2;
  const upper = TURNS.map((step, i) => ({ at: i * NOTE, dur: NOTE, key: UPPER + SCALE[step]! }));
  const lower = TURNS.map((step, i) => ({
    at: i * NOTE + late,
    dur: NOTE,
    // E, D and C below: the same steps of the same scale, the other way round.
    key: how.isAlongside ? UPPER - 12 + SCALE[step]! : UPPER - 8 - SCALE[step]!,
  }));
  return { upper, lower, seconds: TURNS.length * NOTE + late };
}

/** From one ear to the other, in metres, and how many metres sound goes in a second. */
export const EAR_TO_EAR = 0.2;
export const SOUND = 343;

/**
 * How much further a sound has to go to the ear that is turned away from it,
 * in metres. It comes from far off: 0 degrees is straight ahead, and 90 is
 * right beside the near ear. (The way round the head is left out: it would
 * add a little.)
 */
export const furtherBy = (degrees: number): number =>
  EAR_TO_EAR * Math.sin((degrees * Math.PI) / 180);

/** How much later it reaches that ear, in seconds. */
export const laterBy = (degrees: number): number => furtherBy(degrees) / SOUND;

/**
 * Two lines on the same three keys that begin their notes in turns: one goes
 * up two steps and down again, twice, and the other goes down and up again.
 * Neither their height nor what they play says which is which for long.
 */
export function sameKeys(): { one: LineNote[]; other: LineNote[]; seconds: number } {
  const line = (late: number, step: (turn: number) => number): LineNote[] =>
    TURNS.map((turn, i) => ({
      at: i * NOTE + late,
      dur: NOTE,
      key: UPPER - 12 + SCALE[step(turn)]!,
    }));
  return {
    one: line(0, (turn) => turn),
    other: line(NOTE / 2, (turn) => 2 - turn),
    seconds: TURNS.length * NOTE + NOTE / 2,
  };
}

/** When the first and the second part begin to grow in a tone that goes on, how long each stays louder, and how long the tone is, in seconds. */
export const GROW = { moments: [0.7, 1.6], stays: 0.6, back: 0.25, seconds: 2.9 } as const;
/** How many times as strong a part gets that grows. */
const LOUDER = 3.5;

/**
 * How far a part has grown at a moment, from 0 to 1. It takes `rise` seconds
 * for it, and goes back the same way whatever `rise` is.
 */
export function grown(at: number, from: number, rise: number): number {
  const since = at - from;
  if (since <= 0 || since >= GROW.stays + GROW.back) return 0;
  const up = Math.min(1, since / rise);
  const down = Math.min(1, Math.max(0, (since - GROW.stays) / GROW.back));
  return (0.5 - 0.5 * Math.cos(Math.PI * up)) * (0.5 + 0.5 * Math.cos(Math.PI * down));
}

export interface Growing {
  hz: number;
  levels: readonly number[];
  /** Which two of its parts grow, in this order. The lowest is 1. */
  parts: readonly [number, number];
  /** How long each takes to grow, in seconds. */
  rise: number;
  rate: number;
}

/** One tone out of several parts that goes on, while two of them grow louder one after the other. */
export function growingSamples({ hz, levels, parts, rise, rate }: Growing): Float32Array {
  const total = Math.round(GROW.seconds * rate);
  const out = new Float32Array(total);
  const edge = Math.round(0.05 * rate);
  const most = Math.max(...parts.map((part) => levels[part - 1] ?? 0)) * (LOUDER - 1);
  const all = levels.reduce((sum, level) => sum + level, 0) + most;
  levels.forEach((level, k) => {
    const from = GROW.moments[parts.indexOf(k + 1)];
    const turn = (2 * Math.PI * hz * (k + 1)) / rate;
    for (let i = 0; i < total; i += 1) {
      const more = from === undefined ? 0 : (LOUDER - 1) * grown(i / rate, from, rise);
      out[i]! += ((level * (1 + more)) / all) * shape(i, 0, total, edge) * Math.sin(turn * i);
    }
  });
  return out;
}
