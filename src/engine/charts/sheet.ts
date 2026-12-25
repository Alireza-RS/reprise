// A chord sheet as people write them down for each other: the words of a song
// with the chords over them or between them. There are many habits and no rule,
// so this reads what it can, and says what it could not:
//
//   [Verse 1]                          a part begins
//   G            C                     each chord stands over the syllable it comes on
//   Somebody typed all of this
//   [Am]Or they stand [F]in between    as programs write them (ChordPro)
//   | G | C D | % |                    or in bars: what stands between two strokes is one bar
//   Capo 3    Key: G    120 bpm        what is said about the whole song
//   {title: A song}
//
// How long a chord lasts is hardly ever said. That is worked out in lengths.ts.

import type { Meter } from '../score/sheet';
import { chartChord } from './chart';

export interface SheetChord {
  /** "Am7". Null where nobody is to play. */
  symbol: string | null;
  /** Over which letter of the words it stands. Less than 0 where it comes before the first one. */
  at: number;
}

export interface SheetLine {
  words: string;
  chords: readonly SheetChord[];
  /**
   * Bar by bar, where the sheet says it: the shares of a bar, each with the number of the chord that
   * begins there, or null where the one before goes on.
   */
  bars: readonly (readonly (number | null)[])[] | null;
  /** In beats, one number for each chord, where strokes count them: "G / / /". */
  beats: readonly number[] | null;
}

export interface SheetPart {
  /** As the sheet calls it: "Verse 1". Empty where it says nothing. */
  name: string;
  lines: readonly SheetLine[];
}

export interface Sheet {
  title: string;
  by: string;
  /** "Em", or empty. */
  key: string;
  capo: number;
  tempo: number | null;
  meter: Meter | null;
  parts: SheetPart[];
  /** What looks like a chord and is none, with its row, counted from 1. */
  unread: { row: number; text: string }[];
}

/** Nobody plays a row or a part more often than this in one go. */
const MOST_TIMES = 16;

// ---- chords -------------------------------------------------------------------------------

