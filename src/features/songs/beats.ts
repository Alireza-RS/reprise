// The beats as pieces: each goes round and round, with a switch for every
// instrument of it. And the verses, which are words spoken over one of them.

import { instrumentFile } from '../../app/host';
import { ownBeats, store } from '../../app/state';
import { playLayers, type Layered } from '../../audio/layers';
import {
  barsOf,
  beatOf,
  beatOfOwn,
  BEATS,
  fileOf,
  keptAs,
  turned,
  type Beat,
  type OwnBeat,
} from '../../engine/beats/beats';
import { accentIn } from '../../engine/beats/flows';
import type { Piece, PiecePart, SungSpot } from '../../engine/player/piece';
import { performAllNotes } from '../../engine/score/score';
import type { Song } from '../../engine/songs/library';
import { keepResting, restingIn } from './player';

/** A beat that can be played: one of the app's, or one of the learner's own with its file. */
export interface Sounding {
  beat: Beat;
  own?: OwnBeat;
}

/** The beat with this id. Null where there is none: it may have been removed. */
export function beatNamed(id: string): Sounding | null {
  const kept = keptAs(id);
  if (kept === null) {
    const beat = beatOf(id);
    return beat ? { beat } : null;
  }
  const own = ownBeats.value.find((one) => one.id === kept)?.beat;
  return own ? { beat: beatOfOwn(kept, own), own } : null;
}

/** All of them: those that came with the app first. */
export const allBeats = (): Sounding[] => [
  ...BEATS.map((beat) => ({ beat })),
  ...ownBeats.value.map(({ id, beat: own }) => ({ beat: beatOfOwn(id, own), own })),
];

const soundOf = ({ beat, own }: Sounding): Layered => ({
  key: beat.id,
  layers: beat.parts.map(({ id }) => ({
    id,
    file: own ? () => fileOfOwn(own) : () => instrumentFile(fileOf(beat.id, id), true),
  })),
  marked: !own,
  from: beat.from,
  long: beat.long,
  ...(beat.clip ? { clip: beat.clip } : {}),
  ...(own
    ? {
        missing:
          'The sound file of this beat could not be played. It may not be on this device: a record that travels between devices can leave large files behind. Or this device cannot read that kind of file.',
      }
    : {}),
});

async function fileOfOwn({ file }: OwnBeat): Promise<ArrayBuffer> {
  const kept = await store.getBlob(file);
  if (!kept) throw new Error('The sound of this beat is not on this device');
  return kept.blob.arrayBuffer();
}

/** How a beat goes round under something: how fast, how many bars of it, and with which bar of its own it begins. */
interface Round {
  rate: number;
  /** How long a bar is as it is counted, in seconds. */
  bar: number;
  /** How many bars the piece has before it begins again, and how many the beat has. */
  bars: number;
  each: number;
  /** On which bar of the beat the piece begins. */
  first: number;
}

/** What the parts of a beat do in a piece that is made of one or more rounds of it. */
function partsIn({ parts }: Beat, { rate, bar, bars, each, first }: Round): PiecePart[] {
  if (rate === 1 && bars === each && first === 0) return [...parts];
  const round = each * bar;
  const rounds = Math.ceil(bars / each) + 1;
  return parts.map(({ shape, ...part }) => ({
    ...part,
    // (Played faster it is higher too, and its notes are no longer those that are written down.)
    ...(rate === 1 ? {} : { isUnpitched: true }),
    spots: Array.from({ length: rounds }, (_, r) =>
      part.spots.map((spot) => ({
        ...spot,
        at: spot.at / rate + r * round - first * bar,
        dur: spot.dur / rate,
      })),
    )
      .flat()
      .filter(({ at }) => at > -1e-3 && at < bars * bar - 1e-3),
    ...(shape ? { shape: { ...shape, every: shape.every / rate } } : {}),
  }));
}

