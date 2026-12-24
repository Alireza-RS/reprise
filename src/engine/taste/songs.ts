// What is known of each song somebody has judged: the verdict, and everything
// that can be counted about the song.

import { SURELY_KEY, SWUNG, STRAIGHT, type Sound } from '../listen/sound';
import {
  INSTRUMENTS,
  verdictOf,
  type Heard,
  type Listening,
  type TrackVerdicts,
} from '../listen/verdicts';
import { vinylKey, type PackVinylTrack } from '../songs/library';
import type { SongYear } from './years';

/** Which stretch of the song a number is taken from. */
export type Part = 'opening' | 'whole';
export type By = Heard['by'];

export interface JudgedSong {
  key: string;
  title: string;
  artist: string;
  writers: string[];
  /** The record it is on. Songs that came without one stand alone. */
  record: string;
  recordTitle: string;
  isLiked: boolean;
  /** Marked on the sleeve as made over from one channel into two. Null where nothing is known. */
  dagger: boolean | null;
  /** When it first came out, if anybody has looked it up. */
  year: number | null;
  /** The listening in which the song was judged or measured last, for each way of hearing it. */
  heard: Partial<Record<By, Heard>>;
  /** What the ear said, put together from all listenings. */
  ear: Pick<Listening, 'tempo' | 'mode' | 'instruments' | 'voiceAtSeconds'>;
}

/** "Gilbert & Sullivan" and "Gilbert, Sullivan" are two people each. */
export function namesIn(writers: string): string[] {
  return writers
    .split(/\s*(?:[,;/&]|\band\b)\s*/i)
    .map((name) => name.replace(/^(?:arr|words|music|lyrics?)\b[.:]?\s*/i, '').trim())
    .filter((name) => name !== '' && !/^(?:trad(?:itional)?|unknown|anon)\b\.?$/i.test(name));
}

const LABELS: Record<string, boolean> = { liked: true, not_liked: false };

/**
 * Every song with a verdict. A mark that came with the list stands; otherwise
 * the first listening with both answers counts, or else the last one that has
 * a final answer. Records laid aside as a whole say nothing about their songs.
 */
export function judgedSongs(
  list: readonly PackVinylTrack[],
  tracks: readonly TrackVerdicts[],
  years: readonly SongYear[] = [],
): JudgedSong[] {
  const listed = new Map(list.map((track) => [vinylKey(track), track]));
  const played = new Map(tracks.map((track) => [track.key, track]));
  const yearOf = new Map(years.map(({ key, year }) => [key, year]));
  const out: JudgedSong[] = [];
  for (const key of new Set([...listed.keys(), ...played.keys()])) {
    const [onList, track] = [listed.get(key), played.get(key)];
    const listenings = track?.listenings ?? [];
    const final =
      (track && verdictOf(track)?.final) ??
      listenings.findLast((l) => l.final !== null)?.final ??
      null;
    const isLiked = LABELS[onList?.label ?? ''] ?? LABELS[final ?? ''];
    if (isLiked === undefined || onList?.label === 'aside') continue;
    const last = <K extends keyof Listening>(name: K): Listening[K] | null =>
      listenings.findLast((l) => l[name] !== null && l[name] !== undefined)?.[name] ?? null;
    const heard: JudgedSong['heard'] = {};
    for (const { heard: one } of listenings) if (one) heard[one.by] = one;
    const album = track?.album?.trim() ?? '';
    out.push({
      key,
      title: onList?.title ?? track!.title,
      artist: onList?.artist ?? track!.artist,
      writers: namesIn(onList?.writers ?? ''),
      record: onList ? String(onList.record) : album ? album.toLowerCase() : `alone ${key}`,
      recordTitle: onList ? onList.recordTitle || `Record ${onList.record}` : album,
      isLiked,
      dagger: onList ? onList.dagger : null,
      year: yearOf.get(key) ?? null,
      heard,
      ear: {
        tempo: last('tempo'),
        mode: listenings.findLast((l) => l.mode && l.mode !== 'unsure')?.mode ?? null,
        instruments: listenings.findLast((l) => l.instruments.length > 0)?.instruments ?? [],
        voiceAtSeconds: last('voiceAtSeconds'),
      },
    });
  }
  return out;
}

export interface Feature {
  id: string;
  name: string;
  /** What it is, in a sentence. */
  about: string;
  /** What a song is that has more of it, and one that has less. */
  more: string;
  less: string;
  /** Where it is yes or no (1 or 0): what can be said of the songs that have it. */
  isYesNo?: string;
  /** Numbers of which not the distance counts but how many times as much one is as the other. */
  isTimes?: true;
  /** Where it comes from. */
  from: 'sound' | 'ear' | 'list';
  of(song: JudgedSong, sound: Sound | null): number | null;
  /** The number, said, and what it counts. */
  say(value: number): string;
  unit?: string;
  /** On a scale the number is shown multiplied by this. */
  per?: number;
  /** The name of a year has no comma in it. */
  isYear?: true;
}

const yes = (x: boolean | null | undefined) => (x === null || x === undefined ? null : x ? 1 : 0);
const round = (x: number, to = 1) => String(Math.round(x / to) * to);

