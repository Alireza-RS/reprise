// Lists of the songs somebody plays most, and which of them have gone quiet.
//
// A streaming service can say what somebody played most: in a month, in a year,
// of all time. A song that stands high in an earlier list and in none of the
// latest ones is one that was loved and has slipped out of mind.
//
// Such a list comes in any shape: typed or pasted, one song a line; copied off
// a page, where the title, the singer and the length stand on lines of their
// own; or as a table from an export, with a column for each thing or a line for
// each time a song was played.

import { wordsOf } from '../songs/pieces';

export interface Table {
  columns: string[];
  rows: string[][];
}

/** Which column holds what. Minus one where none does. */
export interface Columns {
  title: number;
  artist: number;
  /** When it was played: then each line is one time. */
  at: number;
  /** How many times it was played. */
  times: number;
}

export interface PlayedSong {
  title: string;
  artist: string;
}

/** What a list covers: everything ever played, a year ("2026"), or a month ("2026-12"). */
export type Span = 'ever' | (string & {});

export interface PlayList {
  span: Span;
  /** The most played first. */
  songs: PlayedSong[];
  keptAt: number;
}

// ---- reading -----------------------------------------------------------------------

/** Splits a table's text at its commas, semicolons or tabs. What stands in quotes stays together. */
function cellsOf(text: string, mark: string): string[][] {
  const rows: string[][] = [];
  let [row, cell, isQuoted]: [string[], string, boolean] = [[], '', false];
  const endCell = () => {
    row.push(cell.trim());
    cell = '';
  };
  for (let i = 0; i < text.length; i += 1) {
    const letter = text[i]!;
    if (letter === '"' && isQuoted && text[i + 1] === '"') {
      cell += '"';
      i += 1;
    } else if (letter === '"' && (isQuoted || cell.trim() === '')) isQuoted = !isQuoted;
    else if (letter === mark && !isQuoted) endCell();
    else if (letter === '\n' && !isQuoted) {
      endCell();
      rows.push(row);
      row = [];
    } else cell += letter;
  }
  endCell();
  rows.push(row);
  return rows.filter((one) => one.some(Boolean));
}

const NAMED: Record<keyof Columns, RegExp> = {
  title: /^(.*[ _])?(track|song|title|name)([ _]?(name|title))?$/i,
  artist: /artist|singer|performer|band/i,
  at: /^(ts|at|date|time|when|end ?time|played.*|.*[ _](at|date|uts)|uts)$/i,
  times: /^(plays?|times|count|play ?count|scrobbles|streams)$/i,
};

/** Which column is which, going by their names. */
export function guessColumns({ columns, rows }: Table): Columns {
  const at = (kind: keyof Columns, not: readonly number[] = []) =>
    columns.findIndex((name, i) => !not.includes(i) && NAMED[kind].test(name.trim()));
  const artist = at('artist');
  const title = at('title', [artist]);
  if (artist >= 0 && title >= 0) return { title, artist, at: at('at'), times: at('times') };
  // Without names: singers come again, titles do not.
  const kinds = [0, 1].map((i) => new Set(rows.map((row) => row[i])).size);
  const isTurned = columns.length > 1 && kinds[0]! < kinds[1]!;
  return isTurned
    ? { title: 1, artist: 0, at: -1, times: -1 }
    : { title: 0, artist: columns.length > 1 ? 1 : -1, at: -1, times: -1 };
}

