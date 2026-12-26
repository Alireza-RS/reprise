// The beats that are recordings: four pieces written for this app (see
// borrowed/beats), and whatever the learner brings as a sound file. A
// recording has one speed. A drum pattern (see ./grooves) can be worked out at
// any speed, but it is only drums.

import kept from '../../../borrowed/beats/beats.json' with { type: 'json' };
import { barsIn, IN_A_BAR, SURELY, type Heard } from './findbeat';
import { slotsIn, type Flow } from './flow';
import type { Source } from './freebeats';

/** A stretch of a sound file that is played round and round. */
export interface Loop {
  id: string;
  title: string;
  /** What plays in it, in a sentence. Nothing where nobody has said. */
  about: string;
  /** How many bars it is long, as they are counted. */
  bars: number;
  /** Where in its file it begins and how long it is, in seconds. */
  from: number;
  long: number;
  /** Whether it is one of the learner's own. */
  own: boolean;
  /** The app found no steady beat in it, and nobody has put the count right: its bars may not lie where the music has them. */
  unsure?: boolean;
}

/** How fast a loop is counted, in beats a minute. */
export const bpmOfLoop = ({ bars, long }: Pick<Loop, 'bars' | 'long'>): number =>
  (bars * IN_A_BAR * 60) / long;

/** The four that come with the app. */
export const LOOPS: readonly Loop[] = kept.map(({ id, title, about, bars, from, long }) => ({
  id,
  title,
  about,
  bars,
  from,
  long,
  own: false,
}));

/** What the file of one of the app's loops is called among the files that are fetched when they are wanted (see build/instruments.ts). */
const FILE = 'beat-';
export const fileOfLoop = (id: string): string => FILE + id;
/** The loop that such a file holds, if it is one. */
export const loopOfFile = (name: string): Loop | undefined =>
  name.startsWith(FILE) ? LOOPS.find(({ id }) => id === name.slice(FILE.length)) : undefined;

/**
 * A rate this near to 1 is 1. A speed comes out a hair off a recording's own
 * without meaning it where it was kept to a tenth of a beat a minute, or
 * worked out and worked back. That hair must not retune the recording: at
 * exactly its own speed the sound card hands on its samples untouched, and at
 * any other it has to make new ones in between.
 */
const HAIR = 0.001;
/** A bar may be counted as two, or two as one: it is the same music. */
const COUNTED = [0.5, 1, 2] as const;

/** A recording under something that is counted at another speed. */
export interface Turned {
  /** How many times as fast as it was recorded it is played. Faster is also higher: nothing is stretched. */
  rate: number;
  /** How fast it is counted then, in beats a minute. */
  bpm: number;
  /** How many bars its round is then, as they are counted. */
  bars: number;
}

/** How a loop is played so that it keeps time with something counted at `bpm`: as near to its own speed as counting allows. */
export function turned(loop: Pick<Loop, 'bars' | 'long'>, bpm: number): Turned {
  const own = bpmOfLoop(loop);
  const off = (counted: number) => Math.abs(Math.log(bpm / (own * counted)));
  const counted = COUNTED.reduce((best, one) => (off(one) < off(best) ? one : best), 1);
  const exact = bpm / (own * counted);
  return Math.abs(exact - 1) < HAIR
    ? { rate: 1, bpm: own * counted, bars: loop.bars * counted }
    : { rate: exact, bpm, bars: loop.bars * counted };
}

/**
 * A beat of the learner's own, as the record keeps it: a sound file among the
 * record's files, and what was found in it or said about it. The sound itself
 * is never changed.
 */
export interface OwnBeat {
  title: string;
  /** What the sound file is called among the record's files. */
  file: string;
  /** How long the file is, in seconds, and how large, in bytes. */
  seconds: number;
  bytes: number;
  /** How fast it is counted, in beats a minute, and where its first bar begins, in seconds. */
  bpm: number;
  first: number;
  /** How sure the app was that the speed holds, from 0 to 1 (see ./findbeat). */
  sure: number;
  /** Somebody has put the count right since. */
  byHand?: boolean;
  /** When it was added, in milliseconds. */
  added: number;
  /** How loud it is from its beginning to its end, each step from 0 to 99: the picture of the whole. */
  shape?: number[];
  /** What begins on each sixteenth of its bars, as the app heard it (see `heardIn` in ./findbeat). */
  heard?: Heard;
  /** Where it was found, where it did not come from a file of the learner's own (see ./freebeats). */
  source?: Source;
}

/** What the ids of the learner's own begin with, so that none is ever one of the app's or a drum pattern's. */
const OWN = 'own-';
export const isOwn = (id: string): boolean => id.startsWith(OWN);
export const idOfOwn = (kept: string): string => OWN + kept;
/** What one of the learner's own is kept under in the record. */
export const keptAs = (id: string): string => id.slice(OWN.length);

/** One of the learner's own as a loop: from its first bar line to the last one before its end. */
export function loopOfOwn(id: string, beat: OwnBeat): Loop {
  const bars = barsIn(beat, beat.seconds);
  return {
    id: idOfOwn(id),
    title: beat.title,
    about: '',
    bars,
    from: beat.first,
    long: (bars * IN_A_BAR * 60) / beat.bpm,
    own: true,
    ...(beat.sure < SURELY && !beat.byHand ? { unsure: true } : {}),
  };
}

/**
 * On which bar of a loop's round a flow began that was taken down over it,
 * counted from 0. The loop began with the take, and the flow's first bar line
 * lies where its first syllable and that syllable's slot put it.
 */
export function barOfLoop(
  loop: Pick<Loop, 'bars' | 'long'>,
  flow: Pick<Flow, 'bpm' | 'cut' | 'syllables' | 'taken'>,
): number {
  const first = flow.syllables[0];
  const tapped = flow.taken?.taps[0];
  if (!first || tapped === undefined) return 0;
  const { bpm, bars } = turned(loop, flow.bpm);
  const bar = (IN_A_BAR * 60_000) / bpm;
  const line = tapped - (first.off ?? 0) - (first.slot / slotsIn(flow.cut)) * bar;
  return ((Math.round(line / bar) % bars) + bars) % bars;
}
