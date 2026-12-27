// One note, put together out of recordings the way a player of an orchestra
// plays it. One recording of a long note cannot do for everything: cut off
// after a moment, only the slow beginning of a long note is left of it, a
// hundred notes on one key are a hundred times the same, and a tone that is
// turned down in a twentieth of a second is cut off and not ended.
//
// So a short note is a stroke that was recorded as a short one. A long note of
// a bow is taken up in its middle, where the tone is full, with a short stroke
// laid over its beginning, and it closes with the end that this very note had
// in the room. A blown one begins as its player began it. And when a key comes
// again, it is another recording than the last time, or another place in it.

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

/** The note that is to be played. */
export interface Wanted {
  /** How high, as a key, with whatever lies between two keys. */
  key: number;
  /** In seconds. */
  lasts: number;
  /** How many times this key was struck in its part before. */
  stroke: number;
  /** Whether a bow plays it, or a breath. */
  isBowed: boolean;
  /** The second of two players beside each other: takes the recordings of the next key, or the two would be one. */
  isSecond?: boolean;
  /** It was begun so many seconds before, and is heard from there on. */
  already?: number;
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
  begins: number;
  /** Comes in over so many seconds, or at once. */
  comesIn: number;
  /** From when on it goes. Nothing where it is heard to its end. */
  until?: number;
  /** Over how many seconds: all of it, to make way for what follows, or to a third of it, as something rings out. */
  goesIn: number;
  isRinging?: boolean;
  /** How loud, against the note as a whole. */
  loud: number;
}

/** What is shorter than this is a short stroke and nothing else. A breath takes less time to speak than a section of bows. */
const SHORT = { bow: 0.27, breath: 0.2 };
/** So long at least, and so much longer than it is written, a short stroke is heard, before it rings out so fast. */
const STROKE = { least: 0.09, more: 0.06, rings: 0.09, loud: 1.1 };
/** The same for the stroke that is laid over the beginning of a long note. */
const BITE = { hold: 0.07, rings: 0.07 };
/** A stroke is begun this much before the beat at most, and by this share of the time that it takes to speak. */
const LEADS = { most: 0.09, share: 0.8 };
/** A bow is on the string before the beat, and the tone grows under the stroke. */
const BOW = { early: 0.02, comesIn: 0.09, makesWay: 0.07 };
const BREATH = { comesIn: 0.008, makesWay: 0.05 };
/** What speaks within a fiftieth of a second is on time. What takes longer is begun earlier, but no more than this. */
const SPEAKS = 0.02;
const MOST_EARLY = 0.15;
/** From stroke to stroke the tone is taken up so much further on, in seconds: in another place each time. */
const FURTHER = 0.73;
/** Something that is taken up in its middle fades in over this, or it would click. */
const FADE_IN = 0.012;
/** Two players are never on the beat together to a hundredth of a second. */
const APART = 0.008;
/** The next key is taken only where it lies no further away than this. */
const BESIDE = 4.6;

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

const speedTo = (key: number, midi: number) => 2 ** ((key - midi) / 12);

/** When a long note is let go: a player leaves off a little before the next one, and lifts the bow sooner where notes are short. */
function endOf(lasts: number, isBowed: boolean): number {
  if (lasts > 1.2) return lasts - 0.08;
  return lasts * (isBowed && lasts <= 0.6 ? 0.8 : 0.9);
}

/** How much louder a stroke of the bow is at its beginning than so many seconds later: single strokes die a little, long tones are held. */
export const dying = (lasts: number): { over: number; to: number } | null =>
  lasts < 1 ? { over: Math.min(lasts, 0.6), to: 10 ** (-Math.min(lasts, 0.6) / 2) } : null;

/** What sounds of an instrument's file for one note. */
export function cutsFor(
  { notes, short }: { notes: readonly Recorded[]; short: readonly Stroke[] },
  { key, lasts, stroke, isBowed, isSecond = false, already = 0 }: Wanted,
): Cut[] {
  const late = isSecond ? APART : 0;
  const takes = takesOf(short, key, isSecond);
  const hit = takes[stroke % takes.length]!;
  const quick = speedTo(key, hit.midi);
  const struck = (hold: number, rings: number, loud: number): Cut => {
    const begins = late - Math.min(LEADS.most, (LEADS.share * hit.lead) / quick);
    return {
      from: hit.at,
      left: hit.long,
      speed: quick,
      begins,
      comesIn: 0,
      until: begins + hit.lead / quick + hold,
      goesIn: rings,
      isRinging: true,
      loud,
    };
  };
  if (already === 0 && lasts < (isBowed ? SHORT.bow : SHORT.breath))
    return [struck(Math.max(lasts, STROKE.least) + STROKE.more, STROKE.rings, STROKE.loud)];

  const [tone] = takesOf(notes, key, isSecond);
  const { at, long, turn = [0, long], ends, rises = 0 } = tone!;
  const [from, to] = turn as [number, number];
  const speed = speedTo(key, tone!.midi);
  const { comesIn, makesWay } = isBowed ? BOW : BREATH;
  const until = late + endOf(lasts, isBowed);
  // A breath is heard from its beginning, a bow is taken up in its middle, and so is anything that
  // has been going on for a while.
  const isMidway = isBowed || already > 0;
  const starts = isMidway ? from + ((stroke * FURTHER + already * speed) % (to - from)) : 0;
  const early =
    already > 0
      ? 0
      : isBowed
        ? BOW.early
        : Math.min(MOST_EARLY, Math.max(0, rises - SPEAKS)) / speed;
  const cuts: Cut[] = [
    {
      from: at + starts,
      left: long - starts,
      turn: [at + from, at + to],
      speed,
      begins: late - early,
      comesIn: already > 0 ? FADE_IN : comesIn,
      until,
      goesIn: makesWay,
      loud: 1,
    },
  ];
  if (ends)
    cuts.push({
      from: ends[0]!,
      left: ends[1]!,
      speed,
      begins: until,
      comesIn: makesWay,
      goesIn: 0,
      loud: 1,
    });
  if (isBowed && already === 0) cuts.push(struck(BITE.hold, BITE.rings, 1));
  return cuts;
}
