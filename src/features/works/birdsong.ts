// The birdsong of Vivaldi's "Spring", fetched from the free pieces that come
// with the app and cut out of its first movement: what plays, what is drawn,
// and what can be said of it by counting its notes.

import type { Piece } from '../../engine/player/piece';
import type { Sheet } from '../../engine/score/sheet';
import { playersOfSheet } from '../../engine/score/who';
import type { Instrument } from '../../engine/score/players';
import type { SongTerms } from '../../engine/songs/library';
import type { Span } from '../../engine/works/excerpt';
import {
  beginning,
  linesIn,
  meeting,
  reachIn,
  secondOf,
  type Line,
} from '../../engine/works/lines';
import { quartersTo, writtenOf } from '../../engine/works/written';
import { prefs } from '../../app/state';
import { AFTER_THE_BIRDS, BIRDS, type Stretch } from '../../content/works';
import { fetchPiece, piecesOfMutopia } from '../songs/libraries';
import { pieceOfSheet } from '../songs/player';

/** What the notes of a line say of it in a stretch, counted as they are written. */
export interface Counted extends Line {
  /** The lowest and the highest key it touches. */
  low: number;
  high: number;
  /** At how many of the moments at which it begins a note the line that came in first begins one too. */
  withFirst: number;
  moments: number;
}

export interface Birdsong {
  title: string;
  by: string;
  terms: SongTerms;
  /** The whole movement as it is played. */
  piece: Piece;
  /** The birdsong, in seconds of that piece, and its lines in the order in which they come in. */
  span: Span;
  lines: readonly Counted[];
  /** How many parts of the movement have no note in it, and what they are called. */
  resting: readonly string[];
  /** The bars right after it, and the same lines there, in the same order. */
  after: Span;
  linesAfter: readonly Counted[];
  /** Whether the first and the last of them play the very same notes there. */
  isOneAfter: boolean;
  /** The instruments whose recordings the lines need. Empty where the piano plays every part. */
  players: readonly Instrument[];
}

/** Notes that are written at the same moment are so close, in quarter notes: the shortest note of any page is much longer. */
const SAME_MOMENT = 0.01;

function spanOf(piece: Piece, { from, to }: Stretch): Span {
  return { from: secondOf(piece, from), to: secondOf(piece, to) };
}

/** A part of a piece plays a voice of its page: it is kept under that voice's number. */
const voiceOf = (id: string): number => (/^\d+$/.test(id) ? Number(id) : -1);

function counted(sheet: Sheet, lines: readonly Line[], stretch: Stretch): Counted[] {
  const written = writtenOf(sheet);
  const span = { from: quartersTo(sheet, stretch.from), to: quartersTo(sheet, stretch.to) };
  const first = written[voiceOf(lines[0]?.id ?? '')] ?? [];
  return lines.map((line) => {
    const notes = written[voiceOf(line.id)] ?? [];
    const reach = reachIn(notes, span) ?? { low: 0, high: 0 };
    const met = meeting(notes, first, span, SAME_MOMENT);
    return {
      ...line,
      notes: beginning(notes, span).length,
      low: reach.low,
      high: reach.high,
      withFirst: met.together,
      moments: met.of,
    };
  });
}

/** Whether two lines are written note for note alike in a stretch. */
function isSame(sheet: Sheet, one: string, other: string, stretch: Stretch): boolean {
  const written = writtenOf(sheet);
  const span = { from: quartersTo(sheet, stretch.from), to: quartersTo(sheet, stretch.to) };
  const [a, b] = [one, other].map((id) => beginning(written[voiceOf(id)] ?? [], span));
  return (
    a!.length > 0 &&
    a!.length === b!.length &&
    a!.every(({ at, dur, high }, i) => {
      const its = b![i]!;
      return (
        Math.abs(its.at - at) < SAME_MOMENT &&
        Math.abs(its.dur - dur) < SAME_MOMENT &&
        its.high === high
      );
    })
  );
}

/** Everything about the birdsong that follows from the page of the movement. */
export function birdsongOf(
  sheet: Sheet,
  about: Pick<Birdsong, 'title' | 'by' | 'terms'>,
  whole: Piece = pieceOfSheet(sheet, { name: 'works spring', title: about.title }),
): Birdsong {
  const span = spanOf(whole, BIRDS);
  const lines = linesIn(whole.parts, span);
  const ids = lines.map(({ id }) => id);
  const after = spanOf(whole, AFTER_THE_BIRDS);
  const those = linesIn(whole.parts, after).filter(({ id }) => ids.includes(id));
  const inOrder = ids.flatMap((id) => those.find((one) => one.id === id) ?? []);
  // (Where the learner has asked for the piano throughout, no recordings are needed.)
  const players = prefs.value.ownSounds ? playersOfSheet(sheet) : [];
  return {
    ...about,
    piece: whole,
    span,
    lines: counted(sheet, lines, BIRDS),
    resting: whole.parts
      .filter(({ id, isUnheard }) => !isUnheard && !ids.includes(id))
      .map(({ name }) => name),
    after,
    linesAfter: counted(sheet, inOrder, AFTER_THE_BIRDS),
    isOneAfter: ids.length > 1 && isSame(sheet, ids[0]!, ids.at(-1)!, AFTER_THE_BIRDS),
    players: [...new Set(ids.flatMap((id) => players[voiceOf(id)] ?? []))],
  };
}

/** The page of the movement, and what the list of free pieces says of it. */
export interface Fetched {
  sheet: Sheet;
  about: Pick<Birdsong, 'title' | 'by' | 'terms'>;
}

const fetched = new Map<string, Promise<Fetched>>();

/** Fetches a movement of a piece from the free list. What did not work is tried again the next time. */
export function fetchPage(piece: string, page: number): Promise<Fetched> {
  const key = `${piece}/${page}`;
  const before = fetched.get(key);
  if (before) return before;
  const mine = (async () => {
    const listed = (await piecesOfMutopia([piece])).get(piece);
    if (!listed) throw new Error('The list of free pieces does not have this one.');
    const songs = await fetchPiece(listed);
    const song = songs[page];
    if (!song) throw new Error('Its file has no such movement.');
    return {
      sheet: song.sheet,
      about: { title: listed.title, by: listed.by, terms: listed.terms },
    };
  })();
  fetched.set(key, mine);
  mine.catch(() => {
    if (fetched.get(key) === mine) fetched.delete(key);
  });
  return mine;
}

/** Fetches the first movement of "Spring". */
export const fetchSpring = (): Promise<Fetched> => fetchPage(BIRDS.piece, BIRDS.page);
