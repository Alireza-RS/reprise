// A chord sheet of the learner's own, as it is kept, and the chart that comes
// of it. What is kept is the text as they pasted it, and beside it what is
// known about its lines: on which second each is sung, and how long its chords
// last where they have said so. The chart is worked out anew each time, so it
// gets better when the app does.
//
// When the text is changed, what is known about a line goes along with it.

import { parseNoteName } from '../music/notes';
import type { Key } from '../music/scales';
import { pairUp } from '../pairs';
import type { Meter } from '../score/sheet';
import {
  barLong,
  beatOf,
  type Chart,
  type ChartBar,
  type ChartChord,
  type ChartLine,
  type ChartPart,
} from './chart';
import { homesOf, type Home } from './home';
import { chartMoved, keyMoved } from './keys';
import { barFrom, lengthsOf, type LineLength, type When } from './lengths';
import { plainName, readSheet, type Sheet, type SheetLine } from './sheet';

export interface KnownLine {
  /** Its chords and its words, to find it again when the text has been changed. */
  of: string;
  /** On which second of the record it begins, and where each of its chords is struck. */
  when?: When;
  /** How long it is and where its chords begin, as the learner has said. */
  said?: LineLength;
}

export interface OwnSheet {
  title: string;
  by: string;
  /** As it was pasted, or changed since. */
  text: string;
  lines: readonly KnownLine[];
  /** What the learner has said about the whole song. What they have not said is taken from the text. */
  meter?: Meter;
  /** In beats a minute. */
  tempo?: number;
  /** The key that the chords are written in: "Em". */
  home?: string;
  capo?: number;
  /** How long the record is. */
  seconds?: number;
  /** Who said at which second the lines are sung. */
  timesFrom?: 'LRCLIB' | 'taps';
  /** When it was put in, as a date. */
  added: string;
}

const isNumber = (value: unknown, from: number, to: number): value is number =>
  typeof value === 'number' && value >= from && value <= to;
/** No song is longer than this, in seconds or in beats. */
const ENDLESS = 36_000;

function asKnown(data: unknown): KnownLine[] {
  const { of, when, said } = (data ?? {}) as Partial<KnownLine>;
  if (typeof of !== 'string') return [];
  const isSecond = (value: unknown) => value === null || isNumber(value, -ENDLESS, ENDLESS);
  const isWhen = isSecond(when?.from) && Array.isArray(when?.chords) && when.chords.every(isSecond);
  const isSaid =
    isNumber(said?.bars, 1, 1000) &&
    Number.isInteger(said.bars) &&
    Array.isArray(said.begins) &&
    said.begins.every((beat) => isNumber(beat, 0, ENDLESS));
  return [{ of, ...(isWhen && { when: when! }), ...(isSaid && { said }) }];
}

/**
 * A sheet as it was kept, or null where it is none. What in it is not as it should be is left out: it lies
 * in a folder where other programs, and people, can change it.
 */
export function asOwnSheet(data: unknown): OwnSheet | null {
  const it = (data ?? {}) as { [key in keyof OwnSheet]?: unknown };
  if (typeof it.text !== 'string') return null;
  const words = (value: unknown) => (typeof value === 'string' ? value : '');
  const { num, den } = (it.meter ?? {}) as Partial<Meter>;
  const isMeter = isNumber(num, 1, 32) && Number.isInteger(num) && [2, 4, 8, 16].includes(den!);
  return {
    title: words(it.title),
    by: words(it.by),
    text: it.text,
    lines: Array.isArray(it.lines) ? it.lines.flatMap(asKnown) : [],
    ...(isMeter && { meter: { num, den: den! } }),
    ...(isNumber(it.tempo, 10, 1000) && { tempo: it.tempo }),
    ...(typeof it.home === 'string' && { home: it.home }),
    ...(isNumber(it.capo, 0, 11) && Number.isInteger(it.capo) && { capo: it.capo }),
    ...(isNumber(it.seconds, 1, ENDLESS) && { seconds: it.seconds }),
    ...((it.timesFrom === 'LRCLIB' || it.timesFrom === 'taps') && { timesFrom: it.timesFrom }),
    added: words(it.added),
  };
}

