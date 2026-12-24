// What somebody's verdicts have in common, and how far a guess built on that
// can be trusted.
//
// Three questions, from the plainest to the boldest:
//
// 1. Do the likes go together by record, by singer or by songwriter?
// 2. Take one thing that can be measured, such as the tempo. Are liked songs
//    different in it from the others?
// 3. Take several such things together. Can they foretell a verdict?
//
// Every answer is held against chance, because a short list of songs is full
// of patterns that mean nothing. And a guess only counts on songs the model has
// not seen. Likes run along records, so a whole record is hidden at a time:
// otherwise the model would only have to recognise the record.

import { median } from '../listen/tempo';
import { dice, shuffled } from '../random';
import { asUnusual, coins, DEALS, gapBetween, handful, type Gap } from './chance';
import { chanceOf, fitTaste } from './logistic';
import { FEATURES, soundOf, type By, type Feature, type JudgedSong, type Part } from './songs';

const likedIn = (songs: readonly JudgedSong[]) => songs.filter((song) => song.isLiked).length;

// 1. Records, singers, songwriters

export type Kind = 'record' | 'artist' | 'writer';

export interface Group {
  name: string;
  songs: JudgedSong[];
  liked: number;
  /** How often a handful of so many songs, drawn blindly, is at least as lopsided. */
  chance: number;
  /** So many of all the groups would look at least as lopsided if the verdicts were dealt out at random. */
  byLuck: number;
}

export interface Grouping {
  groups: Group[];
  /** How often all groups together are at least as uneven when the verdicts are dealt out at random. */
  chance: number;
}

const NAMES: Record<Kind, (song: JudgedSong) => string[]> = {
  record: (song) => [song.recordTitle],
  artist: (song) => [song.artist],
  writer: (song) => song.writers,
};

/** Sorts the songs by record, singer or songwriter. One song alone is no group. Null when there is nothing to compare. */
export function groupsBy(songs: readonly JudgedSong[], kind: Kind): Grouping | null {
  const found = new Map<string, JudgedSong[]>();
  for (const song of songs)
    for (const name of new Set(NAMES[kind](song)))
      if (name) found.set(name, [...(found.get(name) ?? []), song]);
  const several = [...found].filter(([, members]) => members.length > 1);
  const [liked, all] = [likedIn(songs), songs.length];
  if (several.length < 2 || liked === 0 || liked === all) return null;

  const odds = several.map(([, members]) => handful(members.length, liked, all));
  const groups = several
    .map(([name, members], i): Group => {
      const got = likedIn(members);
      const chance = asUnusual(odds[i]!, got);
      const byLuck = odds.reduce(
        (sum, each) =>
          sum +
          each.reduce((s, p, k) => (asUnusual(each, k) <= chance * (1 + 1e-7) ? s + p : s), 0),
        0,
      );
      return { name, songs: members, liked: got, chance, byLuck };
    })
    .sort((a, b) => a.chance - b.chance || b.songs.length - a.songs.length);

  // All of them at once: how far each group lies from the common share, added up.
  const at = new Map(songs.map((song, i) => [song, i]));
  const sets = several.map(([, members]) => members.map((song) => at.get(song)!));
  const verdicts = songs.map((song) => (song.isLiked ? 1 : 0) as number);
  const uneven = () =>
    sets.reduce((sum, set) => {
      const got = set.reduce((n, i) => n + verdicts[i]!, 0);
      return sum + (got - (liked / all) * set.length) ** 2 / set.length;
    }, 0);
  const limit = uneven() - 1e-9;
  const roll = dice(1);
  let asUneven = 0;
  for (let deal = 0; deal < DEALS; deal += 1) {
    for (let i = all - 1; i > 0; i -= 1) {
      const j = Math.floor(roll() * (i + 1));
      [verdicts[i], verdicts[j]] = [verdicts[j]!, verdicts[i]!];
    }
    if (uneven() >= limit) asUneven += 1;
  }
  return { groups, chance: (asUneven + 1) / (DEALS + 1) };
}

// 2. One thing at a time

/** With fewer songs than this on either side nothing can be compared. */
export const FEWEST = 4;

export interface Mark {
  song: JudgedSong;
  value: number;
}

export interface Comparison {
  feature: Feature;
  liked: Mark[];
  not: Mark[];
  /** The middle value of each side, or for yes and no the share of yes. */
  middle: { liked: number; not: number };
  /** Take one liked song and one other: how often the liked one has more of it, and how often chance parts them as far. */
  gap: Gap;
  /** So many of all the things compared would show as wide a gap by luck. */
  byLuck: number;
}

/** Songs of one record are not separate witnesses, so they are handed over together. */
function gapOf(marks: readonly Mark[]): Gap | null {
  const records = new Map<string, { first: number[]; second: number[] }>();
  for (const { song, value } of marks) {
    const bunch = records.get(song.record) ?? { first: [], second: [] };
    bunch[song.isLiked ? 'first' : 'second'].push(value);
    records.set(song.record, bunch);
  }
  return gapBetween([...records.values()]);
}

