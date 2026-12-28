// Where music is looked for: in the list of free pieces that travels with the
// app, and at two sites that are asked while the learner waits. What a piece
// needs to be added is fetched from its library when it is wanted.

import { askFor, HOST, NoAnswer } from '../../app/host';
import { waysByHand } from '../../content/ways';
import { FileTrouble, type FileSong } from '../../engine/files/filesong';
import type { MidiHints } from '../../engine/files/midi';
import { readSongFile } from '../../engine/files/read';
import { decodeText } from '../../engine/files/xml';

import {
  called,
  find,
  isOffered,
  readCatalogue,
  searchedPiece,
  type Found,
  type Piece,
  type Searched,
} from '../../engine/songs/pieces';

import { freeList, listChanged } from './fresh';
import { fetchPacked, isPacked } from './pack';

/**
 * Mutopia gives its files to a browser and to the plugin, but not to another web page. So there
 * a piece that comes with the app stands before one that fits as well and could not be heard.
 */
export const isSilent = (piece: Piece) => HOST === 'web' && !!piece.id && !isPacked(piece.id);

let catalogue: Promise<Searched<Piece>[]> | null = null;
/** Which list the pieces were read from: fresh.ts counts them. */
let readFrom = -1;

/**
 * The free pieces the app knows by heart. Their list is read when the first
 * search is made, and read anew after a newer list has come.
 */
function known(): Promise<Searched<Piece>[]> {
  if (readFrom !== listChanged.peek()) catalogue = null;
  readFrom = listChanged.peek();
  if (catalogue) return catalogue;
  const reading = freeList().then(({ text }) =>
    readCatalogue(text)
      .filter(isOffered)
      .map((piece) =>
        searchedPiece(isSilent(piece) ? { ...piece, worth: piece.worth - 1 } : piece),
      ),
  );
  catalogue = reading;
  // (A web page fetches the list from its own site, which can fail. Then the next search tries again.)
  reading.catch(() => {
    if (catalogue === reading) catalogue = null;
  });
  return reading;
}

export const findPieces = async (words: string): Promise<Found<Piece>> =>
  find(await known(), words);

/** The pieces that Mutopia has under these numbers. */
export async function piecesOfMutopia(ids: readonly string[]): Promise<Map<string, Piece>> {
  const wanted = new Set(ids);
  const all = await known();
  return new Map(
    all.flatMap(({ item }) => (item.id && wanted.has(item.id) ? [[item.id, item] as const] : [])),
  );
}

/** The piece that has this page in its library. */
export const pieceAt = async (url: string): Promise<Piece | undefined> =>
  (await known()).find(({ item }) => item.terms.url === url)?.item;

/** The free pieces that are called like a recording. */
export const piecesCalled = async (name: string): Promise<Piece[]> => called(await known(), name);

/** Those of which the list also tells the chords. */
export const piecesWithChords = async () =>
  (await known())
    .map(({ item }) => item)
    .filter((piece): piece is Piece & Required<Pick<Piece, 'walk'>> => piece.walk !== undefined);

const taken = new Map<string, Promise<FileSong[]>>();

/** The notes of a piece, from its library. Kept for as long as the app is open: looking and adding are two steps. */
export function fetchPiece(piece: Piece): Promise<FileSong[]> {
  const name = piece.sites[0]![0]!;
  let got = taken.get(name);
  if (!got) {
    got = take(piece);
    taken.set(name, got);
    // What did not work is tried again the next time.
    got.catch(() => taken.delete(name));
  }
  return got;
}

/** What was never typed, by the number of the piece in its library. */
const LACKING: Readonly<Record<string, string>> = {
  1635: 'Whoever typed this concerto left out the clarinet that plays the solo. This is the orchestra without it.',
};

/** What is known of a piece and its file does not say. */
export const hintsOf = ({ id, terms, pickup, forWhat }: Piece): MidiHints => {
  const ways = waysByHand(terms.url ?? '');
  const lacks = LACKING[id ?? ''];
  return {
    ...(pickup === undefined ? {} : { pickup }),
    ...(forWhat ? { forWhat } : {}),
    ...(ways ? { ways } : {}),
    ...(lacks ? { lacks } : {}),
  };
};

