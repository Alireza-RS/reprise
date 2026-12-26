// How likely somebody is to like a song that they have not judged yet.
//
// All there is to go by, before the song is heard, is what ties it to songs
// with a verdict: somebody wrote both, somebody sings both, they are of one
// kind, they came out at about the same time. For each such tie the app counts
// how many of the tied songs are liked, and asks how far that lies above or
// below the usual share.
//
// Two songs by one writer, both liked, are no proof. So every count begins with
// a few songs that are liked as often as all the others (`HEAD_START`): the
// more real songs there are, the less these weigh.
//
// Nor does every tie say equally much. One person goes by the songwriter,
// another by the voice. How much each counts is learned from the person's own
// verdicts, a record hidden at a time, because the songs of one record were
// chosen together.

import { wordsOf } from '../songs/pieces';
import { handful } from '../taste/chance';
import { chanceOf } from '../taste/logistic';

/** What is known of a song without hearing it. */
export interface Known {
  title: string;
  writers: readonly string[];
  singers: readonly string[];
  /** Such as "bossa nova" or "hymn". */
  kinds: readonly string[];
  year: number | null;
}

/** A song with a verdict. */
export interface Told extends Known {
  key: string;
  isLiked: boolean;
  /** Songs with the same one were chosen together. A song that stands alone has one of its own. */
  record: string;
  /** No verdict, but a place among the songs that are played most. */
  isPlayed?: true;
}

export const TIES = ['writers', 'singers', 'kinds', 'time'] as const;
export type TieKind = (typeof TIES)[number];

/** Judged songs that something ties to the song in question. */
export interface Tie {
  kind: TieKind;
  /** Whom or what they have in common. Empty for the time. */
  by: string[];
  songs: Told[];
  /** How many of them are liked, and how many there are. Of songs that lie years apart only a part counts. */
  liked: number;
  of: number;
}

/** So many songs that are liked as often as all others stand at the beginning of each count. */
const HEAD_START = 2;
/** Songs that came out so many years apart count for a little more than a third of what songs of one year do. */
const YEARS_APART = 5;
/** How much a tie counts as long as no verdict has shown it. */
const AT_FIRST: Record<TieKind, number> = { writers: 0.8, singers: 0.8, kinds: 0.4, time: 0.4 };
/** How strongly the verdicts have to speak to move that. */
const HOLD = 3;

const folded = new Map<string, readonly string[]>();
const foldedName = (name: string): readonly string[] => {
  let words = folded.get(name);
  if (!words) {
    words = wordsOf(name).filter((word) => word !== 'the' && word !== 'and');
    folded.set(name, words);
  }
  return words;
};

/** "Ann Lamp Trio" is "Ann Lamp" with others. A name of one word stands for itself only. */
export function isSameName(a: string, b: string): boolean {
  const [one, two] = [foldedName(a), foldedName(b)];
  const [short, long] = one.length <= two.length ? [one, two] : [two, one];
  if (short.length === 0 || (short.length === 1 && long.length > 1)) return false;
  return short.every((word) => long.includes(word));
}

const logOdds = (share: number) => Math.log(share / (1 - share));

/** Everything that ties a song to songs with a verdict. */
export function tiesOf(song: Known, told: readonly Told[]): Tie[] {
  const out: Tie[] = [];
  for (const kind of TIES) {
    const tie: Tie = { kind, by: [], songs: [], liked: 0, of: 0 };
    for (const other of told) {
      let weight = 0;
      if (kind === 'time') {
        if (song.year !== null && other.year !== null) {
          const apart = Math.abs(song.year - other.year) / YEARS_APART;
          // (Songs three times as far apart have nothing to say about each other.)
          weight = apart < 3 ? Math.exp(-apart) : 0;
        }
      } else {
        const both = song[kind].filter((name) => other[kind].some((one) => isSameName(one, name)));
        for (const name of both) if (!tie.by.includes(name)) tie.by.push(name);
        weight = both.length > 0 ? 1 : 0;
      }
      if (weight === 0) continue;
      tie.songs.push(other);
      tie.of += weight;
      if (other.isLiked) tie.liked += weight;
    }
    if (tie.of > 0) out.push(tie);
  }
  return out;
}

/** A record with so many songs, none of them liked, was not for this listener as a whole. */
const WHOLE = 5;

/**
 * The verdicts that a guess is held against. Records of which nothing at all is
 * liked are left out. No song like theirs is ever put forward, and beside them
 * any guess would look good.
 */
export const withoutLostRecords = (told: readonly Told[]): Told[] => {
  const kept = [...new Set(told.map(({ record }) => record))].filter((record) => {
    const songs = told.filter((song) => song.record === record);
    return songs.length < WHOLE || songs.some(({ isLiked }) => isLiked);
  });
  return told.filter(({ record }) => kept.includes(record));
};

/** The usual share of liked songs. One of each verdict is added, so that it is never nothing or all. */
const usualShare = (told: readonly Told[]) =>
  (told.filter((song) => song.isLiked).length + 1) / (told.length + 2);