/** Compares liked songs with the others in everything that is known of enough of them, the widest gap first. */
export function compareSongs(
  songs: readonly JudgedSong[],
  by: By | null,
  part: Part,
): Comparison[] {
  const out: Comparison[] = [];
  for (const feature of FEATURES) {
    const marks = songs.flatMap((song): Mark[] => {
      const value = feature.of(song, by && soundOf(song, by, part));
      return value === null ? [] : [{ song, value }];
    });
    const liked = marks.filter(({ song }) => song.isLiked);
    const not = marks.filter(({ song }) => !song.isLiked);
    if (liked.length < FEWEST || not.length < FEWEST) continue;
    const [a, b] = [liked, not].map((side) => side.map(({ value }) => value)) as [
      number[],
      number[],
    ];
    if (new Set([...a, ...b]).size < 2) continue;
    const shareOf = (side: number[]) => side.reduce((x, y) => x + y, 0) / side.length;
    const middleOf = feature.isYesNo ? shareOf : median;
    out.push({
      feature,
      liked,
      not,
      middle: { liked: middleOf(a), not: middleOf(b) },
      gap: gapOf(marks)!,
      byLuck: 0,
    });
  }
  for (const one of out) one.byLuck = one.gap.chance * out.length;
  return out.sort((x, y) => x.gap.chance - y.gap.chance);
}

// 3. All together: can a verdict be foretold?

/** A model has to have seen so many songs of each verdict before it is tried. */
export const ENOUGH = 10;
/** One thing measured for each handful of the rarer verdict. With more, a model learns the list by heart. */
const SONGS_A_FEATURE = 5;
/** What a model may use has to be known of so large a share of the songs. */
const MOSTLY = 2 / 3;
/** How strongly the weights are pulled towards zero. */
const RIDGE = 2;

/** What is known of a song, brought to one scale: how many usual distances it lies from the middle. */
interface Scale {
  middle: number[];
  spread: number[];
}

type Row = readonly (number | null)[];

function scaleOf(rows: readonly Row[], width: number): Scale {
  const scale: Scale = { middle: [], spread: [] };
  for (let i = 0; i < width; i += 1) {
    const known = rows.map((row) => row[i]!).filter((x) => x !== null);
    const mean = known.reduce((a, b) => a + b, 0) / Math.max(1, known.length);
    const off = known.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, known.length - 1);
    scale.middle.push(mean);
    scale.spread.push(Math.sqrt(off) || 1);
  }
  return scale;
}

/** What is not known of a song counts as neither high nor low. */
const scaled = (row: Row, { middle, spread }: Scale): number[] =>
  row.map((x, i) => (x === null ? 0 : (x - middle[i]!) / spread[i]!));

export interface Guess {
  song: JudgedSong;
  /** How likely the model took it to be that this one is liked, before it had seen the verdict. */
  chance: number;
  /** What its own numbers added to that, or took from it. */
  lean: number;
}

export interface Trial {
  /** What the model was allowed to know. */
  features: Feature[];
  /** How much each of them counts, and in which direction, learned from all songs. */
  weights: number[];
  guesses: Guess[];
  right: number;
  /** What the lazy guess, always the more common verdict, gets right. */
  lazy: number;
  /** Take one liked song and one other: how often the model leaned further towards the liked one. */
  order: Gap;
  /** Where the model and the lazy guess differ, so many times each was right. */
  against: { model: number; lazy: number; chance: number };
}

/** Songs that are hidden together: those of one record, or a fifth of all, dealt at random. */
export type Hiding = 'records' | 'fifths';

const FIFTHS = 5;

function hidingPlaces(songs: readonly JudgedSong[], hiding: Hiding): JudgedSong[][] {
  const together = new Map<string, JudgedSong[]>();
  const put = (id: string, song: JudgedSong) =>
    together.set(id, [...(together.get(id) ?? []), song]);
  // Dealt like cards, the liked ones first, so that each heap gets its share of both.
  const deal = (some: readonly JudgedSong[]) => {
    const order = shuffled(some.length, 1).map((i) => some[i]!);
    [...order.filter((s) => s.isLiked), ...order.filter((s) => !s.isLiked)].forEach((song, i) =>
      put(`heap ${i % FIFTHS}`, song),
    );
  };
  if (hiding === 'fifths') deal(songs);
  else {
    for (const song of songs) if (song.recordTitle) put(`record ${song.record}`, song);
    deal(songs.filter((song) => !song.recordTitle));
  }
  return [...together.values()];
}

