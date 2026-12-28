// One note, put together out of recordings the way a player of an orchestra
// plays it. One recording of a long note cannot do for everything: cut off
// after a moment, only the slow beginning of a long note is left of it, a
// hundred notes on one key are a hundred times the same, and a tone that is
// turned down in a twentieth of a second is cut off and not ended.
//
// So a short note by itself is a stroke that was recorded as a short one. A
// long note of a bow is taken up in its middle, where the tone is full, with a
// short stroke laid over its beginning, and before a rest it closes with the
// end that this very note had in the room. A blown one begins as its player
// began it. And when a key comes again, it is another recording than the last
// time, or another place in it.
//
// What makes a line of it is how one note becomes the next (flow.ts says which
// does): the old one goes while the new one comes, and for how long both are
// heard is what tells a slur from a new bow, and one bow from a dozen.

import type { Holds } from './flow';
import { stepsOf, type Ornament } from './ornaments';

/** A long note, as it lies in the file of an instrument. Everything here is in seconds. */
export interface Recorded {
  /** How high it was measured to be, as a key. Nothing that is recorded is quite in tune. */
  midi: number;
  /** Where in the file it begins and how much of it there is. */
  at: number;
  long: number;
  /** The stretch that runs round while a held note lasts, counted from its beginning. */
  turn?: number[];
  /** How long it takes to speak: until it is half as loud as it will be. */
  rises?: number;
  /** How its player ended it: where in the file that lies, and how long it is. */
  ends?: number[];
}

/** A short stroke. */
export interface Stroke {
  midi: number;
  at: number;
  long: number;
  /** How long it takes to be half as loud as it will be. */
  lead: number;
}

/** What the page says of a note besides how high and how long it is, and what stands around it: whoever holds it plays it by that. */
export interface Phrased {
  /** For how many seconds nobody plays after it in its voice. */
  rest?: number;
  /** The one before it lasts until it begins: the bow lies on the string already. */
  follows?: boolean;
  /** It comes out of the one before it, on one bow or one breath: no stroke begins it. */
  isJoined?: boolean;
  /** The next note comes out of this one in the same way. */
  goesOver?: boolean;
  /** The next stroke is on the same key. */
  repeats?: boolean;
  /** It has a dot: the bow is lifted, or the breath let go, and the note dies away by itself. */
  isDotted?: boolean;
  /** A trill or the like, in which it leaves its place for moments. */
  ornament?: Ornament;
}

/** The note that is to be played. */
export interface Wanted extends Phrased {
  /** How high, as a key, with whatever lies between two keys. */
  key: number;
  /** In seconds. */
  lasts: number;
  /** How many times this key was struck in its part before. */
  stroke: number;
  holds: Holds;
  /** The second of two players beside each other: takes the recordings of the next key, or the two would be one. */
  isSecond?: boolean;
  /** It was begun so many seconds before, and is heard from there on. */
  already?: number;
  /** A trill is so many times as fast as it usually is. */
  quick?: number;
}

/** A stretch of the file that sounds. `begins` and `until` count from the beat, everything else is said where it stands. */
export interface Cut {
  /** Where in the file it is taken up, and how much there is from there on. */
  from: number;
  left: number;
  /** The stretch of the file that runs round. Then it has no end by itself. */
  turn?: readonly [from: number, to: number];
  /** So many times as fast as it was recorded. */
  speed: number;
  /** From some moments on, counted from the beat, it goes on at another speed: so a finger trills. */
  speeds?: readonly { at: number; speed: number }[];
  begins: number;
  /** Comes in over so many seconds, or at once. */
  comesIn: number;
  /** From when on it goes. Nothing where it is heard to its end. */
  until?: number;
  /** Over how many seconds: all of it, to make way for what follows, or to a third of it, as something rings out. */
  goesIn: number;
  /** It gets lighter first, by so many decibels, and only then goes. */
  easesBy?: number;
  isRinging?: boolean;
  /** How loud, against the note as a whole. */
  loud: number;
}

/**
 * How somebody ends one note and begins the next with a stroke of its own. The figures are what recordings of single
 * players show, some hundreds of such changes for each kind of them.
 */
