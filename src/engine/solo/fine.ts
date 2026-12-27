// The line of a voice, fine enough for the quickest thing a voice can do.
//
// In Persian singing (and in yodelling, and in many other places) the voice
// flips up for an instant and is back before one can say where it was: the
// high note of a tahrir lasts between 25 and 80 thousandths of a second. The
// ear that listens while somebody sings (voice/ear.ts) looks at 43 thousandths
// at a time, because that makes it sure. Through such a window the flip is a
// smear.
//
// So a recording is looked at a second way, which can only be done afterwards.
// To find how long one vibration lasts, no more is needed than two of them,
// one after the other: the second is the first over again. For a voice in the
// middle of its range two vibrations are over in eight thousandths of a second.
// Each moment, two hundred of them to a second, is asked for every length at
// which what follows repeats what came before. A reading from so little is
// often wrong by itself: noise repeats by accident, and two vibrations repeat
// as well as one. But all moments together have only one line through them that
// neither leaps without need nor leaves a good reading out, and that line is
// looked for with the whole recording in view.

import { LowPass } from '../dsp/biquad';
import { hzToMidi } from '../music/pitch';
import type { VoicePoint } from '../voice/line';

/** From one moment to the next, in ms. */
export const STEP = 5;

/** Everything above this is taken away before looking, in hertz: some overtones have to stay, for they make a vibration plain. */
const HIGHEST = 2400;
/** The highest and the lowest pitch looked for, in hertz. */
const TOP = 1150;
const BOTTOM = 70;
/** Samples a second that are enough for what is left. */
const ENOUGH = 11_000;
/** At least so much sound is laid over what follows it, in seconds: one vibration, and never less than this. */
const LEAST = 0.0065;
/** A fit looser than this is not kept. 1 is a perfect one. */
const LOOSEST = 0.5;
/** How many readings are kept of each moment. */
const KEPT = 5;
/** Below this share of the loudest anywhere there is no voice, and below this one of the loudest near by: the room, and what still rings in it. */
const QUIET = 0.012;
const RINGS = 0.045;
/** Near by is within so many moments on either side: most of a second. */
const NEAR = 150;

/**
 * What repeats after one vibration also repeats after two, an octave lower: of fits about as good the
 * highest is right. But only of those about as good. Where the mouth makes one overtone much stronger than
 * the rest, the sound nearly repeats after each of its vibrations too, and nearly is not enough.
 */
const LOWER_COSTS = 0.07;
const WORSE_COSTS = 2.5;
/** A moment in which nothing fits better than this is one without a voice. */
const SILENT = 0.5;
/** What it costs to begin or end a sound, to move by a semitone, and to leap, wherever to. */
const TURN = 0.45;
const MOVE = 0.4;
const LEAP = 1.1;

/** For each value the largest within `reach` places on either side. */
function loudestNear(values: readonly number[], reach: number): Float32Array {
  const out = new Float32Array(values.length);
  /** The places that may still be the largest for some place to come: each larger than those after it. */
  const waiting: number[] = [];
  let first = 0;
  let next = 0;
  for (let i = 0; i < values.length; i += 1) {
    for (; next < values.length && next <= i + reach; next += 1) {
      while (waiting.length > first && values[waiting.at(-1)!]! <= values[next]!) waiting.pop();
      waiting.push(next);
    }
    while (waiting[first]! < i - reach) first += 1;
    out[i] = values[waiting[first]!]!;
  }
  return out;
}

/** Takes a recording piece by piece, and tells the line when all of it is there. */
export class FineEar {
  private readonly filter: LowPass;
  /** One sample in so many is kept. */
  private readonly every: number;
  private readonly rate: number;
  /** The shortest and the longest vibration looked for, in samples. */
  private readonly shortest: number;
  private readonly longest: number;
  private readonly least: number;
  /** What is still needed of the sound, and which of its samples is the first of it. */
  private sound = new Float32Array(0);
  private first = 0;
  /** All that its samples hold, added up to each of them: the energy of any stretch is a difference of two. */
  private sums = new Float64Array(1);
  /** Which sample comes next, of those that were given. */
  private given = 0;
  private readonly fits: Float32Array;
  /** For each moment: its loudness, and `KEPT` readings, each a height and what it costs. */
  private levels: number[] = [];
  private readings: Float32Array[] = [];

  constructor(readonly sampleRate: number) {
    this.filter = new LowPass(sampleRate, HIGHEST, 4);
    this.every = Math.max(1, Math.floor(sampleRate / ENOUGH));
    this.rate = sampleRate / this.every;
    this.shortest = Math.floor(this.rate / TOP);
    this.longest = Math.ceil(this.rate / BOTTOM);
    this.least = Math.round(LEAST * this.rate);
    this.fits = new Float32Array(this.longest + 2);
  }

  /** The next samples of the recording, one channel of them. */
  push(samples: Float32Array): void {
    const clean = this.filter.process(samples);
    const { every, given } = this;
    const skip = (every - (given % every)) % every;
    const more = Math.max(0, Math.ceil((clean.length - skip) / every));
    const all = new Float32Array(this.sound.length + more);
    all.set(this.sound);
    for (let i = 0; i < more; i += 1) all[this.sound.length + i] = clean[skip + i * every]!;
    this.sound = all;
    this.sums = new Float64Array(all.length + 1);
    for (let i = 0; i < all.length; i += 1) this.sums[i + 1] = this.sums[i]! + all[i]! ** 2;
    this.given += samples.length;
    this.look(false);
  }