/** How far a tie moves the odds away from the usual ones. */
const leanOf = ({ liked, of }: Tie, usual: number) =>
  logOdds((HEAD_START * usual + liked) / (HEAD_START + of)) - logOdds(usual);

const leansOf = (song: Known, told: readonly Told[], usual: number): number[] => {
  const ties = new Map(tiesOf(song, told).map((tie) => [tie.kind, tie]));
  return TIES.map((kind) => (ties.has(kind) ? leanOf(ties.get(kind)!, usual) : 0));
};

export interface Model {
  told: readonly Told[];
  usual: number;
  /** How much each tie counts: nothing, as much as its count says (1), or more. */
  counts: Record<TieKind, number>;
}

/** Learns from the verdicts how much each tie counts. */
export function learn(told: readonly Told[]): Model {
  const usual = usualShare(told);
  // Each song is looked at with its own record hidden, as a new song would be.
  const rows = told.map((song) =>
    leansOf(
      song,
      told.filter((other) => other.record !== song.record),
      usual,
    ),
  );
  const start = TIES.map((kind) => AT_FIRST[kind]);
  const counts = [...start];
  // One at a time, each is moved to where it fits best while the others stand still.
  for (let round = 0; round < 60; round += 1) {
    let moved = 0;
    for (let i = 0; i < counts.length; i += 1) {
      let slope = -HOLD * (counts[i]! - start[i]!);
      let bend = HOLD;
      rows.forEach((row, n) => {
        if (row[i] === 0) return;
        const p = chanceOf(logOdds(usual) + row.reduce((sum, x, k) => sum + x * counts[k]!, 0));
        slope += ((told[n]!.isLiked ? 1 : 0) - p) * row[i]!;
        bend += p * (1 - p) * row[i]! ** 2;
      });
      // Songs by somebody whose songs are liked never speak against a song: below nothing it cannot go.
      const next = Math.max(0, counts[i]! + slope / bend);
      moved = Math.max(moved, Math.abs(next - counts[i]!));
      counts[i] = next;
    }
    if (moved < 1e-4) break;
  }
  return {
    told,
    usual,
    counts: Object.fromEntries(TIES.map((kind, i) => [kind, counts[i]!])) as Model['counts'],
  };
}

/**
 * The same model with songs that are played most beside the judged ones. They
 * tie as liked songs do. The usual share is not theirs to change: nobody plays
 * most what they do not like.
 */
export const withPlayed = (model: Model, played: readonly Told[]): Model => ({
  ...model,
  told: [...model.told, ...played],
});

export interface Guess {
  /** How likely the song is to be liked, from 0 to 1. */
  chance: number;
  /** How little is known: large where few verdicts speak for or against the song. */
  doubt: number;
  /** What ties it to judged songs, the tie that says most first. */
  ties: Tie[];
}

/** What a model expects of a song. */
export function guess({ told, usual, counts }: Model, song: Known): Guess {
  const said = tiesOf(song, told).map((tie) => ({
    tie,
    lean: counts[tie.kind] * leanOf(tie, usual),
  }));
  const chance = chanceOf(said.reduce((sum, { lean }) => sum + lean, logOdds(usual)));
  const heard = said.reduce((sum, { tie }) => sum + Math.min(1, counts[tie.kind]) * tie.of, 0);
  return {
    chance,
    doubt: Math.sqrt((chance * (1 - chance)) / (HEAD_START + 1 + heard)),
    ties: said.sort((a, b) => Math.abs(b.lean) - Math.abs(a.lean)).map(({ tie }) => tie),
  };
}

/** Better than the usual song by so much that it is worth putting forward. */
export const isPutForward = ({ usual }: Model, { chance }: Guess): boolean =>
  chance >= Math.min(0.9, usual + 0.05);

export interface Trial {
  /** How many songs with a verdict there are, and how many of them are liked. */
  all: { liked: number; of: number };
  /** The songs the app would have put forward without knowing their verdicts, and how many of them are liked. */
  put: { liked: number; of: number };
  /** How often so many songs, drawn blindly, hold at least as many liked ones. */
  luck: number;
}

/** So many verdicts of each sort, before a trial says anything. */
export const ENOUGH = 10;

/**
 * Hides one record after another, learns from the rest, and looks which of the
 * hidden songs the app would have put forward. Null while there is too little
 * to learn from.
 */
export function tryOut(told: readonly Told[]): Trial | null {
  const liked = told.filter((song) => song.isLiked).length;
  if (Math.min(liked, told.length - liked) < ENOUGH) return null;
  const put = { liked: 0, of: 0 };
  for (const record of new Set(told.map((song) => song.record))) {
    const model = learn(told.filter((song) => song.record !== record));
    for (const song of told.filter((one) => one.record === record)) {
      if (!isPutForward(model, guess(model, song))) continue;
      put.of += 1;
      if (song.isLiked) put.liked += 1;
    }
  }
  const luck = handful(put.of, liked, told.length)
    .slice(put.liked)
    .reduce((sum, p) => sum + p, 0);
  return { all: { liked, of: told.length }, put, luck };
}