interface Anew {
  /** Towards its end a note gets lighter, by so many decibels and over so many seconds, */
  by: number;
  over: number;
  /** and has gone altogether so long behind the beat of the next one, or before it. */
  past: number;
  /** The next one begins so long before it is due, and is there after so long. */
  early: number;
  comes: number;
}
const ANEW: Readonly<Record<Holds, Anew>> = {
  // (A dozen bows never turn at the same moment, and what one of them leaves open the others fill.)
  bows: { by: 8, over: 0.1, past: 0.03, early: 0.03, comes: 0.075 },
  bow: { by: 17, over: 0.1, past: 0.012, early: 0.012, comes: 0.02 },
  // A tongue stops the breath for a moment.
  breath: { by: 14, over: 0.06, past: -0.01, early: 0, comes: 0.008 },
  // (Voices only do so where a word comes on the same height: they stay on their breath, and lean back for it.)
  voice: { by: 5, over: 0.09, past: 0.03, early: 0.015, comes: 0.08 },
};
/** On the same key again nothing but the gap tells the two notes from each other, and it is made so much deeper. */
const AGAIN: Readonly<Record<Holds, number>> = { bows: 4, bow: 6, breath: 4, voice: 4 };
/** A quick stroke of a bow is a bell: it is lighter from before its middle on, and one that is shorter still never gets so light. */
const BELL = { quick: 0.3, slow: 0.5, more: 0.07, share: 0.6, full: 0.25 };
/** Of a breath and a voice no more than this share of a note is its end. */
const MOST_OF_IT = 0.4;

/** Over how many seconds a note gets lighter before the next stroke, and by how many decibels. */
function easing(
  { lasts, holds, repeats }: Pick<Wanted, 'lasts' | 'holds' | 'repeats'>,
  { by, over }: Anew = ANEW[holds],
): { over: number; by: number } {
  const more = repeats ? AGAIN[holds] : 0;
  if (holds !== 'bow' && holds !== 'bows')
    return { over: Math.min(over, MOST_OF_IT * lasts), by: by + more };
  const { quick, slow, share, full } = BELL;
  const isQuick = Math.min(1, Math.max(0, (slow - lasts) / (slow - quick)));
  return {
    over: Math.min(share * lasts, over + BELL.more * isQuick),
    by: by * Math.min(1, lasts / full) + more,
  };
}

/** Without one, over so many seconds, half of them on each side of the beat. */
const ACROSS: Readonly<Record<Holds, number>> = {
  bows: 0.06,
  bow: 0.045,
  breath: 0.05,
  voice: 0.09,
};
/** Notes shorter than this change faster, by as much as they are shorter: or nothing would be left of them. */
const UNHURRIED = 0.2;

/** What is shorter than this has its beginning from a stroke that was recorded short: a long one takes too long to speak. */
const SHORT = { bow: 0.27, breath: 0.24 };
/**
 * And this is nothing but such a stroke, where nobody plays for a moment after it. The recorded ones are over after a
 * tenth of a second, and in a quick run the next one covers that. By itself, with a rest behind it, a longer note is
 * heard as cut off: a dot over an eighth note of Mozart's asks for half of it, and not for a tick.
 */
const ALONE = { bow: 0.12, breath: 0.09 };
/** From so many seconds on it is a rest, and no longer the moment that a player takes to the next note. */
export const PAUSE = 0.06;
/** So long at least, and so much longer than it is written, a short stroke is heard, before it rings out so fast. */
const STROKE = { least: 0.09, more: 0.06, rings: 0.09, loud: 1.1 };
/** The same for the stroke that is laid over the beginning of a long note, and how loud it is where the bow only turns. */
const BITE = { hold: 0.07, rings: 0.07, turning: 0.6 };
/** A stroke is begun this much before the beat at most, and by this share of the time that it takes to speak. */
const LEADS = { most: 0.09, share: 0.8 };
/** Over so many seconds a tone makes way for its own end, and one whose end nobody recorded dies away. */
const CLOSES = 0.07;
const DIES: Readonly<Record<Holds, number>> = { bows: 0.12, bow: 0.1, breath: 0.08, voice: 0.2 };
/** What speaks within so many seconds is on time. What takes longer is begun earlier, but no more than this. */
const SPEAKS: Readonly<Record<Holds, number>> = { bows: 0.02, bow: 0, breath: 0.02, voice: 0.02 };
const MOST_EARLY = 0.15;
/** From stroke to stroke the tone is taken up so much further on, in seconds: in another place each time. */
const FURTHER = 0.73;
/** Something that is taken up in its middle fades in over this at least, or it would click. */
const FADE_IN = 0.012;
/** Two players are never on the beat together to a hundredth of a second. */
const APART = 0.008;
/** The next key is taken only where it lies no further away than this. */
const BESIDE = 4.6;