/** The lines of a sheet one after the other, each with the number of its part. */
export const linesOf = (sheet: Sheet): { line: SheetLine; part: number }[] =>
  sheet.parts.flatMap(({ lines }, part) => lines.map((line) => ({ line, part })));

const chordsOf = ({ chords }: SheetLine) => chords.map(({ symbol }) => symbol ?? '-').join(' ');
/** How a line is found again. */
export const nameOf = (line: SheetLine): string => `${chordsOf(line)}\n${line.words}`;

/** What is known about each line of the text as it is now. */
export function knownIn(
  lines: readonly SheetLine[],
  known: readonly KnownLine[],
): (KnownLine | undefined)[] {
  const now = lines.map((line) => nameOf(line).split('\n'));
  const was = known.map(({ of }) => of.split('\n'));
  const out = lines.map((): KnownLine | undefined => undefined);
  const pairs = pairUp(now.length, was.length, (i, k) => {
    const [chords, words] = [now[i]![0] === was[k]![0], now[i]![1] === was[k]![1]];
    return chords && words ? 3 : words && now[i]![1] !== '' ? 2 : chords ? 1 : 0;
  });
  for (const [i, k] of pairs) {
    const { when, said } = known[k]!;
    const count = lines[i]!.chords.length;
    out[i] = {
      of: nameOf(lines[i]!),
      // With other chords the line is still sung at the same time.
      ...(when && {
        when: { from: when.from, chords: when.chords.length === count ? when.chords : [] },
      }),
      ...(said?.begins.length === count && { said }),
    };
  }
  return out;
}