async function take(piece: Piece): Promise<FileSong[]> {
  const own = isPacked(piece.id) ? await fetchPacked(piece.id) : null;
  const data = own ?? (await fetchFrom(piece.sites));
  const contents = await readSongFile(data, '', hintsOf(piece));
  if (contents.kind !== 'songs') throw new FileTrouble('This library sent something else.');
  const { songs } = contents;
  const names = namesOfParts(songs.map(({ sheet }) => sheet.title));
  const titleOf = (i: number): string => {
    if (songs.length === 1) return piece.title;
    return names ? `${piece.title}: ${names[i]}` : `${piece.title} (${i + 1} of ${songs.length})`;
  };
  // What a piece is called and who wrote it is told by the list. Its files say less, or nothing.
  return songs.map((song, i) => ({
    ...song,
    sheet: {
      ...song.sheet,
      title: titleOf(i),
      composer: song.sheet.composer || piece.by,
      ...(piece.tempo ? { tempo: piece.tempo } : {}),
    },
  }));
}

/**
 * What the parts of a piece are called, "Gnomus" or "French Suite V: Allemande", as far as each of
 * its files says something of its own. (One that says nothing goes by its number: "02".)
 */
export function namesOfParts(titles: readonly string[]): string[] | null {
  const own = titles.map((title) => title.replace(/^.*: +/, ''));
  const isNamed = own.every((one) => /\p{L}{3}/u.test(one)) && new Set(own).size === own.length;
  return isNamed && own.length > 1 ? own : null;
}

/**
 * The first file that is there. The sites after the first keep copies of what it has, so they are
 * only asked when it does not answer, and what is told in the end is what the first one said.
 */
async function fetchFrom(sites: readonly (readonly string[])[]): Promise<Uint8Array> {
  let first: NoAnswer | undefined;
  for (const addresses of sites) {
    // Nobody has to wait long for a site when there is another one to ask.
    const patience = addresses === sites.at(-1) ? undefined : 8000;
    let trouble = new NoAnswer('missing');
    for (const url of addresses)
      try {
        return await askFor(url, patience);
      } catch (error) {
        if (!(error instanceof NoAnswer)) throw error;
        trouble = error;
        if (error.why !== 'missing') break;
      }
    first ??= trouble;
    if (trouble.why === 'offline' || first.why === 'missing') break;
  }
  throw first ?? new NoAnswer('missing');
}

// ---- tunes from The Session ------------------------------------------------------------

/** A tune at The Session, before its notes have been fetched. */
export interface FolkTune {
  id: string;
  name: string;
  /** "reel", "jig". */
  type: string;
  url: string;
}

const SESSION = 'https://thesession.org/tunes';

/** An answer that is said to be JSON. What is not there stays undefined: the site may change. */
async function askForJson(url: string): Promise<Record<string, unknown>> {
  const text = decodeText(await askFor(url));
  try {
    const json: unknown = JSON.parse(text);
    if (json && typeof json === 'object') return json as Record<string, unknown>;
  } catch {
    // Something else than what was asked for: as good as no answer.
  }
  throw new NoAnswer('refused');
}

const asList = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter((one) => one && typeof one === 'object') : [];
const asText = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number' ? `${value}` : '';

export async function findFolkTunes(words: string): Promise<FolkTune[]> {
  const url = `${SESSION}/search?q=${encodeURIComponent(words)}&format=json&perpage=12`;
  return asList((await askForJson(url)).tunes)
    .map((tune) => ({ id: asText(tune.id), name: asText(tune.name), type: asText(tune.type) }))
    .filter((tune) => /^\d+$/.test(tune.id) && tune.name)
    .map((tune) => ({ ...tune, url: `${SESSION}/${tune.id}` }));
}

/** The time that each kind of dance is in. The site names the dance and not the time. */
const DANCES: Readonly<Record<string, string>> = {
  reel: '4/4',
  hornpipe: '4/4',
  strathspey: '4/4',
  barndance: '4/4',
  march: '4/4',
  jig: '6/8',
  'slip jig': '9/8',
  slide: '12/8',
  polka: '2/4',
  waltz: '3/4',
  mazurka: '3/4',
  'three-two': '3/2',
};
/** Beats a minute for the dances that go in threes: at the usual speed of other such pages they would drag. */
const JIGS = 96;

