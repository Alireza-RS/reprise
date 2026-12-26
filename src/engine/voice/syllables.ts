// When each syllable happens, whether it is said or sung.
//
// A key is struck, and that is its moment. A syllable has none: the mouth
// closes for the consonants, or nearly, and opens for the vowel. People agree
// all the same on when it happens, and that is about where its vowel gets
// going (Morton, Marcus and Frankish 1976). In the sound it shows as a rise. Of
// all that a voice gives, a closed mouth holds back most between about 500 and
// 1500 vibrations a second, and an open one lets just that through. So the
// loudness in there goes down for every consonant and up for every vowel, and
// the moment of a syllable is the middle of the rise (after Scott 1993, and
// Cummins and Port 1998). Neither the hiss of an s nor the app's own click,
// which are far above that, move it.
//
// That finds too many moments and too few: a wavering vowel rises twice, and
// between "the" and "evening" nothing closes. Here it is known which syllables
// were due, and when. So the moments are laid beside them in the way that
// leaves the least to be explained: whoever was late with one syllable is
// about as late with the next one.

import { HighPass, LowPass } from '../dsp/biquad';

/** Between these two lies what an open mouth lets through, in hertz. */
const OPEN = { from: 500, to: 1500 };
/** The sound is looked at in stretches of about so many seconds. */
const EVERY = 0.005;

/** How loud it is behind an open mouth, from one moment to the next. */
export interface Openness {
  ms: number;
  level: number;
}

/** Takes the sound as it comes, and keeps from it what the mouth does. */
export class SyllableEar {
  private readonly filters: readonly LowPass[];
  readonly heard: Openness[] = [];

  constructor(private readonly sampleRate: number) {
    this.filters = [new HighPass(sampleRate, OPEN.from, 2), new LowPass(sampleRate, OPEN.to, 6)];
  }

  /** The next samples, which ended at `endMs`. They have to come in order and without gaps. */
  hear(samples: Float32Array, endMs: number): void {
    const clean = this.filters.reduce((sound, filter) => filter.process(sound), samples);
    const count = Math.max(1, Math.round(clean.length / this.sampleRate / EVERY));
    const size = clean.length / count;
    for (let i = 0; i < count; i += 1) {
      const [from, to] = [Math.round(i * size), Math.round((i + 1) * size)];
      let energy = 0;
      for (let k = from; k < to; k += 1) energy += clean[k]! ** 2;
      const ms = endMs - (1000 * (clean.length - (from + to) / 2)) / this.sampleRate;
      this.heard.push({ ms, level: Math.sqrt(energy / (to - from)) });
    }
  }
}

/** A moment at which the mouth opened. */
export interface Opening {
  ms: number;
  /** How much louder it became, in decibels. */
  rise: number;
  /** How loud it became, from 0 to 1. */
  level: number;
}

/** What is quieter than the loudest by so many decibels is silence. */
const DEEPEST = 40;
/** A rise by fewer decibels than this is a flicker. */
const LEAST_RISE = 2;
/** The loudness is evened out over about so many ms to both sides: a deep voice opens and closes its folds every 10. */
const EVEN = 15;
/** Where the loudest is not louder than the room by so many decibels, nobody spoke. */
const ABOVE_ROOM = 12;

const decibels = (level: number) => 20 * Math.log10(Math.max(1e-7, level));

/** The levels, each evened out with those around it. */
function evened(heard: readonly Openness[]): number[] {
  const each = (heard.at(-1)!.ms - heard[0]!.ms) / Math.max(1, heard.length - 1);
  const reach = Math.max(1, Math.round((3 * EVEN) / each));
  const weights = Array.from({ length: 2 * reach + 1 }, (_, i) =>
    Math.exp(-0.5 * (((i - reach) * each) / EVEN) ** 2),
  );
  return heard.map((_, i) => {
    let [sum, all] = [0, 0];
    weights.forEach((weight, k) => {
      const one = heard[i + k - reach];
      if (!one) return;
      sum += weight * one.level;
      all += weight;
    });
    return sum / all;
  });
}

