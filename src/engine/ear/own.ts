// Ear games with the learner's own records.
//
// Of a real record nobody knows the answer for certain. The app has measured
// it and can be wrong, so an answer is not marked here. It is set beside the
// measurement, together with how often such a measurement was right on 480
// made-up records of which everything was known (see TESTLOG.md).

import { STRAIGHT, SURELY_KEY, SWUNG, type Sound } from '../listen/sound';
import { median, type TapReading } from '../listen/tempo';
import type { Heard, TrackVerdicts } from '../listen/verdicts';
import { PACE } from './games';

export type Ask = 'pace' | 'mode' | 'swing' | 'busy' | 'bright';

/** The answers to each question, in the order in which they are shown. */
export const OWN_ANSWERS: Readonly<Record<Ask, readonly [string, string]>> = {
  pace: ['slower', 'faster'],
  mode: ['major', 'minor'],
  swing: ['straight', 'swung'],
  busy: ['calmer', 'busier'],
  bright: ['darker', 'brighter'],
};

export interface Turn {
  ask: Ask;
  /**
   * What the app would answer. Null for the pace: where the app counts fewer
   * than a hundred beats, half of the songs could as well be counted twice as
   * fast. There the learner's own taps decide.
   */
  app: string | null;
  /** In how many of a hundred cases the app was right when it said so. Null where it does not guess but measures. */
  trust: number | null;
  /** What it measured, and the same of the middle one of the other records. */
  value?: number;
  middle?: number;
  /** The home note it found, 0 for C to 11 for B. */
  home?: number;
}

/** How often the app was right on made-up records, of a hundred. */
export const TRUST = { sureMode: 94, perhapsMode: 74, swing: 92, busy: 91 } as const;

/** Other records needed before one can be called busier or brighter than the rest. */
export const ENOUGH_OTHERS = 7;
/** Only what stands out is asked: the lowest and the highest share of the records. */
const OUTER = 0.3;

export interface Opening {
  key: string;
  title: string;
  artist: string;
  by: Heard['by'];
  sound: Sound;
  /** The learner's own taps, where there are any. */
  tapped: number | null;
}

/** The songs whose first fifteen seconds were measured, each by its latest hearing, and the one heard last first. */
export function measured(tracks: readonly TrackVerdicts[]): Opening[] {
  return tracks
    .flatMap((track) => {
      const last = track.listenings.findLast((one) => one.heard?.opening);
      return last ? [{ track, last }] : [];
    })
    .sort((a, b) => b.last.at - a.last.at)
    .map(({ track: { key, title, artist, listenings }, last }) => {
      const tapped = listenings.findLast((one) => one.tempo)?.tempo?.bpm ?? null;
      return { key, title, artist, by: last.heard!.by, sound: last.heard!.opening!, tapped };
    });
}

/** Whether a song has clearly more or less of something than the others, or neither. */
function standsOut(value: number, others: readonly number[]): 'less' | 'more' | null {
  if (others.length < ENOUGH_OTHERS) return null;
  const below = others.filter((x) => x < value).length / others.length;
  const above = others.filter((x) => x > value).length / others.length;
  return below <= OUTER && above >= 0.5 ? 'less' : above <= OUTER && below >= 0.5 ? 'more' : null;
}

/** What can be asked about the opening of a song. The others count only where they were heard the same way. */
export function turnsFor(song: Opening, all: readonly Opening[]): Turn[] {
  const { sound } = song;
  const others = all.filter((one) => one.key !== song.key && one.by === song.by);
  const turns: Turn[] = [{ ask: 'pace', app: null, trust: null }];
  if (sound.key)
    turns.push({
      ask: 'mode',
      app: sound.key.mode,
      trust: sound.key.ahead >= SURELY_KEY ? TRUST.sureMode : TRUST.perhapsMode,
      home: sound.key.pc,
    });
  const { between } = sound;
  if (between !== null && (between <= STRAIGHT || between >= SWUNG))
    turns.push({
      ask: 'swing',
      app: between >= SWUNG ? 'swung' : 'straight',
      trust: TRUST.swing,
    });
  for (const [ask, of] of [
    ['busy', (s: Sound) => s.starts],
    ['bright', (s: Sound) => s.brightness],
  ] as const) {
    const theirs = others.map((one) => of(one.sound));
    const how = standsOut(of(sound), theirs);
    if (how)
      turns.push({
        ask,
        app: OWN_ANSWERS[ask][how === 'less' ? 0 : 1],
        trust: ask === 'busy' ? TRUST.busy : null,
        value: of(sound),
        middle: median(theirs),
      });
  }
  return turns;
}

/** So near to a hundred that either answer will do, as a share. */
const ON_THE_BORDER = 0.04;

/** Holds what was guessed of the pace against the learner's own taps. */
export function paceSays(
  said: string,
  { bpm }: Pick<TapReading, 'bpm'>,
): 'right' | 'wrong' | 'border' {
  if (Math.abs(bpm / PACE - 1) <= ON_THE_BORDER) return 'border';
  return (bpm > PACE ? 'faster' : 'slower') === said ? 'right' : 'wrong';
}

/** One answer about a record of one's own, as it is kept. */
export interface OwnAnswer {
  /** The learner's day. */
  day: string;
  /** The song, by the key of its verdicts. */
  song: string;
  ask: Ask;
  said: string;
  /** What it was set beside: what the app measured, or for the pace what the taps came to. */
  beside: string;
}

/** The latest answers, and how many of them agree with what they were set beside. */
export function agreement(
  answers: readonly OwnAnswer[],
  latest = 20,
): { of: number; same: number } {
  const seen = answers.slice(-latest);
  return { of: seen.length, same: seen.filter((one) => one.said === one.beside).length };
}

/** So many questions in a round with kept openings. */
export const ROUND = 5;

/**
 * A round over several songs whose openings were kept: one question for each,
 * and the kinds of question in turn, so that nobody can settle into one.
 */
export function ownRound(
  songs: readonly Opening[],
  all: readonly Opening[],
  roll: () => number,
): { song: Opening; turn: Turn }[] {
  const deck = [...songs];
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(roll() * (i + 1));
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  const asked = new Map<Ask, number>();
  return deck.slice(0, ROUND).map((song) => {
    const open = turnsFor(song, all);
    const rarest = Math.min(...open.map(({ ask }) => asked.get(ask) ?? 0));
    const fresh = open.filter(({ ask }) => (asked.get(ask) ?? 0) === rarest);
    const turn = fresh[Math.floor(roll() * fresh.length)]!;
    asked.set(turn.ask, (asked.get(turn.ask) ?? 0) + 1);
    return { song, turn };
  });
}
