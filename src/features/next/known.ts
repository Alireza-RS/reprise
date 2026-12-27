// All that the page goes by, put together from the record and from what
// Wikidata has said.

import { docsVersion, now, store } from '../../app/state';
import type { TrackVerdicts } from '../../engine/listen/verdicts';
import { isTheirs, type Judged } from '../../engine/next/catalogue';
import { chooseNext, type Candidate } from '../../engine/next/choose';
import {
  learn,
  withoutLostRecords,
  withPlayed,
  type Model,
  type Told,
} from '../../engine/next/model';
import { keyOf, type PlayList } from '../../engine/next/plays';
import { candidatesFrom, tipFrom, toldFrom, type Tip } from '../../engine/next/tips';
import { songSlug, type PackVinylTrack } from '../../engine/songs/library';
import { judgedSongs, type JudgedSong } from '../../engine/taste/songs';
import type { SongYear } from '../../engine/taste/years';
import type { Said, Subject } from './asking';

/** What such a song is kept under in the record, and a list of plays. */
export const TIP = 'tip';
export const PLAYS = 'plays';

export interface Docs {
  vinyl: readonly PackVinylTrack[];
  tracks: readonly TrackVerdicts[];
  years: readonly SongYear[];
  tips: readonly Tip[];
  lists: readonly PlayList[];
}

export async function readDocs(): Promise<Docs> {
  const all = async <T>(kind: string) => (await store.listDocs<T>(kind)).map(({ data }) => data);
  const [vinyl, tracks, years, tips, lists] = await Promise.all([
    all<PackVinylTrack>('vinyl'),
    all<TrackVerdicts>('verdict'),
    all<SongYear>('year'),
    all<Tip>(TIP),
    all<PlayList>(PLAYS),
  ]);
  return { vinyl, tracks, years, tips, lists };
}

/** So many of the songs played most count as liked. */
const PLAYED = 100;

export interface AllKnown {
  judged: JudgedSong[];
  /** Songs that are played most and have no verdict. */
  played: Judged[];
  /** Titles that must not be put forward: judged, waiting for a verdict on a list, or played already. */
  titles: string[];
}

export function knownFrom({ vinyl, tracks, years, lists }: Docs): AllKnown {
  const judged = judgedSongs(vinyl, tracks, years);
  const had = new Set(judged.map(({ title, artist }) => keyOf({ title, artist })));
  const played = new Map<string, Judged>();
  // The first of every list, then the second of every list, and so on.
  const longest = Math.max(0, ...lists.map(({ songs }) => songs.length));
  for (let i = 0; i < longest && played.size < PLAYED; i += 1)
    for (const { songs } of lists) {
      const song = songs[i];
      if (!song?.artist || had.has(keyOf(song))) continue;
      const key = `p-${songSlug(`${song.title} ${song.artist}`)}`;
      if (!played.has(key)) played.set(key, { key, ...song, writers: [] });
    }
  return {
    judged,
    played: [...played.values()],
    titles: [
      ...vinyl.map(({ title }) => title),
      ...judged.map(({ title }) => title),
      ...lists.flatMap(({ songs }) => songs.map(({ title }) => title)),
    ],
  };
}

/** What Wikidata is asked about. (Of a song that came from there everything is known but its writers' other songs.) */
export function subjectOf({ judged, played }: AllKnown, tips: readonly Tip[]): Subject {
  const put = new Set(tips.map(({ key }) => key));
  const isLiked = new Map(judged.map((song) => [song.key, song.isLiked]));
  return {
    songs: [...judged.filter(({ key }) => !put.has(key)), ...played],
    // (A song that is played most and has no verdict is liked.)
    isLoved: (key) => isLiked.get(key) ?? true,
    liked: tips.filter(({ key }) => isLiked.get(key)).map(({ id }) => id),
  };
}

export const verdictsFrom = (known: AllKnown, said: Said, tips: readonly Tip[]): Told[] =>
  withoutLostRecords(toldFrom(known.judged, said.origins, tips));

export function modelFrom(known: AllKnown, said: Said, tips: readonly Tip[]): Model {
  const origins = new Map(said.origins.map((one) => [one.key, one]));
  const played = known.played.map(({ key, title, artist }): Told => {
    const { writers = [], kinds = [], year = null } = origins.get(key) ?? {};
    const singers = artist ? [artist] : [];
    return {
      key,
      title,
      singers,
      writers,
      kinds,
      year,
      isLiked: true,
      record: key,
      isPlayed: true,
    };
  });
  return withPlayed(learn(verdictsFrom(known, said, tips)), played);
}

/** The songs that count as written by those who were asked about. */
const byThem = ({ songs, writerIds }: Said) => {
  const people = new Set(writerIds);
  return songs.filter((song) => isTheirs(song, people));
};

export const songsToChooseFrom = (
  known: AllKnown,
  said: Said,
  tips: readonly Tip[],
  isLessKnown: boolean,
): { candidates: Candidate[]; floor: number } =>
  candidatesFrom(byThem(said), {
    titles: known.titles,
    tips,
    now: now().getTime(),
    isLessKnown,
  });

/** Chooses the next five and keeps them. What was open before is set aside. */
export async function putForward(said: Said, isLessKnown: boolean): Promise<number> {
  const docs = await readDocs();
  const known = knownFrom(docs);
  const round = now().getTime();
  const { candidates } = songsToChooseFrom(known, said, docs.tips, isLessKnown);
  const model = modelFrom(known, said, docs.tips);
  const five = chooseNext(model, candidates, { seed: round % 2 ** 31 });
  if (five.length === 0) return 0;
  const isJudged = new Set(known.judged.map(({ key }) => key));
  for (const tip of docs.tips)
    if (!tip.laterAt && !isJudged.has(tip.key))
      await store.putDoc<Tip>(TIP, tip.key, { ...tip, laterAt: round });
  for (const [place, one] of five.entries()) {
    const tip = tipFrom(one, model, { round, place });
    await store.putDoc<Tip>(TIP, tip.key, tip);
  }
  docsVersion.value += 1;
  return five.length;
}
