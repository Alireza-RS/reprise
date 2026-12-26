// Which list of free pieces the app uses, and how it looks for a newer one.
//
// The app is built with a list. A newer one may lie where the app's code is
// kept (scripts/list.ts says what lies there): one line that names the list,
// and the list. The line is fetched first, and the list only when the line
// names a newer one than the app has. Whatever comes is taken only if it is
// the very list the line names, and a list from the first letter to the last
// (freshlist.ts).
//
// Everything this needs from the world is handed in, so that it can be tried
// without a network, a clock or a store.

import { factsOf, newIn, readStamp, whyNotAList, type ListFacts, type Named } from './freshlist';

/**
 * The names of the two files (scripts/list.ts writes them). The number is the
 * shape of the list: a list of another shape gets another name, and older
 * apps keep reading theirs.
 */
export const LIST_NAME = 'catalogue-1.txt';
export const STAMP_NAME = 'catalogue-1.stamp';

/** A list that was fetched, as it is kept on the device. */
export interface KeptList {
  text: string;
  keptAt: number;
}

/** Where the app keeps a fetched list, and when it last looked for one. */
export interface ListShelf {
  kept(): Promise<KeptList | null>;
  keep(list: KeptList | null): Promise<void>;
  looked(): Promise<number | null>;
  setLooked(at: number): Promise<void>;
}

/** What an address gave, or why it gave nothing: no connection, no such file there, or no answer that could be read. */
export type Came = Uint8Array | 'offline' | 'missing' | 'refused';

export interface ListPlace {
  /** The list the app was built with. */
  own: () => Promise<string>;
  shelf: ListShelf;
  ask: (url: string) => Promise<Came>;
  /** SHA-256, in sixteens. */
  fingerprint: (bytes: Uint8Array) => Promise<string>;
  now: () => number;
  /** The address of the folder in which the two files lie. */
  home: string;
}

export interface ListNow {
  text: string;
  facts: ListFacts;
  /** Whether it is a fetched one and not the one the app was built with. */
  isFetched: boolean;
}

export type Looked =
  /** A newer list came and is kept. `added` are the pieces it has that the one before had not. */
  | { found: 'newer'; list: ListFacts; added: Named[] }
  /** What the app has is the newest there is. */
  | { found: 'nothing'; list: ListFacts }
  | { found: 'no answer'; why: 'offline' | 'refused' }
  /** Something came, and it was not the list. */
  | { found: 'no list' };

const HOUR = 60 * 60 * 1000;
/** Without being asked, the app looks once in this time. */
export const LOOKS_EVERY = 24 * HOUR;
/** After something came that was not the list, it looks again after this time: a server may still hand out yesterday's. */
const LOOKS_AGAIN = HOUR;
/** A fetched list must have this share of the pieces the app was built with. One that has lost more is a broken one. */
const AT_LEAST = 0.9;

const leastOf = (own: ListFacts) => Math.ceil(own.pieces * AT_LEAST);

function textOf(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/**
 * The list to use. A kept one counts only while it is a list and newer than
 * the one the app was built with: after an update of the app the older of the
 * two is put away.
 */
export async function listNow({ own, shelf }: ListPlace): Promise<ListNow> {
  const built = await own();
  const facts = factsOf(built);
  const kept = await shelf.kept().catch(() => null);
  if (kept) {
    const isUsable =
      whyNotAList(kept.text, leastOf(facts)) === null && factsOf(kept.text).madeAt > facts.madeAt;
    if (isUsable) return { text: kept.text, facts: factsOf(kept.text), isFetched: true };
    await shelf.keep(null).catch(() => undefined);
  }
  return { text: built, facts, isFetched: false };
}

/**
 * Looks for a newer list. Unasked, only if the last look is a day ago: then
 * null says that nobody was asked.
 */
export async function lookForNewer(place: ListPlace, isAsked: boolean): Promise<Looked | null> {
  const { shelf, ask, now, home } = place;
  if (!isAsked) {
    const last = await shelf.looked().catch(() => null);
    // (A clock that was set back must not keep the app from ever looking again.)
    if (last !== null && now() >= last && now() - last < LOOKS_EVERY) return null;
  }
  const has = await listNow(place);
  const settled = async (at: number) => shelf.setLooked(at).catch(() => undefined);

  const line = await ask(`${home}/${STAMP_NAME}`);
  if (line === 'offline' || line === 'refused') return { found: 'no answer', why: line };
  if (line === 'missing') {
    // (A copy of the app whose job has never run has no such branch.)
    await settled(now());
    return { found: 'nothing', list: has.facts };
  }
  const stamp = readStamp(textOf(line) ?? '');
  if (!stamp) {
    await settled(now() - LOOKS_EVERY + LOOKS_AGAIN);
    return { found: 'no list' };
  }
  if (stamp.madeAt <= has.facts.madeAt) {
    await settled(now());
    return { found: 'nothing', list: has.facts };
  }

  const came = await ask(`${home}/${LIST_NAME}`);
  if (came === 'offline' || came === 'refused') return { found: 'no answer', why: came };
  const text = came === 'missing' ? null : textOf(came);
  const isTheOne =
    came !== 'missing' &&
    text !== null &&
    came.byteLength === stamp.bytes &&
    (await place.fingerprint(came)) === stamp.sha256 &&
    whyNotAList(text, leastOf(factsOf(await place.own()))) === null &&
    factsOf(text).made === stamp.made &&
    factsOf(text).pieces === stamp.pieces;
  if (!isTheOne) {
    await settled(now() - LOOKS_EVERY + LOOKS_AGAIN);
    return { found: 'no list' };
  }
  await shelf.keep({ text, keptAt: now() });
  await settled(now());
  return { found: 'newer', list: factsOf(text), added: newIn(has.text, text) };
}
