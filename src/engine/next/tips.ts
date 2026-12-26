// The songs that were put forward: what is kept of each, what stands behind
// them, and what became of them.

import type { TrackVerdicts } from '../listen/verdicts';
import { songSlug } from '../songs/library';
import type { JudgedSong } from '../taste/songs';
import { areSameWords, titleWords } from '../taste/years';
import { isOneSong, type CatalogueSong, type Origin } from './catalogue';
import { LEAST_KNOWN, WELL_KNOWN, type Candidate, type Pick } from './choose';
import type { Known, Model, Told, TieKind } from './model';

/** Judged songs that have something in common with a song, as they stood when it was put forward. */
export interface Because {
  kind: TieKind;
  by: string[];
  /** Of so many judged songs, so many are liked. */
  liked: number;
  of: number;
  /** And so many songs without a verdict are among those played most. */
  played: number;
  /** A few of them all. */
  titles: string[];
}

/** A song that was put forward. It is kept under the key it has in the listening lab. */
export interface Tip extends Candidate {
  key: string;
  /** When its five were chosen, and where it stood among them. */
  round: number;
  place: number;
  isQuestion: boolean;
  /** What the app expected, and the usual share of liked songs at the time. */
  chance: number;
  usual: number;
  because: Because[];
  /** Set aside for now, and when. */
  laterAt?: number;
}

/** The singer to look for: the first that the catalogue names. */
export const singerOf = ({ singers }: Known): string => singers[0] ?? '';

export const keyOfTip = (song: Known): string => `x-${songSlug(`${song.title} ${singerOf(song)}`)}`;

/** So many songs are named as the reason for one. */
const NAMED = 3;

export function tipFrom(
  { song, isQuestion, chance, ties }: Pick,
  { usual }: Model,
  { round, place }: { round: number; place: number },
): Tip {
  const { id, title, writers, singers, kinds, year, fame } = song;
  return {
    ...{ id, title, writers, singers, kinds, year, fame },
    key: keyOfTip(song),
    round,
    place,
    isQuestion,
    chance,
    usual,
    because: ties.map(({ kind, by, songs }) => {
      const judged = songs.filter((one) => !one.isPlayed);
      return {
        kind,
        by,
        liked: judged.filter((one) => one.isLiked).length,
        of: judged.length,
        played: songs.length - judged.length,
        titles: songs.slice(0, NAMED).map((one) => one.title),
      };
    }),
  };
}

/** Everything known of the judged songs: from the sleeve, from the catalogue, and of a song that was put forward from there. */
export function toldFrom(
  songs: readonly JudgedSong[],
  origins: readonly Origin[],
  tips: readonly Tip[],
): Told[] {
  const known = new Map(origins.map((one) => [one.key, one]));
  const put = new Map(tips.map((one) => [one.key, one]));
  return songs.map((song): Told => {
    const [origin, tip] = [known.get(song.key), put.get(song.key)];
    return {
      key: song.key,
      title: song.title,
      isLiked: song.isLiked,
      record: song.record,
      writers: tip?.writers ?? origin?.writers ?? song.writers,
      singers: tip?.singers ?? (song.artist ? [song.artist] : []),
      kinds: tip?.kinds ?? origin?.kinds ?? [],
      // (The song's own year, where the catalogue has it: that of a recording may be decades later.)
      year: tip?.year ?? origin?.year ?? song.year,
    };
  });
}

/** Songs set aside come back after so long. */
export const LATER = 60 * 24 * 3600 * 1000;
/** With fewer songs than this to choose from, less known ones are taken in. */
const FEW = 40;

export interface Choice {
  candidates: Candidate[];
  /** The number of Wikipedias in which each of them has a page, at least. */
  floor: number;
}

/**
 * The songs that may be put forward: single songs, known well enough, and none
 * that somebody has judged, has on their list, or was given before.
 */
export function candidatesFrom(
  catalogue: readonly CatalogueSong[],
  {
    titles,
    tips,
    now,
    isLessKnown,
  }: {
    /** Titles that must not come up. */
    titles: readonly string[];
    tips: readonly Tip[];
    now: number;
    isLessKnown: boolean;
  },
): Choice {
  const never = [
    ...titles,
    ...tips.filter(({ laterAt }) => !laterAt || now - laterAt < LATER).map(({ title }) => title),
  ].map(titleWords);
  const free: CatalogueSong[] = [];
  const names = new Set<string>();
  for (const song of [...catalogue].sort((a, b) => b.fame - a.fame)) {
    if (song.fame < LEAST_KNOWN || !isOneSong(song)) continue;
    const words = titleWords(song.title);
    // The song and its single may both be in there. The better known of the two stands for both.
    const name = [...words].sort().join(' ');
    if (names.has(name) || never.some((other) => areSameWords(words, other))) continue;
    names.add(name);
    free.push(song);
  }
  let floor = isLessKnown ? LEAST_KNOWN : WELL_KNOWN;
  const enough = () =>
    free.filter(({ fame }) => fame >= floor).length >= Math.min(FEW, free.length);
  while (floor > LEAST_KNOWN && !enough()) floor -= 1;
  return { candidates: free.filter(({ fame }) => fame >= floor), floor };
}

export interface Count {
  liked: number;
  of: number;
}

/** What became of the songs put forward: the best guesses, and the questions among them. */
export function tally(
  tips: readonly Tip[],
  judged: readonly JudgedSong[],
): { best: Count; asked: Count } {
  const verdicts = new Map(judged.map(({ key, isLiked }) => [key, isLiked]));
  const count = (some: readonly Tip[]): Count => {
    const said = some.flatMap(({ key }) => verdicts.get(key) ?? []);
    return { liked: said.filter(Boolean).length, of: said.length };
  };
  return {
    best: count(tips.filter((tip) => !tip.isQuestion)),
    asked: count(tips.filter((tip) => tip.isQuestion)),
  };
}

/** What the ear can catch in the opening of a song. */
export const CATCHES = ['voice', 'instruments', 'mode', 'tempo'] as const;
export type Catch = (typeof CATCHES)[number];

/** What is noted of the fewest judged songs, and of how many it is. */
export function leastNoted(tracks: readonly TrackVerdicts[]): { what: Catch; of: number } {
  const counts = CATCHES.map((what) => ({
    what,
    of: tracks.filter(({ listenings }) =>
      listenings.some((l) =>
        what === 'voice'
          ? l.voiceAtSeconds !== null
          : what === 'instruments'
            ? l.instruments.length > 0
            : what === 'mode'
              ? l.mode !== null && l.mode !== 'unsure'
              : l.tempo !== null,
      ),
    ).length,
  }));
  return counts.reduce((least, one) => (one.of < least.of ? one : least));
}