/** Everything that can be compared, in the order in which a model takes it up. */
export const FEATURES: readonly Feature[] = [
  {
    id: 'tempo',
    name: 'Tempo',
    about: 'How fast the beat goes. Where you have tapped it, your taps count.',
    more: 'faster',
    less: 'slower',
    isTimes: true,
    from: 'sound',
    // Fingers know better than the app which pulse is the beat.
    of: (song, sound) => song.ear.tempo?.bpm ?? sound?.tempo?.bpm ?? null,
    say: (bpm) => `${round(bpm)} beats a minute`,
    unit: 'beats/min',
  },
  {
    id: 'starts',
    name: 'Busyness',
    about: 'How many notes and hits begin in each second.',
    more: 'busier',
    less: 'sparser',
    isTimes: true,
    from: 'sound',
    of: (_, sound) => (sound && sound.starts > 0 ? sound.starts : null),
    say: (count) => `${count.toFixed(1)} a second`,
    unit: 'a second',
  },
  {
    id: 'brightness',
    name: 'Brightness',
    about:
      'The balance point of the sound: as much of it lies above this frequency as below. Brass and cymbals pull it up, strings and low voices down.',
    more: 'brighter',
    less: 'warmer',
    isTimes: true,
    from: 'sound',
    of: (_, sound) => (sound && sound.brightness > 0 ? sound.brightness : null),
    say: (hz) => `${round(hz, 10)} Hz`,
    unit: 'Hz',
  },
  {
    id: 'year',
    name: 'When it came out',
    about: 'The year of the first release that MusicBrainz knows of.',
    more: 'newer',
    less: 'older',
    from: 'list',
    of: ({ year }) => year,
    say: (year) => round(year),
    unit: 'year',
    isYear: true,
  },
  {
    id: 'mode',
    name: 'Major or minor',
    about: 'Your ear decides it, and where you have not said, the app, if it is sure of the key.',
    more: 'in major',
    less: 'in minor',
    isYesNo: 'are in major',
    from: 'sound',
    of: ({ ear }, sound) => {
      if (ear.mode && ear.mode !== 'unsure') return yes(ear.mode === 'major');
      return sound?.key && sound.key.ahead >= SURELY_KEY ? yes(sound.key.mode === 'major') : null;
    },
    say: (x) => (x ? 'major' : 'minor'),
  },
  {
    id: 'range',
    name: 'Swing of the loudness',
    about: 'How far it is from the soft moments to the loud ones.',
    more: 'more changeable in loudness',
    less: 'more even in loudness',
    from: 'sound',
    of: (_, sound) => sound?.range ?? null,
    say: (db) => `${db.toFixed(0)} decibels`,
    unit: 'decibels',
  },
  {
    id: 'plain',
    name: 'How plain the beat is',
    about:
      'How surely the beat comes round again: a metronome has nearly 100, free singing hardly any.',
    more: 'plainer in their beat',
    less: 'freer in their beat',
    from: 'sound',
    of: (_, sound) => sound?.tempo?.plain ?? (sound ? 0 : null),
    say: (x) => `${round(x * 100)} of 100`,
    per: 100,
  },
  {
    id: 'swung',
    name: 'Swung or straight',
    about: 'Whether the notes between two beats come late, as in swing, or halfway.',
    more: 'swung',
    less: 'straight',
    isYesNo: 'are swung',
    from: 'sound',
    of: (_, sound) => {
      const between = sound?.between ?? null;
      if (between === null) return null;
      return between >= SWUNG ? 1 : between <= STRAIGHT ? 0 : null;
    },
    say: (x) => (x ? 'swung' : 'straight'),
  },
  {
    id: 'voice',
    name: 'When the voice comes in',
    about: 'The moment at which you pressed the button for it.',
    more: 'later with the voice',
    less: 'sooner with the voice',
    from: 'ear',
    of: ({ ear }) => ear.voiceAtSeconds,
    say: (seconds) => `${round(seconds)} seconds`,
    unit: 'seconds',
  },
  ...INSTRUMENTS.map((name): Feature => ({
    id: `with ${name}`,
    name: name[0]!.toUpperCase() + name.slice(1),
    about: 'Counted in songs for which you ticked what you hear.',
    more: `with ${name}`,
    less: `without ${name}`,
    isYesNo: `have ${name}`,
    from: 'ear',
    // Where nothing at all was ticked, nobody was listening for instruments.
    of: ({ ear }) => (ear.instruments.length > 0 ? yes(ear.instruments.includes(name)) : null),
    say: (x) => (x ? `with ${name}` : `without ${name}`),
  })),
  {
    id: 'dagger',
    name: 'Made over from mono',
    about: 'Marked on the sleeve as an older recording with one channel, made over into two.',
    more: 'marked with the dagger',
    less: 'without the dagger',
    isYesNo: 'carry the dagger',
    from: 'list',
    of: ({ dagger }) => yes(dagger),
    say: (x) => (x ? 'with the dagger' : 'without the dagger'),
  },
];

/** What was heard of a song in one stretch of it, one way of hearing. */
export const soundOf = (song: JudgedSong, by: By, part: Part): Sound | null =>
  song.heard[by]?.[part] ?? null;
