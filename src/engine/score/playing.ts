// What stands on a page is not yet music. Struck to the thousandth of a second,
// and all keys alike, it sounds like a machine. This puts in what every pianist
// does without thinking about it: the tune stands in front, notes above others
// are a little louder, the pedal lets a harmony ring until the next one comes,
// and the end of the piece slows down as a runner does who is about to stop
// (Friberg and Sundberg, 1999, https://doi.org/10.1121/1.426687).

import { dice } from '../random';
import { levelBy, timesOf, type Level } from './loudness';
import type { Instrument } from './players';

/** What a key is struck for: the tune, by itself or over something else, the other notes on the page, and the low notes and chords that go with a tune of chord letters. */
export type Part = 'alone' | 'tune' | 'other' | 'low' | 'chord';

export interface Key {
  /** When it is struck and how long it is held, in seconds. */
  at: number;
  dur: number;
  /** When it is over on the page, where a finger lets go a little earlier. */
  over?: number;
  midi: number;
  part: Part;
  /** Who plays it, where it is not the piano: no pedal holds such a note, and it ends where it is written to end. */
  as?: Instrument;
  /** How loud the page wants it, in decibels above or below an ordinary stroke, from its beginning to its end. */
  loud?: readonly Level[];
  /** One of the little notes before a big one. */
  isLittle?: boolean;
  /** It has a dot, and the pedal is not to hold what the finger lets go. */
  isDotted?: boolean;
}

/** How a note that is held grows and fades: so many seconds after its beginning it is so many times as loud as there. */
export type Swell = readonly { at: number; times: number }[];

export interface Struck extends Key {
  /** How hard: 0.28 is an ordinary stroke of the app. */
  gain: number;
  swell?: Swell;
}

const TOUCH: Readonly<Record<Part, number>> = {
  alone: 0.32,
  tune: 0.36,
  other: 0.2,
  low: 0.21,
  chord: 0.12,
};
/** A little note is struck so many times as hard as the one behind it. */
const LITTLE = 0.75;
/** No hand is a machine: a stroke comes this much too early or too late, in seconds, and is so much louder or softer. */
const UNEVEN = { by: 0.006, loud: 0.07 } as const;
/** A tune is louder by this share for each key that it lies above its middle, and softer below. */
const RISE = { each: 0.014, most: 0.16 } as const;
/** Many keys at once are each struck more softly: ten of them are not ten times as loud. */
const TOGETHER = 0.22;
/** The same for the players of an orchestra, who hear how many of them play. */
const AMONG_MANY = 0.15;
/** They begin together less exactly than the ten fingers of one: by so much more. */
const APART = 2;

/** Struck within so many seconds, notes belong to one moment. */
const MOMENT = 0.03;
/** The pedal goes up when the next notes have sounded, not before: else there would be a hole. */
const LATE_LIFT = 0.07;
/** Below this key two neighbours that ring together are mud. Above it strings are short and fade by themselves. */
const CLEAR_FROM = 80;
/** A new note below this, and under what rings, is a new bass. */
const BASS = 55;
/** The longest that a pedal is held, and how long the last notes ring, in seconds. */
const LONGEST = 6;
const LAST_RING = 2.5;
/** Where nothing is written for longer than this, silence is meant, and the pedal goes up with the hands. */
const SILENCE = 0.1;
/** Last notes that are written shorter than this are meant to be short. */
const SHORT_END = 0.4;

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const isNear = (a: number, b: number) => {
  const apart = mod12(a - b);
  const near = Math.abs(a - b) <= 2;
  // Low notes disturb each other an octave or two away as well.
  return a !== b && (near || (Math.max(a, b) < 60 && [1, 2, 10, 11].includes(apart)));
};

/** The pedal goes up: what was struck before `at` rings until `until`, unless a finger holds it for longer. */
export interface Lift {
  at: number;
  until: number;
}

/**
 * The moments at which a pianist changes the pedal: a new bass, a note that would be mud with
 * what rings, and every rest of both hands.
 */
export function pedalChanges(keys: readonly Key[]): Lift[] {
  const inOrder = [...keys].sort((a, b) => a.at - b.at);
  const changes: Lift[] = [];
  let since = 0;
  let ringing: Key[] = [];
  /** Until when a finger holds anything, and until when something stands on the page. */
  let held = 0;
  let written = 0;
  for (let i = 0; i < inOrder.length;) {
    const { at } = inOrder[i]!;
    let j = i;
    while (j < inOrder.length && inOrder[j]!.at <= at + MOMENT) j += 1;
    const struck = inOrder.slice(i, j);
    if (ringing.length > 0 && at - written > SILENCE) {
      changes.push({ at: (held + at) / 2, until: held });
      ringing = [];
    }
    // What a finger still holds rings on whatever the foot does.
    const byPedal = ringing.filter((key) => key.at + key.dur < at + MOMENT);
    const low = Math.min(...struck.map(({ midi }) => midi));
    const bass = Math.min(...ringing.map(({ midi }) => midi));
    const isNewBass = low < BASS && low < bass + 5 && mod12(low - bass) !== 0;
    const isMud = struck.some(
      ({ midi }) => midi < CLEAR_FROM && byPedal.some((key) => isNear(midi, key.midi)),
    );
    if (ringing.length > 0 && (isNewBass || isMud || at - since > LONGEST)) {
      changes.push({ at, until: at + LATE_LIFT });
      since = at;
      ringing = ringing.filter((key) => key.at + key.dur >= at + MOMENT);
    } else if (ringing.length === 0) since = at;
    ringing.push(...struck);
    for (const key of struck) {
      held = Math.max(held, key.at + key.dur);
      written = Math.max(written, key.over ?? key.at + key.dur);
    }
    i = j;
  }
  const last = inOrder.at(-1);
  if (last && written - last.at < SHORT_END) changes.push({ at: Infinity, until: held });
  return changes;
}

