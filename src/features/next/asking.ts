// Asks Wikidata who wrote the songs somebody has judged, and what else these
// people wrote. Titles go out, and then the numbers by which Wikidata knows the
// writers: no verdict, and no name of whoever asks.
//
// The answers are kept beside the practice record and not in it: they can be
// asked for again.

import { signal } from '@preact/signals';
import { askFor, NoAnswer } from '../../app/host';
import { decodeText } from '../../engine/files/xml';
import {
  asked,
  numbersIn,
  originOf,
  SONGS_AT_ONCE,
  songsBy,
  songsCalled,
  songsIn,
  songsNumbered,
  WIKIDATA,
  WRITERS_AT_ONCE,
  type CatalogueSong,
  type Judged,
  type Origin,
} from '../../engine/next/catalogue';
import { LEAST_KNOWN } from '../../engine/next/choose';
import { rows } from '../songs/fresh';

/** All that Wikidata has said so far. */
export interface Said {
  /** What it knows of the judged songs, found or not. */
  origins: Origin[];
  /** Whose songs have been asked for. */
  writerIds: string[];
  songs: CatalogueSong[];
}

const ROW = 'wikidata';
const NOTHING: Said = { origins: [], writerIds: [], songs: [] };

/** Null until it has been read from its store. */
export const said = signal<Said | null>(null);

let isRead = false;
export async function readSaid(): Promise<void> {
  if (isRead) return;
  isRead = true;
  // (A store that cannot be read has nothing in it. What is asked then serves for this sitting.)
  const row = await rows()
    .get(ROW)
    .catch(() => undefined);
  const kept = row?.value as Partial<Said> | undefined;
  said.value = kept?.origins && kept.songs && kept.writerIds ? (kept as Said) : NOTHING;
}

async function keep(next: Said): Promise<void> {
  said.value = next;
  await rows()
    .put({ name: ROW, value: next })
    .catch(() => undefined);
}

/** Forgets which songs were not found, so that they are asked about once more. */
export const forgetLost = (): Promise<void> =>
  keep({ ...said.value!, origins: said.value!.origins.filter(({ isFound }) => isFound) });

export type Asking =
  | { kind: 'idle' }
  | { kind: 'running'; done: number; of: number }
  | { kind: 'stopped'; why: string };

/** How far it is. It goes on while another page is open. */
export const asking = signal<Asking>({ kind: 'idle' });

let isWanted = false;
export function stopAsking(): void {
  isWanted = false;
  asking.value = { kind: 'idle' };
}

/** At least so long from one question to the next, in ms, and the longest wait for an answer. */
const APART = 1000;
const PATIENCE = 45_000;
const later = (ms: number) => new Promise((done) => window.setTimeout(done, ms));

/** The address that answered last. */
let at = 0;

/** Puts one question. Where the first address gives no answer, the second is asked. */
async function ask<T>(question: string, read: (text: string) => T | null): Promise<T> {
  const { headers, form } = asked(question);
  let failed: unknown;
  for (const i of [at, 1 - at]) {
    const began = performance.now();
    try {
      const text = decodeText(await askFor(WIKIDATA[i]!, PATIENCE, { headers, form }));
      const answer = read(text);
      if (answer === null) throw new NoAnswer('refused');
      at = i;
      return answer;
    } catch (error) {
      if (!(error instanceof NoAnswer)) throw error;
      failed ??= error;
      // Told to wait, or without a connection, the other address is no help.
      if (error.status === 429 || error.why === 'offline') throw error;
    } finally {
      await later(Math.max(0, APART - (performance.now() - began)));
    }
  }
  throw failed;
}

const inParts = <T>(all: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(all.length / size) }, (_, i) =>
    all.slice(i * size, (i + 1) * size),
  );

const TROUBLE = {
  offline: 'There is no connection to the internet at the moment.',
  busy: 'Wikidata has more questions than it can answer just now. Try again in a few minutes: what has been found is kept.',
  none: 'Wikidata gives no answer at the moment. Try again later: what has been found is kept.',
};

/** What there is to ask about. */
export interface Subject {
  /** The songs whose writers are wanted. */
  songs: readonly Judged[];
  /** Whether other songs by the writers of one of them are wanted as well. */
  isLoved: (key: string) => boolean;
  /** Songs that came from Wikidata and are liked, by their numbers there. Their other writers are new people to ask about. */
  liked: readonly string[];
}

/** What is still to be asked. */
export const openQuestions = (
  { songs, isLoved, liked }: Subject,
  said: Said,
): { songs: Judged[]; writerIds: string[] } => {
  const known = new Set(said.origins.map(({ key }) => key));
  const had = new Set(said.writerIds);
  const loved = [
    ...said.origins.filter(({ key }) => isLoved(key)),
    ...said.songs.filter(({ id }) => liked.includes(id)),
  ];
  return {
    songs: songs.filter(({ key }) => !known.has(key)),
    writerIds: [...new Set(loved.flatMap((one) => one.writerIds))].filter((id) => !had.has(id)),
  };
};

/** Asks for all that is not known yet. */
export async function lookForSongs(subject: Subject): Promise<void> {
  if (asking.value.kind === 'running') return;
  isWanted = true;
  let done = 0;
  const open = () => openQuestions(subject, said.value ?? NOTHING);
  const steps = (left: ReturnType<typeof open>) =>
    2 * Math.ceil(left.songs.length / SONGS_AT_ONCE) +
    Math.ceil(left.writerIds.length / WRITERS_AT_ONCE);
  // (How many writers there will be is not known at first. A song has one or two of them.)
  let of =
    steps(open()) + Math.ceil(open().songs.filter(({ key }) => subject.isLoved(key)).length / 7);
  const step = () => {
    done += 1;
    of = Math.max(of, done + 1);
    if (isWanted) asking.value = { kind: 'running', done, of };
  };
  asking.value = { kind: 'running', done, of: Math.max(1, of) };
  try {
    for (const part of inParts(open().songs, SONGS_AT_ONCE)) {
      if (!isWanted) return;
      const ids = await ask(songsCalled(part.map(({ title }) => title)), numbersIn);
      step();
      const found = ids.length > 0 && isWanted ? await ask(songsNumbered(ids), songsIn) : [];
      if (!isWanted) return;
      step();
      const before = said.value ?? NOTHING;
      await keep({
        ...before,
        origins: [...before.origins, ...part.map((song) => originOf(song, found))],
      });
    }
    of = done + steps(open());
    for (const part of inParts(open().writerIds, WRITERS_AT_ONCE)) {
      if (!isWanted) return;
      const found = await ask(songsBy(part, LEAST_KNOWN), songsIn);
      step();
      const before = said.value ?? NOTHING;
      const known = new Set(before.songs.map(({ id }) => id));
      await keep({
        ...before,
        writerIds: [...before.writerIds, ...part],
        songs: [...before.songs, ...found.filter(({ id }) => !known.has(id))],
      });
    }
    if (isWanted) asking.value = { kind: 'idle' };
  } catch (error) {
    if (!(error instanceof NoAnswer)) {
      asking.value = { kind: 'stopped', why: TROUBLE.none };
      throw error;
    }
    const why =
      error.why === 'offline'
        ? TROUBLE.offline
        : error.status === 429
          ? TROUBLE.busy
          : TROUBLE.none;
    asking.value = { kind: 'stopped', why };
  }
}
