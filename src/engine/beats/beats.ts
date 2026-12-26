// The beats that can be played round and round: four pieces that were written
// for this app, of which every instrument is a recording of its own (see
// borrowed/beats), and whatever the learner brings as a sound file.

import kept from '../../../borrowed/beats/beats.json' with { type: 'json' };
import type { Home, PieceBar, PiecePart, Spot } from '../player/piece';
import { barsIn, IN_A_BAR, SURELY } from './find';

/** Some recordings that run side by side, of which a stretch goes round and round. */
export interface Beat {
  id: string;
  title: string;
  /** What plays in it, in a sentence. Nothing where nobody has said. */
  about: string;
  /** How many bars the stretch is long, as they are counted. */
  bars: number;
  /** Where in its files it begins and how long it is, in seconds. */
  from: number;
  long: number;
  /** Each instrument that has a file of its own. One of the learner's own beats is one file: one part. */
  parts: readonly PiecePart[];
  /** Its key, where that was written down. */
  key?: Home;
  /** The soft clip behind the sum of the parts: how far that is turned up before each round of it after the first (see audio/layers). */
  clip?: readonly number[];
}

/** How fast a beat is counted, in beats a minute. */
export const bpmOf = ({ bars, long }: Pick<Beat, 'bars' | 'long'>): number =>
  (bars * IN_A_BAR * 60) / long;

/** What a part does, out of a list that has three numbers for each stroke: when and how long, in thousandths of a second, and how high. */
const spotsOf = (strokes: readonly number[]): Spot[] =>
  Array.from({ length: strokes.length / 3 }, (_, i) => ({
    at: strokes[3 * i]! / 1000,
    dur: strokes[3 * i + 1]! / 1000,
    high: strokes[3 * i + 2]!,
  }));

/** The parts of the four that are struck and have no notes, and the one whose strokes are slices of a record. */
const DRUMS: ReadonlySet<string> = new Set(['kick', 'snare', 'clap', 'hats']);
const SLICES = 'sample';
/** In which key those are whose notes do not tell it well enough. */
const KEYS: Readonly<Record<string, Home>> = {
  'hard-piano': { pc: 1, mode: 'minor' },
  'soul-sample': { pc: 8, mode: 'major' },
};

/** The four that come with the app. */
export const BEATS: readonly Beat[] = kept.map(
  ({ id, title, about, bars, from, long, clip, parts }) => ({
    id,
    title,
    about,
    bars,
    from,
    long,
    clip,
    ...(KEYS[id] ? { key: KEYS[id] } : {}),
    parts: parts.map((part) => ({
      id: part.id,
      name: part.name,
      ...(DRUMS.has(part.id) ? { role: 'drums' as const } : {}),
      ...(part.id === SLICES ? { isUnpitched: true } : {}),
      spots: spotsOf(part.strokes),
    })),
  }),
);
export const beatOf = (id: string): Beat | undefined => BEATS.find((beat) => beat.id === id);

/** What the file of a part is called among the files that are fetched when they are wanted (see build/instruments.ts). */
const FILE = 'beat-';
export const fileOf = (beat: string, part: string): string => `${FILE}${beat}-${part}`;
/** The beat that such a file belongs to, if it is one of a beat's. */
export const beatOfFile = (name: string): Beat | undefined =>
  BEATS.find(({ id }) => name.startsWith(fileOf(id, '')));

/**
 * A rate this near to 1 is 1. A speed comes out a hair off a recording's own
 * without meaning it where it was kept to a tenth of a beat a minute. That hair
 * must not retune the recording: at exactly its own speed the sound card hands
 * on its samples untouched, and at any other it has to make new ones in between.
 */
const HAIR = 0.001;
/** So little faster or slower, as a share, nobody hears. */
export const IN_STEP = 0.005;
/** A bar may be counted as two, or two as one: it is the same music. */
const COUNTED = [0.5, 1, 2] as const;

/** A recording under something that is counted at another speed. */
export interface Turned {
  /** How many times as fast as it was recorded it is played. Faster is also higher: nothing is stretched. */
  rate: number;
  /** How many bars its round is then, as they are counted. */
  bars: number;
}

/** How a beat is played so that it keeps time with something counted at `bpm`: as near to its own speed as counting allows. */
export function turned(beat: Pick<Beat, 'bars' | 'long'>, bpm: number): Turned {
  const own = bpmOf(beat);
  const off = (counted: number) => Math.abs(Math.log(bpm / (own * counted)));
  const counted = COUNTED.reduce((best, one) => (off(one) < off(best) ? one : best), 1);
  const exact = bpm / (own * counted);
  return { rate: Math.abs(exact - 1) < HAIR ? 1 : exact, bars: beat.bars * counted };
}

/** The bars of something that has nothing but whole ones, each `bar` seconds long. */
export const barsOf = (count: number, bar: number, numberOf = (b: number) => b + 1): PieceBar[] =>
  Array.from({ length: count }, (_, b) => ({ at: b * bar, number: numberOf(b), beats: IN_A_BAR }));

// ---- the learner's own ---------------------------------------------------------------------

/** Where a sound was found, for one that the search for free sounds of earlier versions brought. */
export interface Source {
  /** Who made it. Empty where nobody is named. */
  by: string;
  /** The site it lies on. */
  from: string;
  /** Its page there, its terms, and where those are written out. Empty where that is not said. */
  page: string;
  terms: string;
  termsAt: string;
}

/**
 * A beat of the learner's own, as the record keeps it: a sound file among the
 * record's files, and what was found in it. The sound itself is never changed.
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
  /** How sure the app was that the speed holds, from 0 to 1 (see ./find). */
  sure: number;
  /** Somebody put the count right by hand, in an earlier version. */
  byHand?: boolean;
  /** When it was added, in milliseconds. */
  added: number;
  /** How loud it is from its beginning to its end, each step from 0 to 99: the picture of the whole. */
  shape?: number[];
  source?: Source;
}

/** What the ids of the learner's own begin with, so that none is ever one of the app's. */
const OWN = 'own-';
export const idOfOwn = (kept: string): string => OWN + kept;
/** What one of the learner's own is kept under in the record. Null for one of the app's. */
export const keptAs = (id: string): string | null =>
  id.startsWith(OWN) ? id.slice(OWN.length) : null;

/** Whether its bars are known: then it goes round from its first bar line to its last. */
export const isSteady = ({ sure, byHand }: Pick<OwnBeat, 'sure' | 'byHand'>): boolean =>
  byHand === true || sure >= SURELY;

/** One of the learner's own as a beat. Where no steady beat was found in it, all of it goes round. */
export function beatOfOwn(kept: string, own: OwnBeat): Beat {
  const bars = barsIn(own, own.seconds);
  const [from, long] = isSteady(own)
    ? [own.first, (bars * IN_A_BAR * 60) / own.bpm]
    : [0, own.seconds];
  const { shape = [] } = own;
  const every = own.seconds / Math.max(1, shape.length);
  return {
    id: idOfOwn(kept),
    title: own.title,
    about: '',
    bars,
    from,
    long,
    parts: [
      {
        id: 'sound',
        name: 'The recording',
        spots: [],
        shape: { every, loud: shape.slice(Math.round(from / every)).map((loud) => loud / 99) },
      },
    ],
  };
}
