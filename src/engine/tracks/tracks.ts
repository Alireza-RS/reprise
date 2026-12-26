// A song in separate sound files, one for each instrument, that belong together:
// as a studio has them, and as some shops sell them. What the record keeps of
// it, and what is seen of it while it plays.

import type { PieceBar, PiecePart, Spot } from '../player/piece';
import { IN_A_BAR } from '../beats/find';
import { kindOf } from '../score/players';
import type { ClickedBar } from './click';
import type { Cut } from './cut';

export interface Track {
  /** What it is called, such as "Piano". */
  name: string;
  /** What the sound file is called among the record's files. By that it is also told from the others. */
  file: string;
  bytes: number;
  seconds: number;
  /** How loud it is, from its beginning to its end: a sign for every step (see `written`). */
  loud: string;
  /** Where the file can be taken apart. Without it, it has to be unpacked whole. */
  cut?: Cut;
}

/** A song in separate files, as the record keeps it: the files lie among the record's files, and are never changed. */
export interface Tracks {
  title: string;
  tracks: Track[];
  seconds: number;
  /** How far all of them together are turned up or down, so that the song is about as loud as any other. */
  level: number;
  /** When it was added, in milliseconds. */
  added: number;
  /** Its bars, where one of the files is a click. */
  bars?: ClickedBar[];
  /** Otherwise its beat, where the app has heard a steady one: how fast it is, and where the first bar begins. */
  heard?: { bpm: number; first: number };
}

// ---- their names ---------------------------------------------------------------------------

const isPart = (sign: string | undefined): boolean =>
  sign !== undefined && /[\p{L}\p{N}]/u.test(sign);

/** How many signs at the beginning all of some names have in common, up to where a word ends. */
function sharedStart(names: readonly string[]): number {
  const [first = ''] = names;
  let same = 0;
  while (same < first.length && names.every((name) => name[same] === first[same])) same += 1;
  // (A word that some of them go on in belongs to those.)
  while (same > 0 && isPart(first[same - 1]) && names.some((name) => isPart(name[same]))) same -= 1;
  return same;
}

const turnedRound = (name: string): string => [...name].reverse().join('');

/** Without what stands around a name: spaces, strokes, full stops, and a bracket whose other half is not there. */
function bare(name: string): string {
  const own = name.replace(/\s+/g, ' ').replace(/^[\s.,:;+–—-]+|[\s.,:;+–—-]+$/g, '');
  const whole = /^\(([^()]*)\)$/.exec(own)?.[1];
  if (whole !== undefined) return whole.trim();
  const isWhole = own.split('(').length === own.split(')').length;
  return isWhole ? own : own.replace(/^[()\s]+|[()\s]+$/g, '');
}

