// The list of free pieces can be newer than the app. A job in the repository
// looks at the three libraries every day and publishes the list anew when one
// of them has changed (.github/workflows/list.yml, scripts/list.ts).
//
// What the app fetches from there is somebody else's text until it has been
// shown to be a list. It decides which addresses are asked for music, and
// what is said of a piece's terms. So nothing is taken that is not exactly of
// the shape that scripts/libraries.mjs writes, and the job publishes nothing
// that these same rules would refuse.

import { readCatalogue } from './pieces';

/** What a list says of itself. */
export interface ListFacts {
  /** When the libraries were looked at, as the list writes it: a day, or a day and a time of day. */
  made: string;
  /** The same as a number, so that two lists can be compared. */
  madeAt: number;
  /** How many pieces it has. */
  pieces: number;
}

/** The libraries in the order in which the list has them. */
export const SHELVES = ['leadsheets', 'lieder', 'mutopia'] as const;
export type Shelf = (typeof SHELVES)[number];

const WHEN = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2})Z)?$/;

/** A day, or a day and a time, as a number. Null for what is neither, and for a day that no month has. */
export function whenMade(made: string): number | null {
  const found = WHEN.exec(made);
  if (!found) return null;
  const [year, month, day, hour = 0, minute = 0, second = 0] = found
    .slice(1)
    .map((part) => (part === undefined ? undefined : Number(part))) as [
    number,
    number,
    number,
    number?,
    number?,
    number?,
  ];
  if (hour > 23 || minute > 59 || second > 59) return null;
  const at = Date.UTC(year, month - 1, day, hour, minute, second);
  const back = new Date(at);
  const isADay =
    back.getUTCFullYear() === year && back.getUTCMonth() === month - 1 && back.getUTCDate() === day;
  return isADay ? at : null;
}

/** More letters than this is no list of ours: today's has 436,000. */
export const MOST_LETTERS = 3_000_000;
const LONGEST_LINE = 1000;

// Signs that write nothing and can turn a line round or cut it in two, and the
// sign that a reader of text puts where it could not read. No name needs them.
export const UNSEEN =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069\ufeff\ufffd]/;

const STATE = /^[0-9a-f]{40}$/;
/** How many parts a line of each library has. The last ones may be missing where they are empty. */
const PARTS: Readonly<Record<Shelf, readonly [number, number]>> = {
  leadsheets: [3, 4],
  lieder: [4, 7],
  mutopia: [5, 9],
};
/** The signs for the terms of a piece that the app can put into words (pieces.ts). */
const TERMS = /^(0|free|(by|sa)\d\.\d)$/;
const PICKUP = /^(zip|\d{1,2}(\.\d{1,4})?)?$/;

/** A place in a library: folders divided by strokes, none of them a way out of where it stands. */
const isAPlace = (place: string) =>
  place !== '' &&
  !place.includes('\\') &&
  place.split('/').every((part) => part !== '' && part !== '.' && part !== '..');

function whyNotALine(shelf: Shelf, line: string): string | null {
  if (line.length > LONGEST_LINE) return 'a line is too long';
  const parts = line.split('\t');
  const [least, most] = PARTS[shelf];
  if (parts.length < least || parts.length > most) return 'a line has the wrong number of parts';
  const [title = '', , place = '', fourth = '', fifth = '', , , , ninth = ''] = parts;
  if (!title.trim()) return 'a piece has no name';
  if (!isAPlace(place)) return 'a piece is in no place';
  if (shelf === 'leadsheets' && !/^[A-Za-z]*$/.test(fourth))
    return 'chords are not written as chords';
  if (shelf === 'lieder' && (!isAPlace(fourth) || fourth.includes('/')))
    return 'a song has no file';
  if (shelf === 'mutopia') {
    if (!/^\d{0,6}$/.test(fourth)) return 'the number of a piece is not a number';
    if (!TERMS.test(fifth)) return 'the terms of a piece are not among the known ones';
    if (!PICKUP.test(ninth)) return 'the upbeat of a piece is not a length';
  }
  return null;
}

/**
 * Why a text is not a list of free pieces, or null when it is one. `least` is
 * how many pieces it must have: a list that has lost many is a broken one.
 */
