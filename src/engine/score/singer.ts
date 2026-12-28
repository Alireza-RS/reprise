// One person who sings, made out of a few seconds in which a real singer held
// an "ah" as still as they could (borrowed/singers).
//
// The notes of a singer do not stand beside each other like the keys of a
// piano: the voice goes from one to the next, and what lies between them is
// sung as well. So there is no recording of a note here that could be played.
// There is a line instead, which says for every thousandth of a second of a
// breath how high the voice is and how loud, and there are the single waves of
// the recording. They are set down one after the other, as far apart as the
// line asks for at that moment. The vowel lies in the shape of the waves and
// the height in the distance between them, so a voice can slide, sway, grow and
// fade, and is still the same voice.
//
// It sings on "ah" only: what a word sounds like lies in no recording that is
// free to use. But a new syllable is heard, as a short dip in loudness.

import { dice } from '../random';
import type { Singer } from './players';
import type { Swell } from './playing';

/** An "ah" that somebody held at one height (scripts/singers.py). Its waves are all of the same length. */
export interface Held {
  samples: Float32Array;
  key: number;
  /** Of how many samples each wave is, and how many waves there are. */
  period: number;
  count: number;
}

/** Everything that is there of a singer. */
export interface Recording {
  tones: readonly Held[];
  /** By how many decibels each key has to be turned up, from this one on, so that all of them are as loud. */
  turned: { from: number; by: readonly number[] };
}

export interface SungNote {
  /** In seconds from the beginning of the breath. It lasts until the next one begins, or until the voice stops. */
  at: number;
  lasts: number;
  key: number;
  /** In decibels against an ordinary note. */
  loud: number;
  swell?: Swell;
  /** A syllable begins with it. */
  isNew: boolean;
}

/** What somebody sings without a pause. */
export interface Breath {
  notes: readonly SungNote[];
  /** No two breaths sway alike: this decides how. */
  seed: number;
}

/** One of several people who sing, with what sets them apart. */
export interface Person {
  /** Behind the name of the kind of voice, the recordings of somebody else than the first one. */
  file: string;
  /** How a voice sways once a note has begun: so many half steps to each side, and so many times a second. */
  wide: number;
  quick: number;
  /** The same recordings in a smaller head, or in a larger one: all that is in the vowel lies so many times as high. */
  bright: number;
}

/** Of how many people with each kind of voice there are recordings. Each but the first has a number behind the name. */
const PEOPLE: Readonly<Record<Singer, number>> = {
  soprano: 3,
  alto: 2,
  tenor: 2,
  baritone: 2,
  basso: 2,
};
/** A woman's voice sways a little further than a man's, and a little faster (so did the two with whom this was tried out). */
const SWAY = { high: { wide: 0.95, quick: 5.6 }, low: { wide: 0.8, quick: 5.3 } };
/** No two people do that alike, and whoever has the recordings of another is made a little smaller or larger. */
const OTHERS = [
  { wide: 1, quick: 1, bright: 1 },
  { wide: 0.85, quick: 1.07, bright: 1.06 },
  { wide: 1.08, quick: 0.95, bright: 0.95 },
];

/** The first, second, third … of those who sing with one kind of voice. */
export function personOf(voice: Singer, which = 0): Person {
  const { wide, quick } = voice === 'soprano' || voice === 'alto' ? SWAY.high : SWAY.low;
  const recorded = which % PEOPLE[voice];
  const other = OTHERS[which % OTHERS.length]!;
  return {
    file: recorded > 0 ? `-${recorded + 1}` : '',
    wide: wide * other.wide,
    quick: quick * other.quick,
    bright: which < PEOPLE[voice] ? 1 : OTHERS[1 + (which % 2)]!.bright,
  };
}

/** How high and how loud a voice is, so many times a second, and when each of its waves begins, in seconds. */
export interface Line {
  keys: Float32Array;
  loud: Float32Array;
  waves: Float64Array;
}
const RATE = 1000;

/** Rises from 0 to 1 while `x` does, without a corner at either end. */
const eased = (x: number): number => {
  const at = Math.min(1, Math.max(0, x));
  return at * at * (3 - 2 * at);
};
/** The same with a still softer beginning and end. */
const slid = (x: number): number => x * x * x * (x * (6 * x - 15) + 10);
const timesOf = (decibels: number): number => 10 ** (decibels / 20);

