// The line of a voice, fine enough for the quickest thing a voice can do.
//
// In avaz (and in yodelling, and in many other places) the voice flips up for
// an instant and is back before one can say where it was: the high note in
// tahrir lasts between 25 and 80 thousandths of a second. The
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
//
// Rooms ring on, and what still rings of the last note mixes with the next. So
// where a moment is not clear as it is, it is looked at once more without the
// ringing (unring.ts). And the line ends where nobody sings any more and only
// the room still sounds.

import { LowPass } from '../dsp/biquad';
import { hzToMidi, midiToHz } from '../music/pitch';
import { middle, stretches, type VoicePoint } from '../voice/line';
import { Unringing } from './unring';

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
const KEPT = 7;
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
/**
 * A length into which two or three vibrations of the voice go is one of its own only if there is a tone of
 * that height in the sound, with no less than this share of it. In a voice it has fifty times as much.
 */
const HOLLOW = 0.0004;
/**
 * An octave above a note every second of its tones is there too: its first, its third and its fifth are the
 * note's own. Where the third and the fifth are as strong as this, the note is there however weak its first is.
 */
const ODD = [1, 3, 5] as const;
const STRONG = 0.01;
/** And where two of the three are, the octave above is nothing but its overtone, however well it fits. */
const OWN = 0.001;
/** Of two heights one is a whole number of times the other if no more than this is missing, in semitones. */
const WHOLE = 0.9;
/** The tone is looked for in so many of its vibrations. */
const VIBRATIONS = 4;
/** Where something fits as well as this nothing is in the way of the voice, and the ringing need not be taken out. */
const CLEAR = 0.94;
/** Two readings no further apart than this are the same one, in semitones. */
const SAME = 0.4;
/** Where so little of the sound is left without the ringing nobody sings, looked at over so many moments to either side. */
const STILL = 0.03;
const WIDE = 6;
/** But a voice can fade like a room and be there again on the same note: it was never gone, if that took no more moments than this. */
const FADED = 30;
/**
 * For an instant, where the voice breaks into its high register, every second vibration can be the stronger
 * one. Then two of them are one length, and the voice is an octave above what it seems. To take it so costs this.
 */
const DOUBLED = 0.2;
/** A moment in which nothing fits better than this is one without a voice. */
const SILENT = 0.6;
/** What it costs to begin or end a sound, to move by a semitone, and to leap, wherever to. */
const TURN = 0.45;
const MOVE = 0.4;
const LEAP = 1.1;
/** With so much silence to either side a sound has to be at least as long itself, in ms. */
const LONE = 40;
/**
 * A leap that is up and down again at once is too quick to be followed to its peak, and there the line breaks.
 * The voice has not ended if the break is no longer than this, in ms, if no moment of it has less than this
 * share of the loudness beside it, and if the voice comes back no further away than this, in semitones.
 */
const QUICK = 55;
const HELD = 0.85;
const BACK = 4;
/**
 * As the vocal folds let go of a note, or take one up, its height shoots away for an instant. Nobody sings that
 * and nobody hears it as a note: so it is left out where it lies this far, in semitones, from what is beside it.
 * It lasts for no more moments than the first number, or where it is less than half as loud, than the second.
 */
const AWAY = 1;
const INSTANT = 9;
const FADING = 16;
/**
 * And no voice falls so far, in semitones, to be back within so many moments. Where one seems to, every second
 * vibration was the stronger one: then it is an octave higher, and no more than this under what is beside it.
 */
const FALLS = 6;
const SOON = 20;
const UNDER = 2;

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

/** A height, and how well it fits, or what it costs. */
type Reading = [midi: number, value: number];

/** The readings of two sounds together. What both have counts once, at the lower of its costs. */
function joined(some: readonly Reading[], more: readonly Reading[]): Reading[] {
  const out = [...some];
  for (const [midi, cost] of more) {
    const at = out.findIndex(([other]) => Math.abs(other - midi) < SAME);
    if (at < 0) out.push([midi, cost]);
    else if (cost < out[at]![1]) out[at] = [midi, cost];
  }
  return out;
}

/** How many of the first of these points are only the voice getting hold of its note. */
function shotAway(points: readonly VoicePoint[]): number {
  const settled = points.slice(FADING, FADING + INSTANT);
  if (settled.length < INSTANT) return 0;
  const its = middle(settled.map(({ midi }) => midi));
  const loud = middle(settled.map(({ level }) => level));
  const last = points.findLastIndex(
    ({ midi, level }, i) =>
      Math.abs(midi - its) > AWAY && (i < INSTANT || (i < FADING && level < loud / 2)),
  );
  return last + 1;
}