/** "(Am7)*" as "Am7". Null for what is no chord, whatever stands around it. */
export function chordIn(token: string): string | null {
  let text = token
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/[’'`*~!?…,;:.]+$/, '');
  // A bracket around it, or half of one that stands around several. Those of "C(add9)" belong to it.
  if (/^[([]/.test(text)) text = text.slice(1);
  if (/[)\]]$/.test(text) && !/[([]/.test(text)) text = text.slice(0, -1);
  else if (/\)[)\]]$/.test(text)) text = text.slice(0, -1);
  return CHORD.test(text) && chartChord(text) ? text : null;
}
/** What a chord may be written with, and behind the last stroke the note that the bass has. (In "6/9" the stroke is part of the number.) */
const CHORD = /^[A-G][^\s/[\]|]*(?:\/9[^\s/]*)?(?:\/[A-G][#b]?)?$/;
/** "Go" is G diminished to a reader who has never seen a word. It is one where nothing beside it is a chord. */
const isWord = (token: string) => /^[A-G]o\W*$/.test(token);

/** Whether it was meant to be a chord: "G7x" is one that somebody mistyped, "Good" is a word. */
const wasMeant = (token: string) =>
  token.length < 14 &&
  /^[([]*[A-G][#b♯♭]?(?:[\d(#+/]|m(?![a-z])|maj|min|sus|dim|aug|add)/.test(token);

const isRest = (token: string) => /^\(?(?:n\.?c\.?|tacet)\)?$/i.test(token);
/** What stands between chords and says nothing about them. */
const isFiller = (token: string) => /^(?:[-–—>→=,;:*~…&+]+|\.{2,})$/.test(token);
/** "x2", "(2x)", "2 x". */
const TIMES = /(^|[\s([])(?:x\s?(\d{1,2})|(\d{1,2})\s?x)(?![\w#])[)\]]?/i;

/** A row without what says how often it is played, and how often that is. */
function timesIn(row: string): { row: string; times: number } {
  const found = TIMES.exec(row);
  if (!found) return { row, times: 1 };
  const times = Math.min(MOST_TIMES, Math.max(1, Number(found[2] ?? found[3])));
  return { row: row.replace(TIMES, (all) => ' '.repeat(all.length)), times };
}

interface Token {
  text: string;
  at: number;
}
/** What stands between spaces, and every stroke between two bars by itself. */
const tokensOf = (row: string): Token[] =>
  [...row.matchAll(/:?[|‖]+:?|[^\s|‖]+/g)].map((found) => ({ text: found[0], at: found.index }));

/** "Am-F-C-G" as four chords. In "A-7" the stroke belongs to the chord. */
function apart({ text, at }: Token): Token[] {
  const pieces = text.split(/[-–—>→,]+/);
  if (pieces.length < 2 || !pieces.every((piece) => chordIn(piece))) return [{ text, at }];
  let from = 0;
  return pieces.map((piece) => {
    const found = text.indexOf(piece, from);
    from = found + piece.length;
    return { text: piece, at: at + found };
  });
}

export interface ChordRow extends Pick<SheetLine, 'bars' | 'beats'> {
  chords: SheetChord[];
  /** How often the row is played. */
  times: number;
  unread: string[];
}

/** A row that holds chords and nothing else, or next to nothing. Null for every other row. */
export function readChordRow(full: string): ChordRow | null {
  const { row: once, times } = timesIn(full);
  // What is said in brackets is not played, unless it is a chord or belongs to one, as in "C(add9)".
  const row = once.replace(/\(([^)]*)\)/g, (all, inner: string, at: number) =>
    /\S/.test(once[at - 1] ?? ' ') ||
    tokensOf(inner).every(({ text }) => chordIn(text) || isRest(text))
      ? all
      : ' '.repeat(all.length),
  );
  const hasBars = /[|‖]/.test(row);
  const chords: SheetChord[] = [];
  const beats: number[] = [];
  const bars: (number | null)[][] = [[]];
  const unread: string[] = [];
  let others = 0;
  let isCounted = false;
  let words = 0;
  const strike = (symbol: string | null, at: number) => {
    bars.at(-1)!.push(chords.length);
    chords.push({ symbol, at });
    beats.push(1);
  };
  for (const { text, at } of tokensOf(row).flatMap(apart)) {
    if (/[|‖]/.test(text)) bars.push([]);
    else if (hasBars && text === '%') {
      const before = bars.at(-2) ?? [];
      for (const one of before)
        if (one === null) bars.at(-1)!.push(null);
        else strike(chords[one]!.symbol, at);
    } else if (/^[/.]+$/.test(text) && (hasBars || (text.includes('/') && chords.length > 0))) {
      // Each stroke is one beat more, or one share of the bar.
      isCounted = true;
      for (const _ of text) bars.at(-1)!.push(null);
      if (beats.length > 0) beats[beats.length - 1]! += text.length;
    } else if (isRest(text)) strike(null, at);
    else {
      const symbol = chordIn(text);
      if (isWord(text)) words += 1;
      if (symbol) strike(symbol, at);
      else if (wasMeant(text)) unread.push(text);
      else if (!isFiller(text)) others += 1;
    }
  }
  const all = chords.length + unread.length;
  if (chords.length === words || others > all / 3) return null;
  // Nothing stands before the first stroke, or after the last one. A bar with nothing in it goes on.
  const inner = bars
    .filter((bar, i) => bar.length > 0 || (i > 0 && i < bars.length - 1))
    .map((bar) => (bar.length > 0 ? bar : [null]));
  return {
    chords,
    bars: hasBars ? inner : null,
    beats: isCounted && !hasBars ? beats : null,
    times,
    unread,
  };
}

/** Words with chords in brackets between them: "[Am]here", or "(Am)here". Null for a row without any. */
function readInline(row: string): { words: string; chords: SheetChord[]; unread: string[] } | null {
  const chords: SheetChord[] = [];
  const unread: string[] = [];
  let words = '';
  let from = 0;
  for (const found of row.matchAll(/\[([^\]]*)\]|\(([^()\s]{1,10})\)/g)) {
    const [all, boxed, round = ''] = found;
    const inner = (boxed ?? round).trim();
    const symbol = isRest(inner) ? null : chordIn(inner);
    // What stands in round brackets and is no chord is sung, like (oh) and (yeah).
    if (boxed === undefined && symbol === null) continue;
    words += row.slice(from, found.index);
    from = found.index + all.length;
    if (symbol !== null || isRest(inner)) chords.push({ symbol, at: words.length });
    else if (wasMeant(inner)) unread.push(inner);
  }
  words += row.slice(from);
  return chords.length + unread.length > 0 ? { words, chords, unread } : null;
}

/** The words without the room around them, and the chords counted from their first letter. */
function placed(words: string, chords: readonly SheetChord[]) {
  const text = words.trimEnd();
  const room = text.length - text.trimStart().length;
  // Several spaces between two words become one, and what stands behind them moves along.
  const narrow = (some: string) => some.replace(/\s+/g, ' ');
  return {
    words: narrow(text.trimStart()),
    chords: chords.map(({ symbol, at }) => ({
      symbol,
      at:
        at < room ? at - room : narrow(text.slice(room, at)).length + Math.max(0, at - text.length),
    })),
  };
}

// ---- what is said about the song ------------------------------------------------------------

type About = Partial<Record<'title' | 'by' | 'key' | 'capo' | 'tempo' | 'time', string>>;

const ABOUT: readonly [RegExp, keyof About | null][] = [
  [/^(?:title|song)\s*[:=]\s*(.+)$/i, 'title'],
  [/^(?:artist|by|band|performed by)\s*[:=]\s*(.+)$/i, 'by'],
  [/^(?:original )?key(?: of| is)?\s*[:=-]?\s*([A-G][#b♯♭]?(?:m(?!aj))?)(?![a-z]{4}).*$/i, 'key'],
  [/^capo\b\D*(\d{1,2})(?!\d).*$/i, 'capo'],
  [/^(?:no capo|capo\s*[:=]?\s*(?:no|none|-))$/i, null],
  [/^(?:tempo|speed|bpm)\b[^\d]*(\d{2,3})\b.*$/i, 'tempo'],
  [/^\W*(?:=\s*)?(\d{2,3})\s*(?:bpm|beats)\b.*$/i, 'tempo'],
  [/^[^\w\s]\s*=\s*(\d{2,3})$/, 'tempo'],
  [/^(?:time(?: signature)?|metre|meter)\s*[:=]?\s*(\d{1,2}\/\d{1,2})\b.*$/i, 'time'],
  [/^(\d{1,2}\/(?:2|4|8|16))$/, 'time'],
  [/^(?:standard )?tuning\b.*$/i, null],
  [
    /^(?:tempo|difficulty|strumming(?: pattern)?|author|(?:transcribed|tabbed|written) by|album|year|genre|email|date)\s*[:=].*$/i,
    null,
  ],
];

/** Notes down what a row says about the song. False when it says nothing about it. */
function noteDown(row: string, about: About): boolean {
  // "Capo 3    Key: G    120 bpm" says three things.
  const pieces = row.split(/\s{2,}|\s*[,;|]\s*/).filter(Boolean);
  const said = (piece: string) => {
    for (const [pattern, what] of ABOUT) {
      const found = pattern.exec(piece);
      if (found) return { what, value: found[1] ?? '' };
    }
    return null;
  };
  const whole = said(row);
  const each = pieces.map(said);
  const all = each.every((one) => one !== null) ? each : whole ? [whole] : [];
  for (const { what, value } of all) if (what) about[what] ??= value.trim();
  if (all.length > 0) return true;
  // As the title of a page: "A Song Chords by Somebody".
  const [, title, by] =
    /^(.+?)\s+(?:chords|tabs?|lyrics)(?:\s+\(.*?\))?\s+by\s+(.+)$/i.exec(row) ?? [];
  if (!title) return false;
  about.title ??= title;
  about.by ??= by!;
  return true;
}

const meterOf = (text: string | undefined): Meter | null => {
  const [num = 0, den = 0] = (text ?? '').split('/').map(Number);
  return num > 0 && num <= 15 && [2, 4, 8].includes(den) ? { num, den } : null;
};

// ---- parts ----------------------------------------------------------------------------------

const PARTS =
  'intro|introduction|verses?|chorus|choruses|refrain|bridge|middle(?: ?8| eight)?|solo|instrumental|interlude|break|breakdown|outro|ending|coda|hook|riff|turnaround|tag|vamp|strophe|part|prelude|post-?chorus|pre-?chorus';
/** The name of a part at the beginning of a row, its number, and what comes after it. */
const [NAMED, NAMED_BY_LETTER] = ['\\d+|[ivx]+', '\\d+|[ivx]+|[a-e]'].map(
  (number) =>
    new RegExp(
      `^((?:(?:first|second|third|last|final|guitar|piano|repeat|half|double|\\d(?:st|nd|rd|th))\\s+)?(?:${PARTS})(?:\\s*(?:${number})(?![\\w#]))?)\\s*(?:\\([^)]*\\)\\s*)?[:.\\-–—]*\\s*(?:\\([^)]*\\))?\\s*(.*)$`,
      'i',
    ),
);

interface Heading {
  name: string;
  /** What stands in the same row and belongs to the part already: its chords. */
  rest: string;
  /** How often the whole part is played. */
  times: number;
}

/** "[Verse 1]", "Chorus x2", "Intro: G D". Null for a row that is something else, "Bridge over nothing" for one. */
function headingIn(full: string): Heading | null {
  const boxed = /^[[(<{]\s*([^\])>}]+?)\s*[\])>}]\s*:?\s*(.*)$/.exec(full);
  if (boxed && !chordIn(boxed[1]!) && !isRest(boxed[1]!) && !wasMeant(boxed[1]!)) {
    const name = timesIn(boxed[1]!);
    const rest = timesIn(boxed[2]!);
    const isPart = NAMED!.test(name.row.trim());
    if (rest.row.trim() === '' ? isPart || full.startsWith('[') : isPart && readChordRow(rest.row))
      return {
        name: name.row.trim(),
        // (What is said about the chords stays with them.)
        rest: rest.row.trim() && boxed[2]!,
        times: rest.row.trim() ? name.times : name.times * rest.times,
      };
  }
  for (const pattern of [NAMED!, NAMED_BY_LETTER!]) {
    const found = pattern.exec(full);
    if (!found) continue;
    const { row, times } = timesIn(found[2]!);
    if (row.trim() === '') return { name: found[1]!, rest: '', times };
    if (readChordRow(row)) return { name: found[1]!, rest: found[2]!, times: 1 };
    if (isTab(row)) return { name: found[1]!, rest: '', times: 1 };
  }
  return null;
}

/** "Verse 2" and "last verse" as "verse". */
export const plainName = (name: string): string =>
  name
    .toLowerCase()
    .replace(/^(?:repeat|first|second|third|last|final|\d(?:st|nd|rd|th))\s+/, '')
    .replace(/[\s\d:.()-]+$/, '')
    .replace(/\s+[ivx]+$/, '')
    .replace(/^(verse|chorus)e?s$/, '$1');

/** A row for the fingers of a guitar player: "e|---0--2--|". */
const isTab = (row: string) =>
  /^(?:[A-Ga-g][#b]?)?[-–—\dhpbrxXs/\\~().*|:\s]{6,}$/.test(row.trim()) &&
  (row.match(/[-–—_]/g) ?? []).length >= 5;

// ---- the whole sheet --------------------------------------------------------------------------

/** What ChordPro says in curly brackets. What is not among them is left out. */
const DIRECTIVES: Readonly<Record<string, keyof About | 'comment'>> = {
  ...{ title: 'title', t: 'title', key: 'key', capo: 'capo', tempo: 'tempo', time: 'time' },
  ...{ artist: 'by', subtitle: 'by', st: 'by', su: 'by' },
  ...{ comment: 'comment', c: 'comment', ci: 'comment', cb: 'comment' },
  ...{ comment_italic: 'comment', comment_box: 'comment', highlight: 'comment' },
};
const BEGINS: Readonly<Record<string, string>> = {
  ...{ start_of_chorus: 'Chorus', soc: 'Chorus', chorus: 'Chorus' },
  ...{ start_of_verse: 'Verse', sov: 'Verse', start_of_bridge: 'Bridge', sob: 'Bridge' },
};

/** Germans call a B "H", and "B" what others call B flat. A sheet that has an H among its chords is written so. */
const fromGerman = (row: string) =>
  row.replace(
    /(^|[\s|([/-])([HB])(?=$|[\s|)\]/\d*-]|m(?![a-z])|maj|sus|dim|add|aug)/g,
    (_, before: string, letter: string) => `${before}${letter === 'H' ? 'B' : 'Bb'}`,
  );
const isGerman = (rows: readonly string[]) =>
  rows.some(
    (row) =>
      (/(?:^|[\s|])H(?:m|7|m7|sus4)?(?=[\s|]|$)/.test(row) && readChordRow(fromGerman(row))) ||
      /\[H(?:m|7|m7)?\]/.test(row),
  );

type Growing = { name: string; lines: SheetLine[]; times: number };

export function readSheet(text: string): Sheet {
  let rows = text
    .replace(/\r\n?/g, '\n')
    .replace(/\[\/?(?:ch|tab)\]/g, '')
    .replace(/[\u00a0\u2007\u202f]/g, ' ')
    .split('\n')
    .map((row) => row.replace(/\t/g, '        ').trimEnd());
  if (isGerman(rows)) rows = rows.map(fromGerman);

  const about: About = {};
  const unread: Sheet['unread'] = [];
  const parts: Growing[] = [];
  /** Paragraphs, for a sheet that does not name its parts. */
  const breaks = new Set<number>();
  let count = 0;
  /** How many lines there were when the last chord had come. */
  let sung = 0;
  let hasChords = false;
  let hasNames = false;
  let isInTab = false;
  /** A row of chords that may belong to the words under it. */
  let waiting: ChordRow | null = null;

  const add = (line: SheetLine, times = 1) => {
    if (parts.length === 0) parts.push({ name: '', lines: [], times: 1 });
    for (let i = 0; i < times; i += 1) parts.at(-1)!.lines.push(line);
    count += times;
    if (line.chords.length > 0) {
      hasChords = true;
      sung = count;
    }
  };
  const flush = () => {
    if (!waiting) return;
    const { chords, bars, beats, times } = waiting;
    waiting = null;
    add({ words: '', chords, bars, beats }, times);
  };
  const begin = (name: string, times = 1) => {
    flush();
    // What stands above everything is a greeting, or says who wrote it down.
    if (!hasChords) parts.length = count = 0;
    hasNames = true;
    parts.push({ name, lines: [], times });
  };
  const wait = (row: ChordRow, i: number) => {
    flush();
    for (const one of row.unread) unread.push({ row: i + 1, text: one });
    waiting = row;
  };

  rows.forEach((row, i) => {
    const plain = row.trim();
    const [, word = '', value = ''] = /^\{\s*([\w-]+)\s*(?::\s*(.*?))?\s*\}$/.exec(plain) ?? [];
    if (word) {
      const what = word.toLowerCase();
      if (/^(?:sot|start_of_tab)$/.test(what)) isInTab = true;
      if (/^(?:eot|end_of_tab)$/.test(what)) isInTab = false;
      const means = DIRECTIVES[what];
      const heading = means === 'comment' ? headingIn(value) : null;
      if (heading) begin(heading.name, heading.times);
      else if (BEGINS[what]) begin(value || BEGINS[what]!);
      else if (means && means !== 'comment') noteDown(`${means}: ${value}`, about);
      return;
    }
    // (ChordPro writes a remark that way.)
    if (isInTab || isTab(row) || plain.startsWith('#')) return flush();
    if (plain === '') {
      flush();
      if (hasChords) breaks.add(count);
      else parts.length = count = 0;
      return;
    }
    const heading = headingIn(plain);
    if (heading) {
      begin(heading.name, heading.times);
      const its = heading.rest ? readChordRow(heading.rest) : null;
      if (its) wait(its, i);
      return;
    }
    if (noteDown(plain, about)) return flush();
    const chords = readChordRow(row);
    if (chords) return wait(chords, i);
    const inline = readInline(row);
    if (inline) {
      flush();
      for (const one of inline.unread) unread.push({ row: i + 1, text: one });
      add({ ...placed(inline.words, inline.chords), bars: null, beats: null });
      return;
    }
    const { row: words, times } = timesIn(row);
    const over = waiting;
    waiting = null;
    add(
      {
        ...placed(words, over?.chords ?? []),
        bars: over?.bars ?? null,
        beats: over?.beats ?? null,
      },
      Math.max(times, over?.times ?? 1),
    );
  });
  flush();
  // Words after the last chord, with an empty row before them, are a farewell. (But a verse without chords
  // may go like the one before it.)
  const last = parts.at(-1);
  const begun = count - (last?.lines.length ?? 0);
  const farewell = [...breaks].find((at) => at >= sung && at > begun && at < count);
  if (farewell !== undefined && (hasNames || count - farewell < 2))
    last!.lines.length -= count - farewell;

  return {
    title: about.title ?? '',
    by: about.by ?? '',
    key: (about.key ?? '').replace('♯', '#').replace('♭', 'b'),
    capo: Math.min(11, Number(about.capo) || 0),
    tempo: Number(about.tempo) || null,
    meter: meterOf(about.time),
    parts: whole(hasNames ? parts : paragraphs(parts, breaks)),
    unread,
  };
}

/** The verses of a sheet that has only empty rows between them. */
function paragraphs(parts: readonly Growing[], breaks: ReadonlySet<number>): Growing[] {
  const lines = parts.flatMap((part) => part.lines);
  const cuts = [0, ...breaks].filter((at) => at < lines.length);
  const all = cuts.map((from, i) => ({
    name: '',
    lines: lines.slice(from, cuts[i + 1] ?? lines.length),
    times: 1,
  }));
  // Some people leave a row empty after every line.
  const isWide = all.filter((part) => part.lines.length === 1).length > all.length / 2;
  return isWide ? [{ name: '', lines, times: 1 }] : all;
}

/** Puts in what a sheet leaves out, because everybody knows what is meant. */
function whole(parts: readonly Growing[]): SheetPart[] {
  const out: Growing[] = [];
  for (const part of parts) {
    let { lines } = part;
    const isAlike = (one: Growing) =>
      part.name ? plainName(one.name) === plainName(part.name) : one.lines.length === lines.length;
    const model = out.findLast(isAlike);
    // "[Chorus]" with nothing under it is the chorus as before.
    if (lines.length === 0) lines = model?.lines ?? [];
    // The words of a second verse without any chords go over those of the first one.
    else if (model && lines.every(({ chords }) => chords.length === 0))
      lines = lines.map((line, i) => over(line, model.lines[i % model.lines.length]!));
    // Words without chords in a paragraph of their own, that fit no verse, say something else.
    else if (!part.name && lines.every(({ chords }) => chords.length === 0)) lines = [];
    if (lines.length > 0) out.push({ ...part, lines });
  }
  return out.map(({ name, lines, times }) => ({
    name,
    lines: Array.from({ length: times }, () => lines).flat(),
  }));
}

/** Other words to the chords of a line. */
function over({ words }: SheetLine, line: SheetLine): SheetLine {
  const share = line.words.length > 0 ? words.length / line.words.length : 1;
  return {
    ...line,
    words,
    chords: line.chords.map(({ symbol, at }) => ({
      symbol,
      at: at > 0 ? Math.round(at * share) : at,
    })),
  };
}