/** One way of playing a tune, as the site has it, written out as a whole tune of ABC. */
export function abcOfSetting(name: string, type: string, key: string, abc: string): string {
  const body = abc
    .replace(/\r/g, '')
    // A stroke by itself ends a line there. One on each side of a word is a sign, such as !trill!.
    .replace(/!([a-z0-9.()<>+~-]+)!|!/gi, (all, sign) => (sign ? all : '\n'))
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
  // "Eminor", "Adorian": a note, and the name of a scale.
  const [, note = 'C', scale = ''] = /^([A-G][b#]?)\s*([a-z]*)/i.exec(key.trim()) ?? [];
  const meter = DANCES[type.toLowerCase()] ?? '4/4';
  const head = [
    'X:1',
    `T:${name.replace(/\s+/g, ' ').trim()}`,
    `M:${meter}`,
    'L:1/8',
    ...(meter.endsWith('/8') ? [`Q:3/8=${JIGS}`] : []),
    `K:${note}${scale.slice(0, 3).toLowerCase()}`,
  ];
  return `${head.join('\n')}\n${body}\n`;
}

/** The ways of playing a tune that people have put down there, the first one first. */
export async function fetchFolkTune(tune: FolkTune): Promise<FileSong[]> {
  const answer = await askForJson(`${tune.url}?format=json`);
  const songs: FileSong[] = [];
  let trouble: unknown = new FileTrouble('Nobody has put down the notes of this tune yet.');
  for (const setting of asList(answer.settings).slice(0, 12)) {
    const abc = abcOfSetting(tune.name, tune.type, asText(setting.key), asText(setting.abc));
    try {
      const contents = await readSongFile(new TextEncoder().encode(abc));
      if (contents.kind === 'songs') songs.push(...contents.songs);
    } catch (error) {
      trouble = error;
    }
  }
  if (songs.length === 0) throw trouble;
  return songs;
}

export const SESSION_TERMS = {
  library: 'The Session',
  licence: 'typed in by its members and shared under the Open Database Licence',
};

// ---- pages to read from ---------------------------------------------------------------

export interface PrintedPage {
  title: string;
  url: string;
}

const IMSLP = 'https://imslp.org';

/** Works that IMSLP has as printed pages. They are pictures: they are read, and the notes put in by hand. */
export async function findPrinted(words: string): Promise<PrintedPage[]> {
  const url = `${IMSLP}/api.php?action=query&list=search&srsearch=${encodeURIComponent(words)}&srlimit=8&format=json&origin=*`;
  const { query } = await askForJson(url);
  return asList((query as Record<string, unknown> | undefined)?.search)
    .map((page) => asText(page.title))
    .filter((title) => title && !/^(Category|User|File|Talk):/.test(title))
    .map((title) => ({
      title,
      url: `${IMSLP}/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
    }));
}

/**
 * A name as a button can carry it: whole, or its beginning up to the end of a word. (What is
 * looked for stays the whole of it.)
 */
export function onAButton(name: string, room = 40): string {
  const letters = Array.from(name.trim());
  if (letters.length <= room) return letters.join('');
  const kept = letters.slice(0, room);
  // Not in the middle of a word, where one ends not too far back.
  const space = kept.lastIndexOf(' ');
  return `${kept
    .slice(0, space > room / 2 ? space : room)
    .join('')
    .trimEnd()}…`;
}

/**
 * The search of a site where people share what they have typed in, songs in copyright too: for a
 * song, or its front door where no song is named yet.
 */
export const museScoreSearch = (words: string) =>
  words.trim()
    ? `https://musescore.com/sheetmusic?text=${encodeURIComponent(words.trim())}`
    : 'https://musescore.com/sheetmusic';

/** Where people write down the chords of nearly every song. Both sites are only linked to. */
export const chordSites = (words: string): { site: string; url: string }[] => [
  {
    site: 'Ultimate Guitar',
    url: `https://www.ultimate-guitar.com/search.php?search_type=title&value=${encodeURIComponent(words)}`,
  },
  { site: 'Chordify', url: `https://chordify.net/search/${encodeURIComponent(words)}` },
];

/** Why a piece could not be had, for the learner. */
export function whyNoPiece(error: unknown, library: string): string {
  if (error instanceof NoAnswer) {
    if (error.why === 'offline') return 'There is no connection to the internet at the moment.';
    if (error.why === 'missing') return `${library} says that this file is not there any more.`;
    return `${library} did not give the file to the app.`;
  }
  if (error instanceof FileTrouble) return error.message;
  return `Something went wrong in Reprise. (${String(error)})`;
}