/** The mean of what lies around each value, over so many seconds. Twice, so that no corner is left. */
function smoothed(values: Float32Array, seconds: number): Float32Array {
  const half = Math.max(1, Math.round((seconds * RATE) / 4));
  const once = (from: Float32Array): Float32Array => {
    const last = from.length - 1;
    const at = (i: number) => from[Math.min(last, Math.max(0, i))]!;
    let sum = 0;
    for (let i = -half; i <= half; i += 1) sum += at(i);
    return from.map((_, i) => {
      const mean = sum / (2 * half + 1);
      sum += at(i + half + 1) - at(i - half);
      return mean;
    });
  };
  return once(once(values));
}

/** Something that wavers by chance, over so many seconds, by as much as this on average. */
function wavering(count: number, seconds: number, by: number, roll: () => number): Float32Array {
  const spare = Math.round(seconds * RATE);
  const noise = new Float32Array(count + 2 * spare).map(() => roll() + roll() + roll() - 1.5);
  const out = smoothed(noise, seconds).subarray(spare, spare + count);
  // (Three dice have a spread of a half. Over so many values their mean has as much less.)
  const spread = 0.5 * Math.sqrt(4 / (3 * (seconds * RATE)));
  return out.map((one) => (one / spread) * by);
}

/** From one note to another a voice takes this long, in seconds, and a little longer for each half step. Nearly two thirds of it lie before the beat. */
const GLIDES = 0.075;
const GLIDES_ON = 0.0035;
const BEFORE = 0.62;
/** Where it leaps it goes past the note, by so much of the way and never more than this, and comes back within an eighth of a second. */
const LEAP = 2;
const PAST = 0.05;
const MOST_PAST = 0.3;
const COMES_BACK = 0.12;
/** The first note of a breath is come at from so many half steps below, in so many seconds. */
const BELOW = 0.45;
const COMES_UP = 0.11;
/** So long a voice takes to be there, and to be gone. */
const SPEAKS = 0.08;
const STOPS = 0.16;
/** How much softer it is for a moment, and for how long: where a key is sung once more, for a new syllable, and from note to note on the same one. */
const DIPS = {
  again: { by: -9, wide: 0.09 },
  syllable: { by: -6, wide: 0.075 },
  slur: { by: -2.2, wide: 0.1 },
};
/** A slur over a wide step dips a little more, by so much for each half step. And a dip comes so long before the beat. */
const DIPS_ON = 0.06;
const EARLY = 0.02;
/** The unrest of a voice that holds still, in half steps: from moment to moment, and slowly. */
const RESTLESS = 0.045;
const DRIFTS = 0.04;
/** With the height the loudness sways by so many decibels. */
const SWAYS_LOUD = 0.9;