/** Every moment at which the mouth opened, likely or not. */
export function openingsIn(heard: readonly Openness[]): Opening[] {
  if (heard.length < 10) return [];
  const levels = evened(heard);
  const most = Math.max(...levels);
  const room = [...levels].sort((a, b) => a - b)[Math.floor(levels.length / 10)]!;
  if (most <= 0 || decibels(most) - decibels(room) < ABOVE_ROOM) return [];
  const floor = Math.max(decibels(most) - DEEPEST, decibels(room) + 3);
  const loud = levels.map((level) => Math.max(floor, decibels(level)));
  const found: Opening[] = [];
  const note = (low: number, top: number) => {
    const half = (levels[low]! + levels[top]!) / 2;
    let i = low + 1;
    while (i < top && levels[i]! < half) i += 1;
    // Between the last level below the middle and the first one above it.
    const back = Math.max(0, levels[i]! - half) / Math.max(1e-12, levels[i]! - levels[i - 1]!);
    const [a, b] = [heard[i - 1]!.ms, heard[i]!.ms];
    found.push({
      ms: b - Math.min(1, back) * (b - a),
      rise: loud[top]! - loud[low]!,
      level: levels[top]! / most,
    });
  };
  let [low, top, isUp] = [0, 0, false];
  loud.forEach((now, i) => {
    if (!isUp) {
      if (now <= loud[low]!) low = i;
      else if (now - loud[low]! >= LEAST_RISE) [isUp, top] = [true, i];
    } else if (now > loud[top]!) top = i;
    else if (loud[top]! - now >= LEAST_RISE) {
      note(low, top);
      [isUp, low] = [false, i];
    }
  });
  if (isUp) note(low, top);
  return found;
}

/** A rise by so many decibels is as clear as it gets. */
const CLEAR = 12;
/** What a syllable counts that was found, by itself and for being clear, and what is lost with one that was not. */
const FOUND = { it: 1, clear: 1 };
const LOST = 0.3;
/** What is lost with a clear moment that belongs to no syllable. */
const LEFT_OVER = 0.5;
/** Before the first syllable and after the last it counts less: somebody clears their throat. */
const AT_THE_ENDS = 0.4;
/**
 * Whoever was late with one syllable may be so much more or less late with the next: so many ms, and a
 * share of the time between them. (All of these were tried out on recordings of people who speak and sing.)
 */
const FREE = { ms: 140, share: 0.12 };
/** How late or early the first one is without costing much, in ms. */
const FAR = 700;
/** So many syllables in a row may be lost, and so many moments left over between two that are found. */
const REACH = { lost: 3, over: 7 };

/**
 * Which of the moments is which syllable. The syllables come with the time at
 * which each was due. Null for one that was not heard.
 */
export function syllablesAt(
  due: readonly number[],
  openings: readonly Opening[],
): (number | null)[] {
  const n = due.length;
  const m = openings.length;
  const clear = openings.map(({ rise }) => Math.min(1, rise / CLEAR));
  /** What is lost with all moments before each, where none of them is a syllable. */
  const over = [0];
  clear.forEach((one, i) => over.push(over[i]! + LEFT_OVER * one));
  const best = due.map(() => new Float64Array(m).fill(-Infinity));
  const from = due.map(() => new Int32Array(m).fill(-1));
  let end = { worth: 0, i: -1, k: -1 };
  for (let i = 0; i < n; i += 1)
    for (let k = 0; k < m; k += 1) {
      const late = openings[k]!.ms - due[i]!;
      const its = FOUND.it + FOUND.clear * clear[k]!;
      // As the first one that was heard.
      let worth = its - LOST * i - AT_THE_ENDS * over[k]! - 0.5 * (late / FAR) ** 2;
      let before = -1;
      for (let i2 = i - 1; i2 >= Math.max(0, i - 1 - REACH.lost); i2 -= 1)
        for (let k2 = k - 1; k2 >= Math.max(0, k - 1 - REACH.over); k2 -= 1) {
          const free = FREE.ms + FREE.share * (due[i]! - due[i2]!);
          const changed = (late - (openings[k2]!.ms - due[i2]!)) / free;
          const all =
            best[i2]![k2]! +
            its -
            LOST * (i - i2 - 1) -
            (over[k]! - over[k2 + 1]!) -
            0.5 * Math.min(6, changed ** 2);
          if (all > worth) [worth, before] = [all, i2 * m + k2];
        }
      best[i]![k] = worth;
      from[i]![k] = before;
      const whole = worth - LOST * (n - 1 - i) - AT_THE_ENDS * (over[m]! - over[k + 1]!);
      if (whole > end.worth) end = { worth: whole, i, k };
    }
  const out = due.map((): number | null => null);
  let { i, k } = end;
  while (i >= 0) {
    out[i] = openings[k]!.ms;
    const before = from[i]![k]!;
    if (before < 0) break;
    [i, k] = [Math.floor(before / m), before % m];
  }
  return out;
}
