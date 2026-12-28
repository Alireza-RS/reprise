// The places by which one finds one's way through an avaz.
//
// Nobody counts bars in this music, and still nobody who knows it gets lost.
// They hear where the voice rests on its home note for the first time, where it
// has climbed to the top, and by which way it comes down again. All of that can
// be read off the line of a voice, whoever sings: so a recording that somebody
// brings along gets the same map as those that the lessons speak of.

import { tahrirIn } from './flips';
import { longIn, type Held } from './notes';
import { breathsOf, phrasesOf, within, type Span } from './phrases';
import type { Known, Phrase } from './solo';

/** What is sung on one breath. */
export interface Breath {
  /** From where to where it is played, with a little room around it. */
  span: Span;
  /** From its first sound to its last. */
  sung: Span;
  /** The notes that are held in it, their times in ms of the whole recording. */
  notes: readonly Held[];
  /** The note on which it ends. That one stays in the ear, even if it was short. */
  last: Held | null;
  /** So many leaps of tahrir are in it. */
  leaps: number;
}

/** The last note of a breath counts from this length on, in ms. */
const LAST = 200;

/** Everything that is sung, breath by breath, whatever its phrases were cut into to be learned. */
export function breathsIn({ line, flips, notes }: Known, seconds: number): Breath[] {
  const all = notes.flat();
  const sung = breathsOf(line);
  return phrasesOf(line, seconds).map(([from, to], i) => {
    const isIn = (ms: number) => ms >= from * 1000 && ms <= to * 1000;
    const its = all.filter((note) => isIn((note.from + note.to) / 2));
    return {
      span: [from, to],
      sung: [sung[i]![0] / 1000, sung[i]![1] / 1000],
      notes: longIn(its),
      last: longIn(its, LAST).at(-1) ?? null,
      leaps: tahrirIn(flips.filter(({ ms }) => isIn(ms))).reduce((sum, run) => sum + run.count, 0),
    };
  });
}

// ---- a stretch of them ----------------------------------------------------------------------

/** Some breaths that follow one another: the first and the last of them, counted from 0. */
export type Stretch = readonly [first: number, last: number];

/** The breaths that are sung in a stretch of the recording. Null where there are none. */
export function stretchIn(breaths: readonly Breath[], [from, to]: Span): Stretch | null {
  const isIn = ({ sung }: Breath) => sung[0] < to && sung[1] > from;
  const first = breaths.findIndex(isIn);
  return first < 0 ? null : [first, breaths.findLastIndex(isIn)];
}

/** How far a stretch can reach around a breath without touching one that is taken. Null for one that is taken itself, and for none. */
export function roomAt(k: number, isTaken: readonly boolean[]): Stretch | null {
  if (isTaken[k] !== false) return null;
  const next = isTaken.indexOf(true, k);
  return [isTaken.lastIndexOf(true, k) + 1, (next < 0 ? isTaken.length : next) - 1];
}

// ---- where the voice comes home, and how high it goes ----------------------------------------

/** No further from the home note than this, in semitones, a breath has come home. */
const AT_HOME = 0.5;
/** Where the voice stays it holds a note for so long, in ms: others it touches in passing. */
const STAYS = 300;

/** Whether a breath ends on the home note. */
export const endsAt = ({ last }: Breath, home: number): boolean =>
  last !== null && Math.abs(last.midi - home) <= AT_HOME;

/** So much is heard of what comes before the voice is home, in seconds: the note from which it goes there. */
const COMING = 1.6;

/** How a breath comes home: from the last note before it to its end. Null where it ends elsewhere. */
export function homecomingIn(breath: Breath, home: number): Span | null {
  if (!endsAt(breath, home)) return null;
  const { notes, last, span } = breath;
  const away = notes.findLastIndex(({ midi }) => Math.abs(midi - home) > AT_HOME);
  return [Math.max(span[0], (notes[away + 1] ?? last!).from / 1000 - COMING), span[1]];
}

/** The highest note that is held in a breath. Null where none is. */
export function topOf({ notes }: Breath): Held | null {
  const long = notes.filter(({ from, to }) => to - from >= STAYS);
  return long.reduce<Held | null>((top, note) => (!top || note.midi > top.midi ? note : top), null);
}

const lengthOf = ([from, to]: Span): number => to - from;