/** Two who trill together never do it alike: the second one is so many times as fast. */
const OTHER = 1.09;

const nearest = <T extends { midi: number }>(all: readonly T[], key: number): T =>
  all.reduce((best, one) => (Math.abs(one.midi - key) < Math.abs(best.midi - key) ? one : best));

/** The recordings of one key (each was made once or twice), or for the second of two players those of the key beside it. */
function takesOf<T extends { midi: number }>(
  all: readonly T[],
  key: number,
  isSecond: boolean,
): readonly T[] {
  const near = nearest(all, key);
  const isNear = (one: T) => Math.abs(one.midi - near.midi) < 0.7;
  const others = isSecond ? all.filter((one) => !isNear(one)) : [];
  const beside = others.length > 0 ? nearest(others, key) : null;
  return beside && Math.abs(beside.midi - key) < BESIDE
    ? others.filter((one) => Math.abs(one.midi - beside.midi) < 0.7)
    : all.filter(isNear);
}

/** The recording that is nearest to a key, and the next one if it is hardly further away. */
function nearestTwo(all: readonly Recorded[], key: number): readonly Recorded[] {
  const inOrder = [...all].sort((a, b) => Math.abs(a.midi - key) - Math.abs(b.midi - key));
  return inOrder.slice(0, Math.abs((inOrder[1]?.midi ?? Infinity) - key) < SO_NEAR ? 2 : 1);
}
const SO_NEAR = 2.6;

const speedTo = (key: number, midi: number) => 2 ** ((key - midi) / 12);

/** How much louder a note is at its beginning than so many seconds later: a stroke of the bow dies a little, and one that is lifted dies away. */
export function dying({
  lasts,
  isDotted = false,
  follows = false,
}: Pick<Wanted, 'lasts' | 'isDotted' | 'follows'>): { over: number; to: number } | null {
  if (isDotted) return { over: lasts, to: LIFTED };
  if (lasts >= 1) return null;
  const over = Math.min(lasts, 0.6);
  return { over, to: 10 ** ((-over * (follows ? FALLS.turning : FALLS.anew)) / 20) };
}
/** By so many decibels a second a stroke dies: a bow that comes from elsewhere is quicker at first than one that only turns. */
const FALLS = { anew: 7, turning: 4 };
/** So much is left of a dotted note when the bow has gone, before it rings out. */
const LIFTED = 10 ** (-7 / 20);