/** What a shop writes behind the name of every instrument, with the key where that was changed. */
const SHOP = /[\s(]*custom backing track.*$/i;
/** A number in front that only puts files in order. */
const ORDER = /^\s*\d{1,2}[\s.-]+(?=\S)/;

/**
 * What a song is called and each part of it, by the names of its files. What
 * all of them have in common is the song, and what they differ in is the part.
 */
export function namesFrom(files: readonly string[]): { title: string; parts: string[] } {
  const names = files.map((name) =>
    name
      .replace(/\.[A-Za-z0-9]{1,5}$/, '')
      .replace(/[_\s]+/g, ' ')
      .trim()
      .replace(SHOP, ''),
  );
  if (names.length < 2) return { title: bare(names[0] ?? ''), parts: names.map(() => 'Part 1') };
  const start = sharedStart(names);
  const rest = names.map((name) => name.slice(start));
  const end = sharedStart(rest.map(turnedRound));
  const behind = end > 0 ? rest[0]!.slice(-end) : '';
  // (Three guitars may all be called one. Only what a stroke or a bracket sets apart is the song.)
  const isSong = /[^\p{L}\p{N}\s]/u.test(behind);
  const own = rest.map((name) => (isSong ? name.slice(0, -end) : name));
  const areInOrder = own.every((name) => ORDER.test(name));
  const parts = own.map((name, i) => {
    const called = bare(areInOrder ? name.replace(ORDER, '') : name);
    if (!/\p{L}/u.test(called)) return `Part ${called || i + 1}`;
    return called[0]!.toUpperCase() + called.slice(1);
  });
  const seen = new Map<string, number>();
  return {
    title: bare(names[0]!.slice(0, start)) || (isSong ? bare(behind) : ''),
    // (Two parts of the same name are told apart by a number.)
    parts: parts.map((name) => {
      const times = (seen.get(name) ?? 0) + 1;
      seen.set(name, times);
      return times > 1 ? `${name} ${times}` : name;
    }),
  };
}

/** Whether a part is the click that the others were recorded to, by its name. */
export const isClick = (name: string): boolean =>
  /\b(click|klick|clic\b|metronom|métronom)/i.test(name);

/** What is no instrument, and what is beaten and has no notes of its own. */
const NOISES = /\b(sound )?effects?\b|\bfx\b|noise|crowd|ambien/i;
const BEATEN =
  /drum|\bkicks?\b|snare|\bhi-? ?hats?\b|\bhats?\b|cymbal|\bclaps?\b|tamb|shaker|perc|\bbeats?\b|scratch|loop/i;
/** The instruments of a score from the top to the bottom. What is not here (keys, and whatever is new) stands below them. */
const IN_SCORES: readonly (readonly string[])[] = [
  ['voice'],
  ['recorder', 'flute', 'oboe', 'clarinet', 'bassoon', 'saxophone'],
  ['trumpet', 'horn', 'trombone', 'tuba', 'brass'],
  ['strings', 'violin', 'viola', 'cello'],
  ['guitar'],
];

/** How far down in a score a part stands: who sings at the top, then who plays a tune, the bass, and what is beaten. */
function placeOf(name: string): number {
  if (isClick(name)) return 9;
  if (NOISES.test(name)) return 8;
  if (BEATEN.test(name) && !/pitched/i.test(name)) return 7;
  const kind = kindOf({ name }) ?? '';
  const place = IN_SCORES.findIndex((some) => some.includes(kind));
  if (place >= 0) return place + IN_SCORES[place]!.indexOf(kind) / 10;
  return /bass/i.test(name) ? 6 : 5;
}

/** Who sings is in front of the band. */
function roleOf(name: string): Pick<PiecePart, 'role'> {
  const place = placeOf(name);
  return place === 7 ? { role: 'drums' } : place < 1 ? { role: 'tune' } : {};
}

/** Whether a part has notes that could be written down. */
export const hasNotes = (name: string): boolean => placeOf(name) < 7;

/** Some parts in the order of a score, by their places among those that were given. Of several the leading one comes first. */
export function inScoreOrder(names: readonly string[]): number[] {
  const leads = (name: string) => (/\b(lead|main)\b/i.test(name) ? 0 : 1);
  return names
    .map((name, i) => ({ name, i }))
    .sort(
      (a, b) =>
        placeOf(a.name) - placeOf(b.name) ||
        leads(a.name) - leads(b.name) ||
        a.name.localeCompare(b.name, 'en', { numeric: true }),
    )
    .map(({ i }) => i);
}

// ---- how loud they are ---------------------------------------------------------------------

/** How long a step is, in seconds: sixty-four of them are a stretch (see ./cut). */
export const STEP = 0.08;
const SIGNS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
const MOST = SIGNS.length - 1;

/** Some loudnesses as a word that is kept, a sign for each: the loudest is the last of sixty-four. */
export function written(loud: readonly number[]): string {
  const most = Math.max(...loud, 0);
  return most > 0 ? loud.map((one) => SIGNS[Math.round((MOST * one) / most)]).join('') : '';
}

/** Each of them again, from 0 to 1. */
export const readLoud = (word: string): number[] =>
  Array.from(word, (sign) => Math.max(0, SIGNS.indexOf(sign)) / MOST);

/** From so much of its loudest on a part is heard. */
const HEARD = 0.06;
/** So many times louder than before, and by so much of the loudest, it is a new sound and not the last one going on. */
const GROWN = 1.5;
const BY = 0.08;

/**
 * When a part sounds, one sound after another: a stroke, a note, a syllable. A
 * sound is over where it can be heard no more, and also where the next one
 * grows out of it.
 */
export function soundsIn(loud: readonly number[], every: number): Spot[] {
  const spots: Spot[] = [];
  const end = (from: number, until: number) =>
    spots.push({ at: from * every, dur: (until - from) * every, high: 0 });
  /** Where the sound that goes on began, or null in silence. While it fades the faintest place is kept in mind. */
  let from: number | null = null;
  let faint = { at: 0, is: 0 };
  let isGrowing = false;
  for (const [step, now] of loud.entries()) {
    if (now < HEARD) {
      if (from !== null) end(from, step);
      from = null;
    } else if (from === null) {
      from = step;
      isGrowing = true;
    } else if (isGrowing) {
      isGrowing = now >= loud[step - 1]!;
      if (!isGrowing) faint = { at: step, is: now };
    } else if (now <= faint.is) faint = { at: step, is: now };
    else if (now > faint.is * GROWN && now - faint.is > BY) {
      end(from, faint.at);
      from = faint.at;
      isGrowing = true;
    }
  }
  if (from !== null) end(from, loud.length);
  return spots;
}

export const partsOf = ({ tracks }: Pick<Tracks, 'tracks'>): PiecePart[] =>
  tracks.map(({ file, name, loud }) => {
    const levels = readLoud(loud);
    return {
      id: file,
      name,
      ...roleOf(name),
      spots: soundsIn(levels, STEP),
      shape: { every: STEP, loud: levels },
    };
  });

// ---- their bars ----------------------------------------------------------------------------

/** Where nobody knows the bars there is a line every so many seconds, and a fainter one at each. */
export const RULED = 2;

/** Bars at some moments, and what comes before the first of them: that is no bar, and is seen all the same. */
function withOpening(bars: readonly ClickedBar[]): PieceBar[] {
  const counted = bars.map(([at, beats], i) => ({ at, beats, number: i + 1 }));
  const first = counted[0];
  // (What is shorter than a moment is not worth a line of its own.)
  if (!first || first.at < 0.1) return counted.map((bar, i) => (i === 0 ? { ...bar, at: 0 } : bar));
  const beat = ((counted[1]?.at ?? first.at * 2) - first.at) / first.beats;
  return [{ at: 0, beats: Math.max(1, Math.round(first.at / beat)), number: 0 }, ...counted];
}

/** The bars of a song in separate files, or, where they are not known, a line every two seconds. */
export function barsOf({
  bars,
  heard,
  seconds,
}: Pick<Tracks, 'bars' | 'heard' | 'seconds'>): PieceBar[] {
  if (bars?.length) return withOpening(bars);
  if (heard) {
    const bar = (IN_A_BAR * 60) / heard.bpm;
    const count = Math.max(1, Math.ceil((seconds - heard.first) / bar));
    return withOpening(
      Array.from({ length: count }, (_, b): ClickedBar => [heard.first + b * bar, IN_A_BAR]),
    );
  }
  return Array.from({ length: Math.ceil(seconds / RULED) }, (_, i) => ({
    at: i * RULED,
    beats: RULED,
    number: i + 1,
  }));
}