/** How a voice goes through the notes of a breath. */
export function lineOf({ notes, seed }: Breath, sway: Pick<Person, 'wide' | 'quick'>): Line {
  const end = notes.reduce((last, { at, lasts }) => Math.max(last, at + lasts), 0);
  const count = Math.max(2, Math.ceil(end * RATE) + 1);
  const frame = (seconds: number) => Math.min(count, Math.max(0, Math.round(seconds * RATE)));
  const keys = new Float32Array(count);
  let level: Float32Array = new Float32Array(count);
  const sways = new Float32Array(count);
  notes.forEach(({ at, lasts, key, loud, swell = [] }, i) => {
    const from = i === 0 ? 0 : frame(at);
    const to = i === notes.length - 1 ? count : frame(notes[i + 1]!.at);
    const wide = Math.min(1, Math.max(0.3, (lasts + 0.1) / 0.7));
    const steps = [{ at: 0, times: 1 }, ...swell];
    for (let f = from, step = 1; f < to; f += 1) {
      const since = f / RATE - at;
      while (step < steps.length && steps[step]!.at < since) step += 1;
      const [a, b] = [steps[step - 1]!, steps[step]];
      const part = b ? (since - a.at) / Math.max(1e-6, b.at - a.at) : 0;
      keys[f] = key;
      level[f] =
        loud + 20 * Math.log10(a.times * (b ? (b.times / a.times) ** Math.max(0, part) : 1));
      sways[f] = wide * (0.35 + 0.65 * eased((since - 0.02) / 0.24));
    }
  });
  level = smoothed(level, 0.12);
  // From note to note.
  const dips = new Float32Array(count);
  notes.forEach((to, i) => {
    const from = notes[i - 1];
    if (!from) return;
    const step = to.key - from.key;
    // (Quick notes leave less time for it.)
    const room = Math.min(from.lasts, to.lasts);
    const long = Math.min(GLIDES + GLIDES_ON * Math.abs(step), 0.9 * room);
    const begins = to.at - BEFORE * long;
    for (let f = frame(begins); f < frame(begins + long); f += 1)
      keys[f] = from.key + step * slid(Math.min(1, Math.max(0, (f / RATE - begins) / long)));
    const past = Math.sign(step) * Math.min(MOST_PAST, PAST * Math.abs(step));
    if (Math.abs(step) >= LEAP)
      for (let f = frame(begins + long); f < frame(begins + long + COMES_BACK); f += 1) {
        const since = f / RATE - begins - long;
        keys[f]! += past * Math.sin((Math.PI * since) / COMES_BACK) * Math.exp(-since / 0.07);
      }
    const { by, wide } = step === 0 ? DIPS.again : to.isNew ? DIPS.syllable : DIPS.slur;
    const deep = by - (step !== 0 && !to.isNew ? DIPS_ON * Math.abs(step) : 0);
    const reach = Math.min(wide, 0.6 * room);
    for (let f = frame(to.at - EARLY - reach); f < frame(to.at - EARLY + reach); f += 1)
      dips[f]! += deep * (0.5 + 0.5 * Math.cos((Math.PI * (f / RATE - to.at + EARLY)) / reach));
  });
  const roll = dice(seed);
  const pace = wavering(count, 0.6, 0.26, roll);
  const restless = wavering(count, 0.12, RESTLESS, roll);
  const drifts = wavering(count, 1.2, DRIFTS, roll);
  const wide = smoothed(sways, 0.12);
  const speaks = Math.min(SPEAKS, 0.3 * end);
  const stops = Math.min(STOPS, 0.35 * end);
  const loud = new Float32Array(count);
  let turned = roll();
  for (let f = 0; f < count; f += 1) {
    const at = f / RATE;
    turned += (sway.quick + pace[f]!) / RATE;
    const comes = Math.sin((Math.PI / 2) * Math.min(1, at / speaks)) ** 2;
    const goes = Math.max(0, Math.sin((Math.PI / 2) * Math.min(1, (end - at) / stops))) ** 1.5;
    const swings = wide[f]! * Math.sin(2 * Math.PI * turned + 0.7);
    loud[f] = comes * goes * timesOf(level[f]! + dips[f]! + SWAYS_LOUD * swings);
    keys[f]! +=
      sway.wide * wide[f]! * Math.sin(2 * Math.PI * turned) +
      restless[f]! +
      drifts[f]! -
      BELOW * Math.max(0, 1 - at / COMES_UP) ** 2;
  }
  const waves: number[] = [];
  for (let at = 0; at < end; at += 1 / hzOf(between(keys, at))) waves.push(at);
  return { keys, loud, waves: Float64Array.from(waves) };
}

const hzOf = (key: number): number => 440 * 2 ** ((key - 69) / 12);

function between(values: Float32Array, seconds: number): number {
  const at = seconds * RATE;
  const i = Math.min(values.length - 2, Math.floor(at));
  return values[i]! + (values[i + 1]! - values[i]!) * Math.min(1, at - i);
}

/** Between two recordings a voice has something of both, but close to one of them only that one. */
const NEAR = 0.15;
/** Above its highest recording the waves are run faster, by so much of what is missing: a voice gets brighter there. */
const BRIGHTER = 0.75;
/** Where a recording comes to its end it is taken up again further in front: over so many waves the one makes way for the other. */
const MAKES_WAY = 12;
/** Then so much of it is heard before the next time, and always from another place on. */
const STRETCH = 0.6;

/**
 * What is heard of a breath from one sample to another, counted from its beginning, at so many
 * samples a second. Whatever is asked for, the same moment sounds the same: stretches that are made
 * one by one fit together.
 */