/** A stretch of the line without the falls that no voice makes. */
function withoutFalls(points: readonly VoicePoint[]): VoicePoint[] {
  const height = (from: number, to: number) =>
    middle(points.slice(Math.max(0, from), to).map(({ midi }) => midi));
  const out: VoicePoint[] = [];
  for (let i = 0; i < points.length; i += 1) {
    out.push(points[i]!);
    if (i === 0 || points[i]!.midi > points[i - 1]!.midi - FALLS) continue;
    const back = points
      .slice(i, i + SOON + 1)
      .findIndex(({ midi }, j) => j > 0 && midi > points[i + j - 1]!.midi + FALLS);
    if (back < 0) continue;
    const beside = Math.min(height(i - SOON, i), height(i + back, i + back + SOON));
    const its = height(i, i + back);
    if (its > beside - FALLS) continue;
    out.pop();
    if (its + 12 > beside - UNDER)
      for (const point of points.slice(i, i + back)) out.push({ ...point, midi: point.midi + 12 });
    i += back - 1;
  }
  return out;
}

/** What is still needed of a sound. */
class Kept {
  sound = new Float32Array(0);
  /** All that its samples hold, added up to each of them: the energy of any stretch is a difference of two. */
  sums = new Float64Array(1);

  add(fresh: Float32Array): void {
    const { length } = this.sound;
    const sound = new Float32Array(length + fresh.length);
    sound.set(this.sound);
    sound.set(fresh, length);
    const sums = new Float64Array(sound.length + 1);
    sums.set(this.sums);
    for (let i = length; i < sound.length; i += 1) sums[i + 1] = sums[i]! + sound[i]! ** 2;
    this.sound = sound;
    this.sums = sums;
  }

  /** Forgets so many samples at its beginning. */
  drop(count: number): void {
    this.sound = this.sound.slice(count);
    this.sums = this.sums.slice(count);
  }

  energy(from: number, to: number): number {
    return to > from ? this.sums[to]! - this.sums[from]! : 0;
  }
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
  /** The sound as it is and without its ringing, and which of its samples is the first that both still have. */
  private readonly plain = new Kept();
  private readonly bare = new Kept();
  private readonly unringing: Unringing;
  private first = 0;
  /** Which sample comes next, of those that were given. */
  private given = 0;
  private readonly fits: Float32Array;
  /** For each moment: its loudness, the share of it that is not ringing, and `KEPT` readings, each a height and what it costs. */
  private levels: number[] = [];
  private shares: number[] = [];
  private readings: Float32Array[] = [];

  constructor(readonly sampleRate: number) {
    this.filter = new LowPass(sampleRate, HIGHEST, 4);
    this.every = Math.max(1, Math.floor(sampleRate / ENOUGH));
    this.rate = sampleRate / this.every;
    this.shortest = Math.floor(this.rate / TOP);
    this.longest = Math.ceil(this.rate / BOTTOM);
    this.least = Math.round(LEAST * this.rate);
    this.fits = new Float32Array(this.longest + 2);
    this.unringing = new Unringing(this.rate);
  }

  /** The next samples of the recording, one channel of them. */
  push(samples: Float32Array): void {
    const clean = this.filter.process(samples);
    const { every, given } = this;
    const skip = (every - (given % every)) % every;
    const more = Math.max(0, Math.ceil((clean.length - skip) / every));
    const fresh = new Float32Array(more);
    for (let i = 0; i < more; i += 1) fresh[i] = clean[skip + i * every]!;
    this.plain.add(fresh);
    this.bare.add(this.unringing.push(fresh));
    this.given += samples.length;
    this.look(false);
  }

  /** Looks at every moment for which there is sound enough on both sides. */
  private look(isEnd: boolean): void {
    const { rate, longest, plain, bare } = this;
    const apart = (STEP / 1000) * rate;
    // (What has lost its ringing comes a little later.)
    const end = this.first + Math.min(plain.sound.length, bare.sound.length);
    for (;;) {
      const centre = Math.round(this.levels.length * apart);
      if (isEnd ? centre >= end : centre + longest >= end) break;
      this.moment(centre - this.first);
    }
    // What lies before the next moment, and its longest vibration, is not needed any more.
    const drop = Math.round(this.levels.length * apart) - longest - 2 - this.first;
    if (drop > 0) {
      plain.drop(drop);
      bare.drop(drop);
      this.first += drop;
    }
  }