/** Slows down towards the last stroke: at the end it goes half as fast as before. `over` is how many seconds that takes at the usual pace. */
function slowing(last: number, over: number): (at: number) => number {
  const from = last - over;
  const c = 0.5 ** 3 - 1;
  return (at) => {
    if (at <= from) return at;
    const x = (at - from) / over;
    // Past the last stroke nothing gets slower any more.
    if (x > 1) return from + over * (slowed(1) + (x - 1) / 0.5);
    return from + over * slowed(x);
  };
  /** The time at a place, where the cube of the speed falls evenly. */
  function slowed(x: number): number {
    return (1.5 / c) * ((1 + c * x) ** (2 / 3) - 1);
  }
}

export interface Way {
  /** Lets harmonies ring. A tune by itself, and a guitar, go without. */
  hasPedal?: boolean;
  /** For an orchestra: how many of its parts play around each key. */
  crowds?: readonly number[];
  /** Seconds before the last stroke from which on it slows down. None at all where somebody only wants to hear whether the notes are right. */
  slowsOver?: number;
  /** Every stroke in its place to the thousandth of a second, and as hard as its neighbours: for a lesson that shows what one sign changes. */
  isExact?: boolean;
}

/** When something comes that is written at a moment, in a piece with these keys that slows down at its end. */
export function pacing(
  keys: readonly Pick<Key, 'at'>[],
  slowsOver: number,
): (at: number) => number {
  const last = keys.reduce((most, { at }) => Math.max(most, at), 0);
  return slowsOver > 0 && last > 0 ? slowing(last, Math.min(slowsOver, last)) : (at) => at;
}

/** No change is quicker than this, in seconds: a step in the middle of a tone is a crack. */
const SMOOTH = 0.06;

/** How a key grows and fades that is held from one moment to another, or nothing where it stays as it is. */
function swellOf(
  { at, dur, loud = [] }: Key,
  paced: (at: number) => number,
  start: number,
  lasts: number,
): Swell | undefined {
  if (loud.length < 2) return undefined;
  const [first] = loud;
  const over = at + dur;
  const corners = [
    ...loud.slice(1).filter((one) => one.at < over),
    { at: over, level: levelBy(loud, over) },
  ];
  const out: { at: number; times: number }[] = [];
  for (const { at: moment, level } of corners) {
    const by = Math.max((out.at(-1)?.at ?? 0) + SMOOTH, paced(moment) - start);
    out.push({ at: Math.min(lasts, by), times: timesOf(level - first!.level) });
    // (Behind its end nothing may follow: it is let go there.)
    if (by >= lasts) break;
  }
  return out;
}

/** The keys as somebody strikes them, in the order in which they were given. */
export function played(
  keys: readonly Key[],
  { hasPedal = false, slowsOver = 0, crowds, isExact = false }: Way,
): Struck[] {
  const last = keys.reduce((most, { at }) => Math.max(most, at), 0);
  const paced = pacing(keys, slowsOver);
  // (The foot takes no notice of little notes, and does not hold them either.)
  const changes = hasPedal ? pedalChanges(keys.filter(({ as, isLittle }) => !as && !isLittle)) : [];
  const tune = keys.filter(({ part }) => part === 'tune' || part === 'alone');
  const middle = tune.reduce((sum, { midi }) => sum + midi, 0) / Math.max(1, tune.length);
  const together = new Map<number, number>();
  const moment = ({ at }: Key) => Math.round(at / MOMENT);
  for (const key of keys) together.set(moment(key), (together.get(moment(key)) ?? 0) + 1);
  const roll = dice(11);
  const either = () => (isExact ? 0 : 2 * roll() - 1);
  /** The first change of the pedal after a stroke. */
  const nextChange = (at: number): Lift | undefined => {
    let from = 0;
    let to = changes.length;
    while (from < to) {
      const mid = (from + to) >> 1;
      if (changes[mid]!.at > at + MOMENT) to = mid;
      else from = mid + 1;
    }
    return changes[from];
  };
  const uneven = UNEVEN.by * (crowds ? APART : 1);
  return keys.map((key, i) => {
    const { at, dur, midi, part } = key;
    const change = nextChange(at);
    const lifted =
      !hasPedal || key.as || key.isLittle || key.isDotted
        ? 0
        : change === undefined
          ? Math.max(last, at) + LAST_RING
          : change.until;
    const until = Math.max(at + dur, lifted);
    const start = Math.max(0, paced(at) + uneven * either());
    const rise =
      part === 'tune' || part === 'alone'
        ? Math.max(-RISE.most, Math.min(RISE.most, RISE.each * (midi - middle)))
        : 0;
    const crowd = crowds ? crowds[i]! ** -AMONG_MANY : together.get(moment(key))! ** -TOGETHER;
    const lasts = Math.max(0.12, paced(until) - start);
    const swell = key.as && swellOf(key, paced, start, lasts);
    return {
      ...key,
      at: start,
      dur: lasts,
      gain:
        TOUCH[part] *
        (key.isLittle ? LITTLE : 1) *
        (part === 'alone' ? 1 : crowd) *
        (1 + rise) *
        (1 + UNEVEN.loud * either()) *
        timesOf(key.loud?.[0]?.level ?? 0),
      ...(swell ? { swell } : {}),
    };
  });
}