/** The things a model may know, taken in their fixed order: choosing the most telling ones first would be peeking. */
function allowed(songs: readonly JudgedSong[], sound: (song: JudgedSong) => Row): number[] {
  const rarer = Math.min(likedIn(songs), songs.length - likedIn(songs));
  const rows = songs.map(sound);
  return FEATURES.map((_, i) => i)
    .filter((i) => {
      const known = rows.map((row) => row[i]!).filter((x) => x !== null);
      if (known.length < songs.length * MOSTLY) return false;
      if (!FEATURES[i]!.isYesNo) return new Set(known).size > 1;
      const having = known.filter((x) => x === 1).length;
      return having >= FEWEST && known.length - having >= FEWEST;
    })
    .slice(0, Math.floor(rarer / SONGS_A_FEATURE));
}

/**
 * Hides some songs, learns from the rest, guesses the hidden ones, and goes on
 * until every song has been hidden once. Null while there is too little to
 * learn from.
 */
export function tryModel(
  songs: readonly JudgedSong[],
  by: By,
  part: Part,
  hiding: Hiding,
): Trial | null {
  const heard = songs.filter((song) => soundOf(song, by, part) !== null);
  const liked = likedIn(heard);
  if (Math.min(liked, heard.length - liked) < ENOUGH) return null;
  const places = hidingPlaces(heard, hiding);
  if (places.length < 2) return null;
  const all = new Map(
    heard.map((song) => {
      const sound = soundOf(song, by, part);
      return [
        song,
        FEATURES.map((feature) => {
          const x = feature.of(song, sound);
          return x !== null && feature.isTimes ? Math.log2(x) : x;
        }),
      ];
    }),
  );
  const use = allowed(heard, (song) => all.get(song)!);
  if (use.length === 0) return null;
  const rowOf = (song: JudgedSong): Row => use.map((i) => all.get(song)![i]!);
  const learn = (from: readonly JudgedSong[]) => {
    const rows = from.map(rowOf);
    const scale = scaleOf(rows, use.length);
    const model = fitTaste(
      rows.map((row) => scaled(row, scale)),
      from.map((song) => song.isLiked),
      { ridge: RIDGE },
    );
    return { scale, model };
  };

  const guesses: Guess[] = [];
  for (const hidden of places) {
    const { scale, model } = learn(heard.filter((song) => !hidden.includes(song)));
    for (const song of hidden) {
      const lean = scaled(rowOf(song), scale).reduce((sum, x, i) => sum + x * model.weights[i]!, 0);
      guesses.push({ song, lean, chance: chanceOf(model.bias + lean) });
    }
  }
  const isUsuallyLiked = liked * 2 >= heard.length;
  const against = { model: 0, lazy: 0, chance: 1 };
  let right = 0;
  for (const { song, chance } of guesses) {
    const said = chance >= 0.5;
    if (said === song.isLiked) right += 1;
    if (said !== isUsuallyLiked) against[said === song.isLiked ? 'model' : 'lazy'] += 1;
  }
  against.chance = asUnusual(coins(against.model + against.lazy), against.model);
  return {
    features: use.map((i) => FEATURES[i]!),
    weights: learn(heard).model.weights,
    guesses,
    right,
    lazy: Math.max(liked, heard.length - liked),
    order: gapOf(guesses.map(({ song, lean }) => ({ song, value: lean })))!,
    against,
  };
}

/** What ears and sleeves say is the same for a song's beginning and for all of it, so it is left out where the two are compared. */
const soundOnly = (song: JudgedSong): JudgedSong => ({
  ...song,
  dagger: null,
  year: null,
  ear: { tempo: null, mode: null, instruments: [], voiceAtSeconds: null },
});

export interface Duel {
  opening: Trial;
  whole: Trial;
  /** On so many songs only the one or only the other was right, and how often two coins are as far apart. */
  onlyRight: { opening: number; whole: number; chance: number };
}

/** Do fifteen seconds say as much as the whole song? The same songs, the same model, once with each. */
export function openingAgainstWhole(songs: readonly JudgedSong[], by: By): Duel | null {
  const both = songs
    .filter((song) => soundOf(song, by, 'opening') && soundOf(song, by, 'whole'))
    .map(soundOnly);
  const opening = tryModel(both, by, 'opening', 'records');
  const whole = tryModel(both, by, 'whole', 'records');
  if (!opening || !whole) return null;
  const isRight = ({ chance, song }: Guess) => chance >= 0.5 === song.isLiked;
  const onlyRight = { opening: 0, whole: 0, chance: 1 };
  opening.guesses.forEach((guess, i) => {
    const [a, b] = [isRight(guess), isRight(whole.guesses[i]!)];
    if (a !== b) onlyRight[a ? 'opening' : 'whole'] += 1;
  });
  onlyRight.chance = asUnusual(coins(onlyRight.opening + onlyRight.whole), onlyRight.opening);
  return { opening, whole, onlyRight };
}
