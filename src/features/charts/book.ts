// The book of hits: unpacked when it is first opened, and looked through in
// slices, so that nothing on the page has to wait for all of it.

import { inflate } from '../../engine/files/zip';
import { asksOf, type Asks } from '../../engine/charts/able';
import { chartOf, readBook, type Entry } from '../../engine/charts/book';
import { barsOf, spansOf, type Chart } from '../../engine/charts/chart';
import { staysOf, walksOf, type KeyedWalk } from '../../engine/charts/journey';
import { called, find, searched, type Found, type Searched } from '../../engine/songs/pieces';

let book: Promise<Entry[]> | null = null;

export function theBook(): Promise<Entry[]> {
  book ??= import('../../../borrowed/billboard/charts.txt?packed').then(
    async ({ default: packed }) => {
      const bytes = Uint8Array.from(atob(packed), (letter) => letter.charCodeAt(0));
      return readBook(new TextDecoder().decode(await inflate(bytes, 'deflate-raw', 'charts')));
    },
  );
  // (A web page fetches it from its own site, which can fail. Then the next one who asks tries again.)
  book.catch(() => (book = null));
  return book;
}

export async function chartNamed(id: string): Promise<Chart | null> {
  const entry = (await theBook()).find((one) => one.id === id);
  return entry ? chartOf(entry) : null;
}

let listed: Promise<Searched<Entry>[]> | null = null;

function list(): Promise<Searched<Entry>[]> {
  listed ??= theBook().then((all) => all.map((entry) => searched(entry, String(entry.year), 0)));
  listed.catch(() => (listed = null));
  return listed;
}

/** The hits that some words fit, as the free pieces are found. */
export const findHits = async (words: string): Promise<Found<Entry>> => find(await list(), words);

/** The hits that are called like a recording. */
export const hitsCalled = async (name: string): Promise<Entry[]> => called(await list(), name);

/** What the whole book says, song by song. */
export interface LookedThrough {
  entry: Entry;
  asks: Asks;
  walks: KeyedWalk[];
}

let through: Promise<LookedThrough[]> | null = null;
/** So many songs are looked at before the page may do something else. */
const SLICE = 25;

export function lookedThrough(): Promise<LookedThrough[]> {
  through ??= (async () => {
    const all = await theBook();
    const out: LookedThrough[] = [];
    for (let from = 0; from < all.length; from += SLICE) {
      for (const entry of all.slice(from, from + SLICE)) {
        const chart = chartOf(entry);
        out.push({ entry, asks: asksOf(chart), walks: walksOf(staysOf(spansOf(barsOf(chart)))) });
      }
      await new Promise((resolve) => setTimeout(resolve));
    }
    return out;
  })();
  through.catch(() => (through = null));
  return through;
}