export function whyNotAList(text: string, least = 1): string | null {
  if (text.length > MOST_LETTERS) return 'it is too long';
  if (UNSEEN.test(text)) return 'it has signs that no name needs';
  if (!text.endsWith('\n') || text.endsWith('\n\n')) return 'it does not end where a list ends';
  const lines = text.slice(0, -1).split('\n');

  const [first = '', ...rest] = lines;
  if (!first.startsWith('@made ') || whenMade(first.slice(6)) === null)
    return 'it does not say when it was made';
  const last = rest.pop() ?? '';
  if (!/^@end \d{1,7}$/.test(last)) return 'it does not say where it ends';

  let shelf = -1;
  let pieces = 0;
  let onThisShelf = 0;
  for (const line of rest) {
    if (line.startsWith('@')) {
      if (shelf >= 0 && onThisShelf === 0) return 'a library is empty';
      shelf += 1;
      onThisShelf = 0;
      const [name = '', state = '', ...more] = line.slice(1).split(' ');
      if (name !== SHELVES[shelf] || more.length > 0)
        return 'its libraries are not the three, in their order';
      if (!STATE.test(state)) return 'a library does not say what state it was in';
      continue;
    }
    if (shelf < 0) return 'a piece stands before any library';
    const why = whyNotALine(SHELVES[shelf]!, line);
    if (why) return why;
    pieces += 1;
    onThisShelf += 1;
  }
  if (shelf !== SHELVES.length - 1) return 'its libraries are not the three, in their order';
  if (onThisShelf === 0) return 'a library is empty';
  if (pieces !== Number(last.slice(5))) return 'it has another number of pieces than it says';
  if (pieces < least) return 'it has lost too many pieces';
  try {
    if (readCatalogue(text).length !== pieces) return 'not every line of it is a piece';
  } catch {
    return 'it cannot be read';
  }
  return null;
}

/** What a list says of itself. Only for a text that is a list. */
export function factsOf(text: string): ListFacts {
  const end = text.indexOf('\n');
  const made = text.slice(6, end);
  const last = text.lastIndexOf('\n', text.length - 2);
  return { made, madeAt: whenMade(made) ?? 0, pieces: Number(text.slice(last + 6, -1)) };
}

/** How many pieces each library has in a list. */
export function countsOf(text: string): Record<Shelf, number> {
  const counts: Record<Shelf, number> = { leadsheets: 0, lieder: 0, mutopia: 0 };
  let shelf: Shelf | null = null;
  for (const line of text.split('\n')) {
    if (line.startsWith('@')) {
      const name = line.slice(1).split(' ')[0] as Shelf;
      shelf = SHELVES.includes(name) ? name : null;
    } else if (line && shelf) counts[shelf] += 1;
  }
  return counts;
}

/** A piece as it is called: its name, and who wrote it where the list says so. */
export interface Named {
  title: string;
  by: string;
}

/** What tells a piece from every other in its library, whatever state the library is in. */
function placesOf(text: string): Map<string, Named> {
  const places = new Map<string, Named>();
  let shelf = '';
  for (const line of text.split('\n')) {
    if (line.startsWith('@')) shelf = line.slice(1).split(' ')[0]!;
    else if (line) {
      const [title = '', by = '', place = '', file = ''] = line.split('\t');
      places.set(`${shelf}\t${place}${shelf === 'lieder' ? `\t${file}` : ''}`, { title, by });
    }
  }
  return places;
}

/** The pieces that one list has and an older one has not. */
export function newIn(older: string, newer: string): Named[] {
  const before = placesOf(older);
  return [...placesOf(newer)].filter(([place]) => !before.has(place)).map(([, named]) => named);
}

// ---- the note beside a published list ----------------------------------------------
//
// A list is 440,000 letters, and most days it is the one of the day before.
// Beside it lies one line that says which list it is. The app fetches that
// line, and the list only when the line names another than the app has. The
// line also carries the list's fingerprint, so that a list that was cut short
// on its way, or an older one that a server still hands out, is not taken.

export interface Stamp {
  made: string;
  madeAt: number;
  pieces: number;
  /** How long the list is, in bytes, and its SHA-256 in sixteens. */
  bytes: number;
  sha256: string;
}

const STAMP = /^reprise-list 1 (\S{10,20}) (\d{1,7}) (\d{1,8}) ([0-9a-f]{64})\n$/;

export function writeStamp({ made, pieces, bytes, sha256 }: Omit<Stamp, 'madeAt'>): string {
  return `reprise-list 1 ${made} ${pieces} ${bytes} ${sha256}\n`;
}

/** Null for what is not such a line. */
export function readStamp(text: string): Stamp | null {
  const [, made = '', pieces, bytes, sha256 = ''] = STAMP.exec(text) ?? [];
  const madeAt = whenMade(made);
  if (madeAt === null) return null;
  return { made, madeAt, pieces: Number(pieces), bytes: Number(bytes), sha256 };
}

/** The state each library was in when a list was made. Only for a text that is a list. */
export function statesOf(text: string): Record<Shelf, string> {
  const states: Record<Shelf, string> = { leadsheets: '', lieder: '', mutopia: '' };
  for (const line of text.split('\n')) {
    if (!line.startsWith('@')) continue;
    const [name = '', state = ''] = line.slice(1).split(' ');
    if ((SHELVES as readonly string[]).includes(name)) states[name as Shelf] = state;
  }
  return states;
}