const keyNamed = (name: string | undefined): Key | null => {
  const [, note = '', minor] = /^([A-G][b#]?)(m?)$/.exec(name ?? '') ?? [];
  const tonic = parseNoteName(note);
  return (
    tonic && {
      tonic: { letter: tonic.letter, alter: tonic.alter },
      mode: minor ? 'minor' : 'major',
    }
  );
};
const isSame = (a: Key, b: Key) =>
  a.mode === b.mode && a.tonic.letter === b.tonic.letter && a.tonic.alter === b.tonic.alter;

export interface Opened {
  /** As it sounds. */
  chart: Chart;
  /** The keys it may be written in, the likeliest first. */
  homes: readonly Home[];
  sheet: Sheet;
  meter: Meter;
  capo: number;
  /** Beats a minute. Null where nobody has said it and it could not be worked out. */
  tempo: number | null;
  /** For each line of the sheet: how long it is, and what is known about it. */
  lengths: readonly LineLength[];
  known: readonly (KnownLine | undefined)[];
}

/** So fast a song is played that nobody knows the speed of, in beats a minute. */
const ANY_SPEED = 100;

/** The bars of a line. What sounds at its beginning, where its first chord comes later, is `before`. */
function barsOfLine(
  { chords }: SheetLine,
  { bars, begins }: LineLength,
  meter: Meter,
  before: string | null,
): ChartBar[] {
  const [long, beat] = [barLong(meter), beatOf(meter)];
  const starts = chords.map(({ symbol }, i) => ({ symbol, from: begins[i]! * beat }));
  return Array.from({ length: bars }, (_, bar) => {
    const [from, to] = [bar * long, (bar + 1) * long];
    const its: ChartChord[] = [];
    let at = from;
    let sounding = starts.findLast((one) => one.from <= from)?.symbol;
    for (const one of starts.filter((other) => other.from > from && other.from < to)) {
      its.push({ symbol: sounding === undefined ? before : sounding, long: one.from - at });
      at = one.from;
      sounding = one.symbol;
    }
    its.push({ symbol: sounding === undefined ? before : sounding, long: to - at });
    return { meter, chords: its };
  });
}

/**
 * From which second to which each line is on the record. Between two lines whose seconds are known all bars
 * are equally long, before the first of them and after the last one they are as long as usual.
 */
function stretches(
  whens: readonly When[],
  lengths: readonly LineLength[],
  bar: number,
): { from: number; to: number }[] {
  const begins = [0];
  for (const { bars } of lengths) begins.push(begins.at(-1)! + bars);
  const sure: { bars: number; second: number }[] = [];
  whens.forEach(({ from }, i) => {
    // (A chord that is struck before the first word may seem to come before the record.)
    const second = from === null ? -1 : Math.max(0, from);
    if (second > (sure.at(-1)?.second ?? -1)) sure.push({ bars: begins[i]!, second });
  });
  const secondAt = (bars: number): number => {
    const next = sure.findIndex((one) => one.bars > bars);
    const before = sure.at(next < 0 ? -1 : next - 1);
    if (sure.length === 0) return bars * bar;
    if (next === 0) {
      // What comes before the first word may need more time than there is.
      const { bars: all, second } = sure[0]!;
      return second - (all - bars) * Math.min(bar, second / all);
    }
    if (next < 0) return before!.second + (bars - before!.bars) * bar;
    const after = sure[next]!;
    const share = (bars - before!.bars) / (after.bars - before!.bars);
    return before!.second + share * (after.second - before!.second);
  };
  return lengths.map((_, i) => ({ from: secondAt(begins[i]!), to: secondAt(begins[i + 1]!) }));
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function openSheet(id: string, own: OwnSheet): Opened {
  const sheet = readSheet(own.text);
  const all = linesOf(sheet);
  const lines = all.map(({ line }) => line);
  const known = knownIn(lines, own.lines);
  const meter = own.meter ?? sheet.meter ?? { num: 4, den: 4 };
  const count = barLong(meter) / beatOf(meter);
  const whens = lines.map(
    ({ chords }, i): When => known[i]?.when ?? { from: null, chords: chords.map(() => null) },
  );
  const said = own.tempo ?? sheet.tempo;
  const bar = said ? (60 / said) * count : barFrom(whens);
  const tempo = bar === null ? null : (60 / bar) * count;
  const lengths = lengthsOf(
    lines,
    whens,
    meter,
    bar,
    known.map((one) => one?.said),
  );
  const at = stretches(whens, lengths, bar ?? (60 / ANY_SPEED) * count);

  let before: string | null = null;
  const made = lines.map((line, i): Omit<ChartLine, 'key'> => {
    const bars = barsOfLine(line, lengths[i]!, meter, before);
    before = bars.at(-1)!.chords.at(-1)!.symbol;
    return {
      bars,
      at: at[i]!,
      leads: line.words === '' ? [] : ['voice'],
      ...(line.words !== '' && { words: line.words }),
    };
  });

  const letters = new Map<string, string>();
  const names = sheet.parts.map(({ name }) => plainName(name) || 'part');
  const parts = sheet.parts.map((_, p): Omit<ChartPart, 'lines'> & { lines: typeof made } => {
    const its = made.filter((_line, i) => all[i]!.part === p);
    const says = JSON.stringify(its.map(({ bars }) => bars.map(({ chords }) => chords)));
    if (!letters.has(says)) letters.set(says, LETTERS[letters.size] ?? '');
    const name = names[p]!;
    const same = names.slice(0, p).filter((one) => one === name).length;
    return {
      letter: letters.get(says)!,
      name,
      count: names.indexOf(name) === names.lastIndexOf(name) ? null : same + 1,
      lines: its,
    };
  });

  const inKey = (key: Key): Chart => ({
    id,
    title: own.title || sheet.title,
    by: own.by || sheet.by,
    meter,
    key,
    parts: parts.map((part) => ({ ...part, lines: part.lines.map((line) => ({ ...line, key })) })),
    seconds: own.seconds ?? at.at(-1)?.to ?? 0,
  });
  const c: Key = { tonic: { letter: 'C', alter: 0 }, mode: 'major' };
  const homes = homesOf(inKey(c));
  const capo = own.capo ?? sheet.capo;
  const written = keyNamed(sheet.key);
  // Some write the key that the chords are in, and some the one that is heard with the capo on.
  const isIt = (home: Home) =>
    written !== null && (isSame(home.key, written) || isSame(keyMoved(home.key, capo), written));
  const key = keyNamed(own.home) ?? homes.find(isIt)?.key ?? homes[0]?.key ?? c;
  return { chart: chartMoved(inKey(key), capo), homes, sheet, meter, capo, tempo, lengths, known };
}