  /** Looks at every moment for which there is sound enough on both sides. */
  private look(isEnd: boolean): void {
    const { rate, longest } = this;
    const apart = (STEP / 1000) * rate;
    const end = this.first + this.sound.length;
    for (;;) {
      const centre = Math.round(this.levels.length * apart);
      if (isEnd ? centre >= end : centre + longest >= end) break;
      this.moment(centre);
    }
    // What lies before the next moment, and its longest vibration, is not needed any more.
    const drop = Math.round(this.levels.length * apart) - longest - 2 - this.first;
    if (drop > 0) {
      this.sound = this.sound.slice(drop);
      this.sums = this.sums.slice(drop);
      this.first += drop;
    }
  }

  private moment(centre: number): void {
    const { sound, sums, first, fits, shortest, longest, least } = this;
    const at = centre - first;
    const from = Math.max(0, at - least);
    const to = Math.min(sound.length, at + least);
    const energy = to > from ? sums[to]! - sums[from]! : 0;
    this.levels.push(Math.sqrt(energy / Math.max(1, to - from)));
    const found = new Float32Array(2 * KEPT).fill(NaN);
    this.readings.push(found);
    if (energy === 0) return;
    for (let lag = shortest - 1; lag <= longest + 1; lag += 1) {
      const wide = Math.max(least, lag);
      const a = at - ((wide + lag) >> 1);
      if (a < 0 || a + wide + lag > sound.length) {
        fits[lag] = 0;
        continue;
      }
      let both = 0;
      for (let i = a; i < a + wide; i += 1) both += sound[i]! * sound[i + lag]!;
      const energies = (sums[a + wide]! - sums[a]!) * (sums[a + wide + lag]! - sums[a + lag]!);
      fits[lag] = energies > 0 ? both / Math.sqrt(energies) : 0;
    }
    const all: [midi: number, fit: number][] = [];
    for (let lag = shortest; lag <= longest; lag += 1) {
      const [a, b, c] = [fits[lag - 1]!, fits[lag]!, fits[lag + 1]!];
      if (b < LOOSEST || b < a || b <= c) continue;
      const bend = a - 2 * b + c;
      const shift = bend < 0 ? (a - c) / (2 * bend) : 0;
      const midi = hzToMidi(this.rate / (lag + shift));
      all.push([midi, Math.min(1, b - ((a - c) * shift) / 4)]);
    }
    const best = Math.max(...all.map(([, fit]) => fit));
    const costs = all
      .map(([midi, fit]): [number, number] => [
        midi,
        1 - best + WORSE_COSTS * (best - fit) + (LOWER_COSTS * (84 - midi)) / 12,
      ])
      .sort((a, b) => a[1] - b[1]);
    for (const [i, [midi, cost]] of costs.slice(0, KEPT).entries()) {
      found[2 * i] = midi;
      found[2 * i + 1] = cost;
    }
  }

  /** The line. Where there is no voice there is no point. */
  line(): VoicePoint[] {
    this.look(true);
    const { levels, readings } = this;
    const count = levels.length;
    const loud = [...levels].sort((a, b) => a - b)[Math.floor(count * 0.95)] ?? 0;
    const near = loudestNear(levels, NEAR);
    // The cheapest way through all of it, from moment to moment. Reading 0 is silence.
    const ways = KEPT + 1;
    const came = new Uint8Array(count * ways);
    let before = new Float64Array(ways).fill(Infinity);
    let now = new Float64Array(ways);
    before[0] = 0;
    for (let k = 0; k < count; k += 1) {
      const here = readings[k]!;
      const there = readings[k - 1];
      const isQuiet = levels[k]! < Math.max(loud * QUIET, near[k]! * RINGS);
      for (let j = 0; j < ways; j += 1) {
        const midi = j === 0 ? NaN : here[2 * j - 2]!;
        now[j] = Infinity;
        if (j > 0 && (isQuiet || Number.isNaN(midi))) continue;
        const own = j === 0 ? (isQuiet ? 0 : SILENT) : here[2 * j - 1]!;
        for (let i = 0; i < ways; i += 1) {
          if (before[i] === Infinity) continue;
          const way =
            (i === 0) !== (j === 0)
              ? TURN
              : j === 0
                ? 0
                : Math.min(LEAP, MOVE * Math.abs(midi - there![2 * i - 2]!));
          if (before[i]! + way + own < now[j]!) {
            now[j] = before[i]! + way + own;
            came[k * ways + j] = i;
          }
        }
      }
      [before, now] = [now, before];
    }
    const line: VoicePoint[] = [];
    let at = before.reduce((best, cost, i) => (cost < before[best]! ? i : best), 0);
    for (let k = count - 1; k >= 0; k -= 1) {
      if (at > 0) line.push({ ms: k * STEP, midi: readings[k]![2 * at - 2]!, level: levels[k]! });
      at = came[k * ways + at]!;
    }
    return line.reverse();
  }
}

/** The line of a sound that is there in one piece. */
export function fineLine(sound: Float32Array, sampleRate: number): VoicePoint[] {
  const ear = new FineEar(sampleRate);
  const some = 5 * sampleRate;
  for (let at = 0; at < sound.length; at += some) ear.push(sound.subarray(at, at + some));
  return ear.line();
}
