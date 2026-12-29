// The song library: the tunes that ship with the app plus the learner's own,
// each parsed once into a score and a plan of chunks to learn.

import { BUILT_IN_TUNES } from '../../content/tunes';
import { chooseLeafBars, isLongSong, planChunks, type ChunkPlan } from '../score/chunks';
import { formOf } from '../score/form';
import { parseScore, ScoreError, type Score } from '../score/score';
import type { Others } from './whole';

/**
 * Which reading of pieces this is. It goes up by one whenever the app has learned to read the free
 * pieces, or files of notes, better: songs from before then offer to be brought up to date. Where
 * only a handful of all the pieces are other than before it stays, for every song would offer it.
 */
export const READING = 5;

export interface SongRecord {
  /** Letters, digits and dashes only: it becomes part of skill ids. */
  id: string;
  title: string;
  abc: string;
  /** Where the notes came from, in the learner's words. */
  source: string;
  origin: 'built-in' | 'mine';
  instrument?: 'keys' | 'guitar' | 'voice';
  purpose?: string;
  addedAt?: number;
  /** The reading (READING) that its notes come from. Nothing where it is older than the first that was counted. */
  reading?: number;
  /** The library it was found in, the terms it is given away under, and who typed the notes in. */
  terms?: SongTerms;
  /** Everybody else who plays in it. They are heard with it, and nothing of theirs is practised. */
  others?: Others;
  /** The notes as they first arrived, once they have been changed here. */
  original?: string;
  editedAt?: number;
  /** Bars where the smallest pieces begin, where a change or the form of the song has moved them from the usual places. */
  cuts?: number[];
  /**
   * Bars where the sections of a long song begin. They are written down once, when it is added,
   * so that what is learned of it keeps its names if the app should one day hear its form in
   * another way.
   */
  sections?: number[];
  /** The bar that the section to learn first begins with. */
  first?: number;
  /** A goal for later: sessions leave it alone until it is chosen. */
  waits?: boolean;
  /** Its words are spoken and not sung, over a beat. Sessions have nothing to do with it. */
  spoken?: Spoken;
}

export interface Spoken {
  /** The beat that goes under it (see engine/beats), and on which bar of its round the verse begins, counted from 0. */
  beat?: string;
  beatBar?: number;
  /** How each syllable is said: a sign for each (see engine/beats/flows). */
  accents?: string;
}

export interface SongTerms {
  library: string;
  licence: string;
  /** Its page there. */
  url?: string;
  /** Whom to thank, as the library asks for it. */
  credit?: string;
}

export interface Song extends SongRecord {
  score: Score;
  plan: ChunkPlan;
}

/** Turns any title into a safe id: "The Skye Boat Song" becomes "the-skye-boat-song". */
export function songSlug(text: string): string {
  const slug = text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'song';
}

/** Parses a record into a song. Throws ScoreError when the notation cannot be read. */
export function loadSong(record: SongRecord): Song {
  const score = parseScore(record.abc);
  if (score.melody.length === 0) throw new ScoreError('This tune has no notes.');
  return {
    ...record,
    id: songSlug(record.id),
    score,
    plan: planChunks(score, record),
  };
}

/** A song without what says how it is cut into pieces. */
export function uncut<T extends SongRecord>(song: T): Omit<T, 'cuts' | 'sections' | 'first'> {
  const { cuts: _cuts, sections: _sections, first: _first, ...rest } = song;
  return rest;
}

/** A song that is new here, as it is kept: a long one with its sections. */
export function inSections<T extends Pick<SongRecord, 'abc' | 'cuts' | 'sections'>>(
  record: T,
): T & Pick<SongRecord, 'cuts' | 'sections'> {
  const score = parseScore(record.abc);
  if (record.sections || !isLongSong(score)) return record;
  return { ...record, ...formOf(score, chooseLeafBars(score)) };
}

export function builtInSongs(): Song[] {
  return BUILT_IN_TUNES.map((t) => {
    const title = /^T:(.*)$/m.exec(t.abc)?.[1]?.trim() ?? t.id;
    return loadSong({
      id: t.id,
      title,
      abc: t.abc,
      source: 'Written for this app',
      origin: 'built-in',
      instrument: t.instrument,
      purpose: t.purpose,
      ...(t.others ? { others: { abc: t.others, before: 0, after: 0 } } : {}),
    });
  });
}

export const PACK_FORMAT = 'reprise-private-pack';

export interface PackVinylTrack {
  record: number;
  side: string;
  track: number;
  title: string;
  writers: string;
  artist: string;
  /**
   * "liked", "not_liked" or "unheard", as marked when the pack was made. "aside"
   * is for a record nobody means to judge: it is listed and counts for nothing.
   */
  label: string;
  dagger: boolean;
  recordTitle?: string;
}

export interface PrivatePack {
  format: typeof PACK_FORMAT;
  version: 1;
  songs: { id: string; title: string; abc: string; source: string }[];
  vinyl: PackVinylTrack[];
}

export class PackError extends Error {}

/** Checks a private pack file and returns it in a known shape. Songs that cannot be read are reported, not dropped silently. */
export function readPack(input: unknown): { pack: PrivatePack; problems: string[] } {
  if (typeof input !== 'object' || input === null)
    throw new PackError('This file is not a song pack.');
  const file = input as Record<string, unknown>;
  if (file.format !== PACK_FORMAT) throw new PackError('This file is not a Reprise song pack.');
  if (file.version !== 1)
    throw new PackError('This pack was made for a different version of the app.');
  const problems: string[] = [];
  const songs: PrivatePack['songs'] = [];
  for (const raw of Array.isArray(file.songs) ? file.songs : []) {
    const s = raw as Record<string, unknown>;
    if (typeof s.title !== 'string' || typeof s.abc !== 'string') {
      problems.push('A song entry has no title or no notes and was skipped.');
      continue;
    }
    try {
      parseScore(s.abc);
      songs.push({
        id: songSlug(typeof s.id === 'string' ? s.id : s.title),
        title: s.title,
        abc: s.abc,
        source: typeof s.source === 'string' ? s.source : '',
      });
    } catch (error) {
      problems.push(
        `"${s.title}" could not be read: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  const vinyl: PackVinylTrack[] = [];
  for (const raw of Array.isArray(file.vinyl) ? file.vinyl : []) {
    const v = raw as Record<string, unknown>;
    if (typeof v.title !== 'string') continue;
    vinyl.push({
      record: Number(v.record) || 0,
      side: String(v.side ?? ''),
      track: Number(v.track) || 0,
      title: v.title,
      writers: String(v.writers ?? ''),
      artist: String(v.artist ?? ''),
      label: String(v.label ?? 'unheard'),
      dagger: v.dagger === true || v.dagger === 'yes',
      ...(typeof v.recordTitle === 'string' ? { recordTitle: v.recordTitle } : {}),
    });
  }
  return { pack: { format: PACK_FORMAT, version: 1, songs, vinyl }, problems };
}

/** A stable key for a track of the record box: "3B4" is record 3, side B, track 4. */
export function vinylKey(track: Pick<PackVinylTrack, 'record' | 'side' | 'track'>): string {
  return `${track.record}${track.side}${track.track}`;
}