/** So much of a recording is silence, 0 to 1. What comes before the first sound and after the last is no part of it. */
export function silenceIn(breaths: readonly Breath[]): number {
  const [first, last] = [breaths[0], breaths.at(-1)];
  if (!first || !last) return 0;
  const sung = breaths.reduce((sum, one) => sum + lengthOf(one.sung), 0);
  return 1 - sung / (last.sung[1] - first.sung[0]);
}

/**
 * The first breath, the first that comes home, the note that is held the longest,
 * the longest tahrir, the top, the way home from there, and the last breath.
 */
export type Where = 'first' | 'home' | 'held' | 'leaps' | 'top' | 'back' | 'last';

export interface Place {
  where: Where;
  /** In which breath, counted from 0. */
  breath: number;
  span: Span;
  /** What there is to say of it in a number: its length in seconds; leaps for a tahrir; for the top, cents above the home note. */
  much: number;
}

/** So much is heard before and after a note that is played by itself, in seconds. */
const AROUND = 0.25;
/** What rises less than this above the home note, in semitones, is no height to come down from. */
const LEAST_CLIMB = 1.5;

/** The one that has the most of something, the first of them where several have. -1 where none has any. */
function most<T>(all: readonly T[], much: (one: T) => number): number {
  let [at, best] = [-1, 0];
  for (const [i, one] of all.entries()) if (much(one) > best) [at, best] = [i, much(one)];
  return at;
}

/** The places of a recording, in the order in which they come. */
export function placesOf(breaths: readonly Breath[], home: number): Place[] {
  if (breaths.length === 0) return [];
  const places: Place[] = [];
  const whole = (where: Where, breath: number) => {
    const { span } = breaths[breath]!;
    places.push({ where, breath, span, much: lengthOf(span) });
  };
  whole('first', 0);
  const firstHome = breaths.findIndex((one) => endsAt(one, home));
  if (firstHome > 0) whole('home', firstHome);

  const held = breaths.flatMap(({ notes }, breath) => notes.map((note) => ({ note, breath })));
  const longest = held[most(held, ({ note }) => note.to - note.from)];
  if (longest) {
    const { note, breath } = longest;
    const [from, to] = breaths[breath]!.span;
    places.push({
      where: 'held',
      breath,
      span: [Math.max(from, note.from / 1000 - AROUND), Math.min(to, note.to / 1000 + AROUND)],
      much: (note.to - note.from) / 1000,
    });
  }

  const leaping = most(breaths, ({ leaps }) => leaps);
  if (leaping >= 0) {
    whole('leaps', leaping);
    places.at(-1)!.much = breaths[leaping]!.leaps;
  }

  const heights = breaths.map((one) => Math.max(0, (topOf(one)?.midi ?? home) - home));
  const top = most(heights, (height) => (height >= LEAST_CLIMB ? height : 0));
  if (top >= 0) {
    whole('top', top);
    places.at(-1)!.much = Math.round(100 * heights[top]!);
    // It may come down within the same breath. Then there is nothing more to show. And a breath that
    // touches the home note with its very end has not settled on it yet.
    const back = breaths.findIndex(
      (one, i) => i > top && endsAt(one, home) && one.last!.to - one.last!.from >= STAYS,
    );
    if (back > 0 && !endsAt(breaths[top]!, home)) whole('back', back);
  }
  // (Where the way home is the end of it, there is no need to say so twice.)
  const end = breaths.length - 1;
  if (end > 0 && !places.some(({ where, breath }) => where === 'back' && breath === end))
    whole('last', end);
  const order: readonly Where[] = ['first', 'held', 'home', 'leaps', 'top', 'back', 'last'];
  return places.sort(
    (a, b) => a.breath - b.breath || order.indexOf(a.where) - order.indexOf(b.where),
  );
}

/** Any stretch of a solo as if it were one of its phrases, its times counted from where it begins. */
export function passageOf({ line, melody, flips, notes }: Known, span: Span): Phrase {
  const [from, to] = [span[0] * 1000, span[1] * 1000];
  const shifted = <T extends { ms: number }>(all: readonly T[]): T[] =>
    all.map((one) => ({ ...one, ms: one.ms - from }));
  const own = notes.flat().filter((note) => note.to > from && note.from < to);
  return {
    line: shifted(within(line, span)),
    melody: shifted(within(melody, span)),
    flips: shifted(flips.filter(({ ms }) => ms >= from && ms <= to)),
    notes: longIn(own).map(({ midi, ...note }) => ({
      midi,
      from: Math.max(0, note.from - from),
      to: Math.min(to, note.to) - from,
    })),
    seconds: span[1] - span[0],
  };
}