export function sing(
  { keys, loud, waves }: Line,
  { tones, turned }: Recording,
  how: { from: number; to: number; rate: number; seed: number; bright?: number },
): Float32Array<ArrayBuffer> {
  const { from, to, rate, seed, bright = 1 } = how;
  const out = new Float32Array(to - from);
  /** Where in its recording a voice takes up a tone, each time anew. */
  const places = new Map<number, number>();
  const placeOf = (tone: number, turn: number, room: number): number => {
    const id = 97 * turn + tone;
    const known = places.get(id);
    if (known !== undefined) return known;
    const place = Math.floor(dice(seed + 7919 * id)() * room);
    places.set(id, place);
    return place;
  };
  const longest = 1 / hzOf(tones[0]!.key) / Math.min(1, bright);
  let first = 0;
  for (let step = waves.length; step >= 1; step = step >> 1)
    while (first + step < waves.length && waves[first + step]! * rate < from - longest * rate)
      first += step;
  for (let w = first; w < waves.length; w += 1) {
    const at = waves[w]!;
    if (at * rate > to + longest * rate) break;
    const key = between(keys, at);
    const strong = between(loud, at) * timesOf(evenedBy(key));
    if (strong < 1e-4) continue;
    const above = tones.findIndex((tone) => tone.key > key);
    const upper = above < 0 ? tones.length - 1 : above;
    const lower = Math.max(0, above < 0 ? upper : above - 1);
    const [low, high] = [tones[lower]!, tones[upper]!];
    const share =
      low === high ? 1 : eased(((key - low.key) / (high.key - low.key) - NEAR) / (1 - 2 * NEAR));
    if (share > 0.01) set(upper, share);
    if (low !== high && share < 0.99) set(lower, 1 - share);

    function set(which: number, much: number): void {
      const tone = tones[which]!;
      const hz = hzOf(tone.key);
      const faster = key > tone.key && which === tones.length - 1;
      const speed = bright * (faster ? 2 ** (((key - tone.key) / 12) * BRIGHTER) : 1);
      const gain = strong * much * (hz / hzOf(key)) * Math.sqrt(speed);
      // The recording goes on in its own time, however far apart its waves are set down.
      const usable = tone.count - 6;
      const stretch = Math.max(1, Math.floor((usable - MAKES_WAY) * STRETCH));
      const room = Math.max(1, usable - MAKES_WAY - stretch);
      const gone = at * hz;
      const turn = Math.floor(gone / stretch);
      const inside = Math.floor(gone - turn * stretch);
      const comes = turn > 0 ? Math.min(1, inside / MAKES_WAY) : 1;
      if (comes > 0) grain(3 + placeOf(which, turn, room) + inside, comes);
      if (comes < 1) grain(3 + placeOf(which, turn - 1, room) + stretch + inside, 1 - comes);

      /** Sets down one wave, with half of each of its neighbours on both sides. */
      function grain(wave: number, times: number): void {
        const { samples, period } = tone;
        const half = 1 / (hz * speed);
        const begin = Math.max(from, Math.ceil((at - half) * rate));
        const end = Math.min(to, Math.floor((at + half) * rate) + 1);
        const pace = (hz * period * speed) / rate;
        const turns = Math.PI / (half * rate);
        // The window is a cosine, worked out from step to step.
        const twice = 2 * Math.cos(turns);
        let now = Math.cos((begin - at * rate) * turns);
        let before = Math.cos((begin - 1 - at * rate) * turns);
        let place = wave * period + (begin - at * rate) * pace;
        for (let s = begin; s < end; s += 1) {
          const i = Math.floor(place);
          const part = place - i;
          const [a, b, c, d] = [samples[i - 1]!, samples[i]!, samples[i + 1]!, samples[i + 2]!];
          const value =
            b +
            0.5 *
              part *
              (c - a + part * (2 * a - 5 * b + 4 * c - d + part * (3 * (b - c) + d - a)));
          out[s - from]! += gain * times * (0.5 + 0.5 * now) * value;
          const next = twice * now - before;
          before = now;
          now = next;
          place += pace;
        }
      }
    }
  }
  return out;

  function evenedBy(key: number): number {
    const at = Math.min(turned.by.length - 1.001, Math.max(0, key - turned.from));
    const i = Math.floor(at);
    return turned.by[i]! + (at - i) * (turned.by[i + 1]! - turned.by[i]!);
  }
}

// ---- where somebody breathes ---------------------------------------------------------

/** A note of a part, as it stands in a piece: in seconds from its beginning. */
export interface Asked {
  at: number;
  dur: number;
  key: number;
  /** In decibels against an ordinary note. */
  loud: number;
  swell?: Swell;
  /** A syllable begins with it. */
  isNew: boolean;
  /** Which of two voices it stands in that share a staff. */
  voice: number;
  /** A trill or the like: so many seconds after its beginning it goes so many keys up or down. */
  steps?: readonly { at: number; by: number }[];
}

/** What a note has of a breath: from one moment of it to another, in seconds from its beginning. */
export interface Stretch {
  breath: Breath;
  from: number;
  to: number;
}