/** A beat as a piece that goes round, by itself or with something over it. */
function goingRound(
  sounding: Sounding,
  round: Round,
  about: Pick<Piece, 'name' | 'title' | 'home' | 'silent' | 'onSwitch'>,
  over: { parts?: PiecePart[]; words?: SungSpot[]; numberOf?: (bar: number) => number } = {},
): Piece {
  const { beat } = sounding;
  const { rate, bar, bars, each, first } = round;
  const seconds = bars * bar;
  return {
    ...about,
    parts: [...(over.parts ?? []), ...partsIn(beat, round)],
    bars: barsOf(bars, bar, over.numberOf),
    seconds,
    isRound: true,
    isRecorded: true,
    ...(over.words ? { words: over.words } : {}),
    ...(rate === 1 && beat.key ? { harmony: { key: beat.key } } : {}),
    begin: (from, { silent, onFail, cue }) => {
      const { elapsed, ...playing } = playLayers(soundOf(sounding), {
        from: (from + first * bar) % (each * bar),
        rate,
        silent,
        onFail,
        cue,
      });
      return { ...playing, at: () => (from + elapsed()) % seconds };
    },
  };
}

/** By the page it has it is known again, and so are the switches that were left off in it. */
export const aboutPage = (home: string, title: string) => ({
  name: home,
  title,
  home,
  silent: () => restingIn(home) ?? [],
  onSwitch: (silent: readonly string[]) => keepResting(home, silent),
});

/** A beat by itself, at its own speed. */
export function pieceOfBeat(sounding: Sounding): Piece {
  const { beat } = sounding;
  const { id, title, bars, long } = beat;
  const round = { rate: 1, bar: long / bars, bars, each: bars, first: 0 };
  return goingRound(sounding, round, aboutPage(`beat/${id}`, title));
}

/** The beat that a verse was written on, or of those that came with the app the one whose speed is nearest to it. */
export function beatUnder({ spoken, score }: Pick<Song, 'spoken' | 'score'>): Sounding {
  const chosen = spoken?.beat === undefined ? null : beatNamed(spoken.beat);
  if (chosen) return chosen;
  const off = (beat: Beat) => Math.abs(Math.log(turned(beat, score.tempoBpm).rate));
  return { beat: BEATS.reduce((best, one) => (off(one) < off(best) ? one : best)) };
}

/** A verse comes again after so many bars: a number that a beat divides into, so that it always begins at the same place of it. */
function comesAgainAfter(bars: number): number {
  const [few] = [1, 2, 4, 8].filter((count) => bars <= count);
  return few ?? Math.ceil(bars / 4) * 4;
}

/** What the words of a verse are kept under among its parts. */
const WORDS = 'words';

/** A verse: its words over its beat, again and again. Nobody says them but whoever wants to. */
export function pieceOfVerse(song: Song): Piece {
  const { score, spoken } = song;
  const under = beatUnder(song);
  const { rate, bars: each } = turned(under.beat, score.tempoBpm);
  const bar = under.beat.long / rate / each;
  const long = score.playOrder.length;
  const again = comesAgainAfter(long);
  // Where the verse is longer than the beat, the beat goes round until the verse is over.
  const bars = Math.max(1, Math.ceil(again / each)) * each;
  const times = Math.max(1, Math.floor(bars / again));
  const tick = bar / score.barTicks;
  const notes = performAllNotes(score, 0);
  // (Where the notes were changed so that there are more or fewer of them, nobody knows any more which was which.)
  const accents = spoken?.accents?.length === notes.length ? spoken.accents : '';
  const once = notes.map(({ note, startTick }, i): SungSpot => ({
    mark: note.startChar,
    at: startTick * tick,
    dur: note.durTicks * tick,
    high: 0,
    word: note.lyric || '●',
    ...(note.lyricContinues ? { joined: true } : {}),
    ...accentIn(accents[i]),
  }));
  const words = Array.from({ length: times }, (_, time) =>
    once.map((one) => ({ ...one, at: one.at + time * again * bar })),
  ).flat();
  return goingRound(
    under,
    { rate, bar, bars, each, first: (spoken?.beatBar ?? 0) % each },
    aboutPage(`song/${song.id}`, song.title),
    {
      parts: [{ id: WORDS, name: 'The words', spots: words, isUnheard: true }],
      words,
      // (Its bars are counted as on its page, each time anew.)
      numberOf: (b) => score.bars[score.playOrder[b % again] ?? -1]?.number ?? 0,
    },
  );
}