/** What sounds of an instrument's file for one note. */
export function cutsFor(
  { notes, short }: { notes: readonly Recorded[]; short: readonly Stroke[] },
  wanted: Wanted,
): Cut[] {
  const { key, lasts, stroke, holds, isSecond = false, rest = 0, already = 0, ornament } = wanted;
  const { follows = false, isJoined = false, goesOver = false, quick: fast = 1 } = wanted;
  const isBowed = holds === 'bows' || holds === 'bow';
  const late = isSecond ? APART : 0;
  /** A recorded short stroke. It is louder by itself than where a tone carries it. */
  const struck = (hold: number, rings: number, loud: number): Cut[] => {
    if (short.length === 0) return [];
    const takes = takesOf(short, key, isSecond);
    const hit = takes[stroke % takes.length]!;
    const speed = speedTo(key, hit.midi);
    const begins = late - Math.min(LEADS.most, (LEADS.share * hit.lead) / speed);
    const until = begins + hit.lead / speed + hold;
    const its = { from: hit.at, left: hit.long, speed, begins, comesIn: 0, until, loud };
    return [{ ...its, goesIn: rings, isRinging: true }];
  };
  const isLast = !goesOver && rest > PAUSE;
  const [little, least] = isBowed ? [SHORT.bow, ALONE.bow] : [SHORT.breath, ALONE.breath];
  const isAnew = !isJoined && already === 0;
  if (short.length > 0 && isAnew && isLast && lasts < least && !ornament)
    return struck(Math.max(lasts, STROKE.least) + STROKE.more, STROKE.rings, STROKE.loud);

  // (A soloist who strikes a key again is heard with the recording of the key beside it: nobody makes the same stroke twice.)
  const others = holds === 'bow' ? nearestTwo(notes, key) : takesOf(notes, key, isSecond);
  const tone = others[holds === 'bow' && isAnew ? stroke % others.length : 0];
  const { at, long, turn = [0, long], ends, rises = 0 } = tone!;
  const [from, to] = turn as [number, number];
  const speed = speedTo(key, tone!.midi);
  /** How much quicker than usual the changes are, with this note. */
  const hurry = Math.min(1, lasts / UNHURRIED);
  const [across, anew] = [ACROSS[holds] * hurry, ANEW[holds]];
  const isAnother = !goesOver && !isLast;
  const ease = easing(wanted);

  // Where it comes from. A breath and a voice are heard from their beginning. A group of bows is
  // taken up in its middle, and so is whatever goes on already, or is too short for a beginning.
  const hasStroke = short.length > 0 && isAnew && (isBowed || lasts < little);
  const isMidway =
    !isAnew ||
    hasStroke ||
    holds === 'bows' ||
    (holds === 'voice' && follows) ||
    (holds !== 'bow' && lasts < little);
  const starts = isMidway ? from + ((stroke * FURTHER + already * speed) % (to - from)) : 0;
  const [early, comesIn] =
    already > 0
      ? [0, FADE_IN]
      : isJoined
        ? [across / 2, across]
        : isMidway
          ? [Math.max(anew.early, 0.01) * hurry, Math.max(FADE_IN, anew.comes * hurry)]
          : [Math.min(MOST_EARLY, Math.max(0, rises - SPEAKS[holds])) / speed, ANEW.breath.comes];

  // And where it goes.
  const until = late + lasts - (goesOver ? across / 2 : isLast ? 0 : ease.over);
  const past = anew.past * hurry;
  const goesIn = goesOver ? across : isLast ? (ends ? CLOSES : DIES[holds]) : ease.over + past;
  const body: Cut = {
    from: at + starts,
    left: long - starts,
    turn: [at + from, at + to],
    speed,
    begins: late - early,
    comesIn,
    until,
    goesIn,
    ...(isAnother ? { easesBy: ease.by } : {}),
    loud: 1,
  };
  const cuts: Cut[] = [body];
  if (ornament) {
    const moving = (quick: number) =>
      stepsOf(ornament, lasts, quick).map(({ at: moment, by }, i) => ({
        at: late + moment - (i === 0 ? early : 0),
        speed: speed * speedTo(by, 0),
      }));
    body.speeds = moving(fast);
    // Many fingers do not trill in step. Two of them are enough for the ear.
    if (holds === 'bows') {
      const elsewhere = from + ((starts - from + (to - from) / 2) % (to - from));
      const [first, second] = [body, { ...body, from: at + elsewhere, left: long - elsewhere }];
      first.loud = second.loud = HALF;
      second.speeds = moving(OTHER);
      cuts.push(second);
    }
  }
  if (ends && isLast) {
    const [its, left] = ends as [number, number];
    cuts.push({ from: its, left, speed, begins: until, comesIn: CLOSES, goesIn: 0, loud: 1 });
  }
  if (hasStroke) cuts.push(...struck(BITE.hold, BITE.rings, follows ? BITE.turning : 1));
  return cuts;
}
/** Two who play the same are as loud as one of them where each is so loud. */
const HALF = Math.SQRT1_2;
