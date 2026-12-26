// The list of free pieces as this device has it: the one the app was built
// with, or a newer one that it has fetched from where its code is kept
// (src/engine/songs/looking.ts says how, .github/workflows/list.yml says how
// it gets there).
//
// A fetched list is kept in a store of the app's own. It is no part of the
// practice record: where it is lost, the list the app was built with serves,
// and the next look fetches the newer one again.

import { signal } from '@preact/signals';
import Dexie, { type Table } from 'dexie';
import { SOURCE_URL } from '../../app/brand';
import { askFor, NoAnswer } from '../../app/host';
import { inflate } from '../../engine/files/zip';
import {
  listNow,
  lookForNewer,
  type Came,
  type KeptList,
  type ListNow,
  type ListPlace,
  type Looked,
} from '../../engine/songs/looking';

/**
 * Storage belongs to the place a page comes from, and inside Obsidian every
 * vault and every plugin share one. So the store carries the app's name.
 */
export const LISTS_STORE = 'reprise-lists-v1';

interface Row {
  name: string;
  value: unknown;
}

class Lists extends Dexie {
  rows!: Table<Row, string>;

  constructor() {
    super(LISTS_STORE);
    this.version(1).stores({ rows: 'name' });
  }
}

let store: Lists | null = null;
/** What the app has fetched and can fetch again: no part of the practice record. */
export const rows = () => (store ??= new Lists()).rows;

const isKept = (value: unknown): value is KeptList =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as KeptList).text === 'string' &&
  typeof (value as KeptList).keptAt === 'number';

/** What was read from the store, or kept in this sitting. Not yet looked at: undefined. */
let inHand: KeptList | null | undefined;
/** When the app last looked, as this sitting knows it. Before its first look: null. */
let lookedInHand: number | null = null;

let ownText: Promise<string> | null = null;
/** The list the app was built with. It is unpacked when it is first wanted. */
function own(): Promise<string> {
  ownText ??= import('../../content/catalogue.txt?packed').then(async ({ default: packed }) => {
    const bytes = Uint8Array.from(atob(packed), (letter) => letter.charCodeAt(0));
    return new TextDecoder().decode(await inflate(bytes, 'deflate-raw', 'catalogue'));
  });
  // (A web page fetches it from its own site, which can fail. Then the next call tries again.)
  ownText.catch(() => (ownText = null));
  return ownText;
}

const KEPT_AT = SOURCE_URL.replace(
  /^https:\/\/github\.com\//,
  'https://raw.githubusercontent.com/',
);
/** How long the line that names the list, and the list, may take to come, in ms. */
const PATIENCE = 20_000;

const place: ListPlace = {
  own,
  shelf: {
    async kept() {
      if (inHand === undefined) {
        const row = await rows().get('catalogue');
        inHand = isKept(row?.value) ? row.value : null;
      }
      return inHand;
    },
    async keep(list) {
      inHand = list;
      // Where the store does not take it, it serves for this sitting.
      try {
        if (list) await rows().put({ name: 'catalogue', value: list });
        else await rows().delete('catalogue');
      } catch {
        // (Nothing to do: it is in hand.)
      }
    },
    async looked() {
      // (A store that takes nothing must not make the app ask on every opening of the page.)
      if (lookedInHand !== null) return lookedInHand;
      const row = await rows().get('looked');
      return typeof row?.value === 'number' ? row.value : null;
    },
    async setLooked(at) {
      lookedInHand = at;
      await rows().put({ name: 'looked', value: at });
    },
  },
  async ask(url): Promise<Came> {
    // A copy of the app whose code is kept somewhere that hands out no single files has no such list.
    if (KEPT_AT === SOURCE_URL) return 'missing';
    try {
      return await askFor(url, PATIENCE);
    } catch (error) {
      return error instanceof NoAnswer ? error.why : 'refused';
    }
  },
  async fingerprint(bytes) {
    const print = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.slice().buffer));
    return Array.from(print, (byte) => byte.toString(16).padStart(2, '0')).join('');
  },
  now: () => Date.now(),
  home: `${KEPT_AT}/lists`,
};

/** Counts up when another list is in use, so that whoever has read the old one reads again. */
export const listChanged = signal(0);

/** The list in use. */
export const freeList = (): Promise<ListNow> => listNow(place);

let looking: { found: Promise<Looked | null>; isAsked: boolean } | null = null;

const told = new WeakSet<Looked>();
/** Says once that another list is in use, however many wait for the same look. */
function tell(looked: Looked | null): Looked | null {
  if (looked?.found === 'newer' && !told.has(looked)) {
    told.add(looked);
    listChanged.value += 1;
  }
  return looked;
}

function begun(found: Promise<Looked | null>, isAsked: boolean): Promise<Looked | null> {
  const look = { found: found.then(tell), isAsked };
  looking = look;
  const over = () => {
    if (looking === look) looking = null;
  };
  look.found.then(over, over);
  return look.found;
}

/**
 * Looks for a newer list than the one in use. Unasked, at most once a day:
 * then null says that nobody was asked. Two looks at once are one.
 */
export function lookForNewList(isAsked: boolean): Promise<Looked | null> {
  if (!looking) return begun(lookForNewer(place, isAsked), isAsked);
  if (isAsked && !looking.isAsked) {
    // What is on its way may have decided not to ask anybody. Somebody who asks gets an answer.
    return begun(
      looking.found.then((looked) => looked ?? lookForNewer(place, true)),
      true,
    );
  }
  return looking.found;
}