/** A gap shorter than this between two notes is none, in seconds. */
const HAIR = 0.03;
/**
 * Where nothing is written that says where to breathe, somebody does it after so many seconds at the
 * soonest, at the end of a note that is long for this line and before a new syllable. After so many
 * more any note will do. For the breath a little is taken from the end of the note.
 */
const LASTS = 5;
const AT_MOST = 9;
const LONG = 1.4;
const TAKES = 0.28;

/** The notes that a note consists of: more than one where it has a trill. */
function stepsOf(one: Asked, begins: number, lasts: number): SungNote[] {
  const { at, key, loud, swell, isNew, steps = [] } = one;
  const from = at - begins;
  if (steps.length < 2) return [{ at: from, lasts, key, loud, isNew, ...(swell ? { swell } : {}) }];
  const grown = (seconds: number): number =>
    20 * Math.log10(swell?.findLast((step) => step.at <= seconds)?.times ?? 1);
  return steps.map((step, i) => ({
    at: from + step.at,
    lasts: (steps[i + 1]?.at ?? lasts) - step.at,
    key: key + step.by,
    loud: loud + grown(step.at),
    isNew: isNew && i === 0,
  }));
}

/**
 * Who sings alone has one note at a time: the highest of a chord, and of two voices on one staff
 * the first one, or the second while that is silent. Says what each note has of which breath, or
 * nothing where it is not sung.
 */
export function breathsOf(asked: readonly Asked[]): (Stretch | undefined)[] {
  const out: (Stretch | undefined)[] = asked.map(() => undefined);
  const byTime = (a: number, b: number) => asked[a]!.at - asked[b]!.at;
  const voices = [...new Set(asked.map(({ voice }) => voice))].sort((a, b) => a - b);
  let sung: number[] = [];
  for (const voice of voices) {
    const own: number[] = [];
    const its = asked.flatMap((one, i) => (one.voice === voice ? [i] : []));
    let after = 0;
    for (const i of its.sort((a, b) => byTime(a, b) || asked[b]!.key - asked[a]!.key)) {
      const { at, dur } = asked[i]!;
      const last = own.at(-1);
      if (last !== undefined && at < asked[last]!.at + asked[last]!.dur - HAIR) continue;
      // What the first voice sings already, from the first note on that is not over by then.
      while (after < sung.length && asked[sung[after]!]!.at + asked[sung[after]!]!.dur <= at + HAIR)
        after += 1;
      const other = sung[after];
      if (other !== undefined && asked[other]!.at < at + dur - HAIR) continue;
      own.push(i);
    }
    sung = [...sung, ...own].sort(byTime);
  }
  const lengths = sung.map((i) => asked[i]!.dur).sort((a, b) => a - b);
  const usual = lengths[lengths.length >> 1] ?? 0;
  let own: number[] = [];
  const over = (isBreathing = false) => {
    if (own.length === 0) return;
    const begins = asked[own[0]!]!.at;
    const places = own.map((i, k) => {
      const { at, dur } = asked[i]!;
      const next = own[k + 1];
      const until = at + dur - (isBreathing ? Math.min(TAKES, 0.35 * dur) : 0);
      return { from: at - begins, to: (next === undefined ? until : asked[next]!.at) - begins };
    });
    const notes = own.flatMap((i, k) =>
      stepsOf(asked[i]!, begins, places[k]!.to - places[k]!.from),
    );
    const breath = { notes, seed: Math.round(begins * 1000) + 131 * Math.round(notes[0]!.key) };
    own.forEach((i, k) => (out[i] = { breath, ...places[k]! }));
    own = [];
  };
  sung.forEach((i, k) => {
    own.push(i);
    const next = sung[k + 1];
    if (next === undefined) return over();
    const { at, dur } = asked[i]!;
    if (asked[next]!.at - at - dur > HAIR) return over();
    const since = at + dur - asked[own[0]!]!.at;
    const isLong = dur >= LONG * usual || since > AT_MOST;
    if (since > LASTS && isLong && asked[next]!.isNew) over(true);
  });
  return out;
}

/** The same breath, so many times as fast. */
export const atPaceOf = ({ notes, seed }: Breath, pace: number): Breath => ({
  seed,
  notes: notes.map(({ swell, ...note }) => ({
    ...note,
    at: note.at / pace,
    lasts: note.lasts / pace,
    ...(swell ? { swell: swell.map(({ at, times }) => ({ at: at / pace, times })) } : {}),
  })),
});