  private moment(at: number): void {
    const { plain, bare, least } = this;
    const from = Math.max(0, at - least);
    const to = Math.min(plain.sound.length, bare.sound.length, at + least);
    const energy = plain.energy(from, to);
    this.levels.push(Math.sqrt(energy / Math.max(1, to - from)));
    this.shares.push(energy > 0 ? bare.energy(from, to) / energy : 0);
    const found = new Float32Array(2 * KEPT).fill(NaN);
    this.readings.push(found);
    if (energy === 0) return;
    const asItIs = this.read(plain, at);
    const costs =
      asItIs.best >= CLEAR ? asItIs.costs : joined(this.read(bare, at).costs, asItIs.costs);
    costs.sort((a, b) => a[1] - b[1]);
    const doubled = costs.slice(0, 3).map(([midi, cost]): Reading => [midi + 12, cost + DOUBLED]);
    const all = joined(costs, doubled).sort((a, b) => a[1] - b[1]);
    for (const [i, [midi, cost]] of all.slice(0, KEPT).entries()) {
      found[2 * i] = midi;
      found[2 * i + 1] = cost;
    }
  }

  /** What repeats around a place in a sound: how well the best of it fits, and what each reading costs. */
  private read({ sound, sums }: Kept, at: number): { best: number; costs: Reading[] } {
    const { fits, shortest, longest, least } = this;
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
    const all: Reading[] = [];
    for (let lag = shortest; lag <= longest; lag += 1) {
      const [a, b, c] = [fits[lag - 1]!, fits[lag]!, fits[lag + 1]!];
      if (b < LOOSEST || b < a || b <= c) continue;
      const bend = a - 2 * b + c;
      const shift = bend < 0 ? (a - c) / (2 * bend) : 0;
      const midi = hzToMidi(this.rate / (lag + shift));
      all.push([midi, Math.min(1, b - ((a - c) * shift) / 4)]);
    }
    const its = all.filter((reading) => !this.isHollow(reading, all, at));
    const best = Math.max(0, ...its.map(([, fit]) => fit));
    const costs = its.map(([midi, fit]): Reading => [
      midi,
      1 - best + WORSE_COSTS * (best - fit) + (LOWER_COSTS * (84 - midi)) / 12,
    ]);
    for (const one of costs) {
      const above = costs.find(([midi]) => Math.abs(midi - one[0] - 12) < SAME);
      if (!above || above[1] >= one[1]) continue;
      // (Looked for without the ringing: an old note an octave lower may still be in the room.)
      const own = ODD.filter(
        (times) => this.shareOf(this.bare, midiToHz(one[0]), at, times) >= OWN,
      );
      if (own.length >= 2) one[1] -= LOWER_COSTS;
    }
    return { best, costs };
  }

  /**
   * Whether a reading is nothing but a few vibrations of a higher one, taken together. While an old note still
   * rings beside the new one, such a length fits both. But there is no tone of its height in the sound.
   */
  private isHollow([midi, fit]: Reading, all: readonly Reading[], at: number): boolean {
    let most = 1;
    for (const [other, its] of all) {
      // (One that costs more than the higher one is in nobody's way.)
      if (other <= midi || WORSE_COSTS * (fit - its) < (LOWER_COSTS * (other - midi)) / 12)
        continue;
      const times = 2 ** ((other - midi) / 12);
      const whole = Math.round(times);
      if (Math.abs(12 * Math.log2(times / whole)) < WHOLE) most = Math.max(most, whole);
    }
    if (most === 1) return false;
    const share = (times: number) => this.shareOf(this.plain, midiToHz(midi), at, times);
    return share(1) < HOLLOW && (most > 2 || share(3) + share(5) < STRONG);
  }

  /** How much of a sound around a place is one tone of a height, counted from its lowest: 1 where there is nothing else. */
  private shareOf({ sound, sums }: Kept, hz: number, at: number, times: number): number {
    const { rate } = this;
    if (times * hz > HIGHEST) return 0;
    const half = Math.round((VIBRATIONS * rate) / hz / 2);
    const from = Math.max(0, at - half);
    const to = Math.min(sound.length, at + half);
    // The sound is held against the tone, and against the same tone a quarter of a vibration later.
    const turn = (2 * Math.PI * times * hz) / rate;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    let [x, y, along, beside] = [1, 0, 0, 0];
    // What lies in the middle counts most. (Every sample turns both a step on: to ask for each cosine would take five times as long.)
    const bend = Math.PI / half;
    const [d, e] = [Math.cos(bend), Math.sin(bend)];
    let [u, v] = [Math.cos(bend * (from - at)), Math.sin(bend * (from - at))];
    for (let i = from; i < to; i += 1) {
      const value = sound[i]! * (0.5 + 0.5 * u);
      along += value * x;
      beside += value * y;
      const [nextX, nextU] = [x * c - y * s, u * d - v * e];
      y = x * s + y * c;
      v = u * e + v * d;
      x = nextX;
      u = nextU;
    }
    const energy = to > from ? sums[to]! - sums[from]! : 0;
    return energy > 0 ? (8 * (along ** 2 + beside ** 2)) / ((to - from) * energy) : 0;
  }