/** Everything that an entry of an export holds, on one level: `{artist: {name: 'A'}}` has "artist name". */
function flat(entry: unknown, before = ''): [string, string][] {
  if (entry === null || typeof entry !== 'object') return [[before, String(entry ?? '')]];
  if (Array.isArray(entry)) return entry.length > 0 ? flat(entry[0], before) : [];
  return Object.entries(entry).flatMap(([name, value]) =>
    flat(value, [before, name.replace(/^#text$/, '')].filter(Boolean).join(' ')),
  );
}

/** The longest list of entries anywhere in an export. */
function entriesIn(data: unknown, deep = 0): unknown[] {
  if (Array.isArray(data)) return data.filter((one) => one !== null && typeof one === 'object');
  if (data === null || typeof data !== 'object' || deep > 4) return [];
  return Object.values(data)
    .map((one) => entriesIn(one, deep + 1))
    .reduce((a, b) => (b.length > a.length ? b : a), []);
}

function tableOfJson(text: string): Table | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const entries = entriesIn(data).map((one) => new Map(flat(one)));
  if (entries.length === 0) return null;
  const columns = [...new Set(entries.slice(0, 200).flatMap((one) => [...one.keys()]))];
  return { columns, rows: entries.map((one) => columns.map((name) => one.get(name) ?? '')) };
}

const LENGTH = /^\d{1,2}:\d{2}(:\d{2})?$/;
/** What a service adds to a title: "Slow hands - Remastered 2011". */
const ADDED = /\b(remaster(ed)?|version|live|mono|stereo|mix|edit|single|bonus|feat|deluxe)\b/i;

/** Copied off a page: each song on several lines, and its length on the last. */
function tableOfPage(lines: readonly string[]): Table | null {
  if (lines.filter((line) => LENGTH.test(line)).length < lines.length / 8) return null;
  const rows: string[][] = [];
  const isNumber = (line: string) => /^\d{1,4}\.?$/.test(line);
  let song: string[] = [];
  let isNext = isNumber(lines[0]!);
  for (const line of lines) {
    if (LENGTH.test(line)) {
      if (song.length > 0) rows.push([song[0]!, song[1] ?? '']);
      song = [];
      isNext = isNumber(lines[0]!);
    } else if (isNext && isNumber(line)) {
      // (Where the songs are numbered, one number stands before each. "1999" is a title.)
      isNext = false;
    } else if (!/^(e|explicit)$/i.test(line)) song.push(line);
  }
  return rows.length > 0 ? { columns: ['Title', 'Artist'], rows } : null;
}

/** One song a line: "Slow hands - Nobody Inparticular", or "Slow hands by Nobody Inparticular". */
function tableOfLines(lines: readonly string[]): Table {
  const isNumbered = lines.every((line, i) => new RegExp(`^${i + 1}[.):]?\\s+\\S`).test(line));
  const plain = lines.map((line) => (isNumbered ? line.replace(/^\d+[.):]?\s+/, '') : line));
  const dash = /\s+[-–—|·]\s+|\t+/;
  // ("Down by the river" is a title. So the word parts a line only where it does so in every line.)
  const isBy = plain.every((line) => !dash.test(line) && / by /i.test(line));
  const rows = plain.map((line) => {
    const parts = line.split(isBy ? /\s+by\s+(?!.*\sby\s)/i : dash);
    const said = parts.filter((part, i) => part && (i === 0 || !ADDED.test(part)));
    return [said[0] ?? '', said.length > 1 ? said.at(-1)! : ''];
  });
  return rows.some((row) => row[1])
    ? { columns: ['First', 'Second'], rows }
    : { columns: ['Title'], rows: rows.map((row) => [row[0]!]) };
}

/** Reads a list in whatever shape it comes. Null where there is nothing in it. */
export function tableIn(text: string): Table | null {
  const plain = text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim();
  if (!plain) return null;
  if (/^[[{]/.test(plain)) return tableOfJson(plain);
  const lines = plain
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  // A table says in its first line what stands in its columns.
  for (const mark of ['\t', ',', ';']) {
    const [head, ...rows] = cellsOf(plain, mark);
    const names = { columns: head!, rows };
    const { title, artist } = guessColumns(names);
    const isNamed = title >= 0 && artist >= 0 && NAMED.artist.test(head![artist] ?? '');
    if (head!.length > 1 && isNamed && rows.length > 0) return names;
  }
  return tableOfPage(lines) ?? tableOfLines(lines);
}

const bare = (title: string) =>
  title
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .split(/\s+-\s+/)
    .filter((part, i) => i === 0 || !ADDED.test(part))
    .join(' ');

/** The same song under the names of two lists. */
export const keyOf = ({ title, artist }: PlayedSong): string =>
  `${wordsOf(bare(title)).join(' ')} / ${wordsOf(artist.split(/,|&|\bfeat\b|\band\b/i)[0]!).join(' ')}`;

const timeOf = (text: string): number => {
  const number = Number(text);
  // (Seconds or milliseconds since 1970, or a date in words.)
  if (text && Number.isFinite(number)) return number > 1e11 ? number : number * 1000;
  return Date.parse(text.replace(/^(\d{4}-\d{2}-\d{2}) /, '$1T'));
};

/** What counts as lately, before the last song that was played. */
const LATELY = 90 * 24 * 3600 * 1000;

/**
 * Turns a table into lists. One in which each line is one time a song was
 * played gives two: everything, and the last three months of it.
 */
export function listsFrom(
  { rows }: Table,
  columns: Columns,
  { span, now }: { span: Span; now: number },
): PlayList[] {
  const songs = new Map<string, PlayedSong & { times: number; lately: number }>();
  const lines = rows
    .map((row) => ({
      title: row[columns.title] ?? '',
      artist: row[columns.artist] ?? '',
      times: columns.times >= 0 ? Number(row[columns.times]) || 0 : 1,
      at: columns.at >= 0 ? timeOf(row[columns.at] ?? '') : NaN,
    }))
    .filter((line) => line.title);
  const last = lines.reduce((max, { at }) => (at > max ? at : max), 0);
  for (const { title, artist, times, at } of lines) {
    const key = keyOf({ title, artist });
    const song = songs.get(key) ?? { title, artist, times: 0, lately: 0 };
    song.times += times;
    if (at > last - LATELY) song.lately += times;
    songs.set(key, song);
  }
  const ranked = (by: 'times' | 'lately') =>
    [...songs.values()]
      .filter((song) => song[by] > 0)
      // (Songs played equally often keep the order of the list.)
      .sort((a, b) => b[by] - a[by])
      .map(({ title, artist }) => ({ title, artist }));
  if (last === 0) return [{ span, songs: ranked('times'), keptAt: now }];
  return [
    { span: 'ever', songs: ranked('times').slice(0, 300), keptAt: now },
    {
      span: new Date(last).toISOString().slice(0, 7),
      songs: ranked('lately').slice(0, 300),
      keptAt: now,
    },
  ];
}

// ---- what has gone quiet -----------------------------------------------------------

export interface Quiet extends PlayedSong {
  /** Its best place in an earlier list. */
  place: number;
  span: Span;
}

/** The latest month and the latest year say what is played now. A year that is over long before the latest month does not. */
function latest(lists: readonly PlayList[]): PlayList[] {
  const spans = lists.map(({ span }) => span).filter((span) => span !== 'ever');
  const month = spans
    .filter((span) => span.length > 4)
    .sort()
    .at(-1);
  const year = spans
    .filter((span) => span.length === 4)
    .sort()
    .at(-1);
  return lists.filter(
    ({ span }) => span === month || (span === year && (!month || year >= month.slice(0, 4))),
  );
}

/** Songs that stand in an earlier list and in none of the latest, those that stood highest first. Null while there are no two times to compare. */
export function goneQuiet(lists: readonly PlayList[]): Quiet[] | null {
  const now = latest(lists);
  const before = lists.filter((list) => !now.includes(list));
  if (now.length === 0 || before.length === 0) return null;
  const heard = new Set(now.flatMap(({ songs }) => songs.map(keyOf)));
  const quiet = new Map<string, Quiet>();
  for (const { span, songs } of before)
    songs.forEach((song, i) => {
      const key = keyOf(song);
      if (heard.has(key) || (quiet.get(key)?.place ?? Infinity) <= i + 1) return;
      quiet.set(key, { ...song, place: i + 1, span });
    });
  return [...quiet.values()].sort((a, b) => a.place - b.place);
}