  /** The moments in which nobody sings and only the room still sounds. `isQuiet` are those in which not even that is left. */
  private still(isQuiet: readonly boolean[]): boolean[] {
    const { levels, shares, readings } = this;
    const all = new Float64Array(levels.length + 1);
    const its = new Float64Array(levels.length + 1);
    levels.forEach((level, k) => {
      all[k + 1] = all[k]! + level ** 2;
      its[k + 1] = its[k]! + level ** 2 * shares[k]!;
    });
    const isStill = levels.map((_, k) => {
      const from = Math.max(0, k - WIDE);
      const to = Math.min(levels.length, k + WIDE + 1);
      return its[to]! - its[from]! < STILL * (all[to]! - all[from]!);
    });
    for (let from = isStill.indexOf(true); from > 0;) {
      const to = isStill.indexOf(false, from);
      if (to < 0) break;
      const isTheSame = Math.abs(readings[from - 1]![0]! - readings[to]![0]!) <= AWAY;
      if (to - from <= FADED && isTheSame && !isQuiet[to]) isStill.fill(false, from, to);
      from = isStill.indexOf(true, to);
    }
    return isStill;
  }

  /** Whether the voice has only leapt between two points, and did not end. */
  private goesOn(a: VoicePoint, b: VoicePoint): boolean {
    const between = this.levels.slice(a.ms / STEP + 1, b.ms / STEP);
    return (
      b.ms - a.ms <= QUICK &&
      Math.abs(b.midi - a.midi) < BACK &&
      Math.min(...between) >= HELD * Math.min(a.level, b.level)
    );
  }

  /** The line. Where there is no voice there is no point. */
  line(): VoicePoint[] {
    this.bare.add(this.unringing.push(new Float32Array(0), true));
    this.look(true);
    const { levels, readings } = this;
    const count = levels.length;
    const loud = [...levels].sort((a, b) => a - b)[Math.floor(count * 0.95)] ?? 0;
    const near = loudestNear(levels, NEAR);
    const isQuiet = levels.map((level, k) => level < Math.max(loud * QUIET, near[k]! * RINGS));
    const isStill = this.still(isQuiet);
    // The cheapest way through all of it, from moment to moment. Reading 0 is silence.
    const ways = KEPT + 1;
    const came = new Uint8Array(count * ways);
    let before = new Float64Array(ways).fill(Infinity);
    let now = new Float64Array(ways);
    before[0] = 0;
    for (let k = 0; k < count; k += 1) {
      const here = readings[k]!;
      const there = readings[k - 1];
      const isSilent = isQuiet[k]! || isStill[k]!;
      for (let j = 0; j < ways; j += 1) {
        const midi = j === 0 ? NaN : here[2 * j - 2]!;
        now[j] = Infinity;
        if (j > 0 && (isSilent || Number.isNaN(midi))) continue;
        const own = j === 0 ? (isSilent ? 0 : SILENT) : here[2 * j - 1]!;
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
    line.reverse();
    const all: VoicePoint[][] = [];
    for (const next of stretches(line, LONE)) {
      const last = all.at(-1);
      if (last && this.goesOn(last.at(-1)!, next[0]!)) last.push(...next);
      else all.push(next);
    }
    // What is all alone and shorter than any syllable was a noise.
    return all
      .filter((all) => all.at(-1)!.ms - all[0]!.ms >= LONE)
      .map(withoutFalls)
      .flatMap((all) =>
        all.slice(shotAway(all), all.length - shotAway([...all].reverse()) || undefined),
      );
  }
}

/** The line of a sound that is there in one piece. */
export function fineLine(sound: Float32Array, sampleRate: number): VoicePoint[] {
  const ear = new FineEar(sampleRate);
  const some = 5 * sampleRate;
  for (let at = 0; at < sound.length; at += some) ear.push(sound.subarray(at, at + some));
  return ear.line();
}
