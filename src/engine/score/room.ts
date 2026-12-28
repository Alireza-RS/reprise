// How much room the notes of a piece take. Whoever follows a piece with the
// eyes while it plays wants a bar to be as wide as the one before it: the same
// time, the same way across the page. So one width is found for the whole
// piece, from its most crowded bars, and every page of it is set in that one.
//
// Everything is counted in the units of the drawing library, in which the
// staff is 31 high and the head of a note 10 wide.

import { signTable } from './abc';
import { beatTicksFor, HAIR, TICKS_PER_WHOLE } from './ticks';
import {
  barLength,
  eventTicks,
  inForce,
  isHidden,
  onlyVoices,
  signatureOf,
  type Sheet,
  type SheetClef,
  type SheetEvent,
  type SheetKey,
} from './sheet';

/** What one bar asks for. */
export interface BarNeed {
  ticks: number;
  /** Its width with the notes as close as they can still be read, and with some air between them. */
  close: number;
  wide: number;
  /** A new key, time or clef that it begins with. At the head of a line it has a place of its own. */
  news: number;
}

/** What a whole piece asks for. */
export interface Need {
  /** The brace, the clef, the key and the time signature before the notes of a line, where they take the most room. */
  lead: number;
  /** How long its usual bar is, and the longest that is not rare, in ticks. */
  bar: number;
  longest: number;
  /** The short bar that it begins with: how long it is, and how wide. Both are 0 where it begins with a whole one. */
  pickup: number;
  short: number;
  /** What a usual bar would need if all of it were as crowded as the most crowded place. */
  close: number;
  /** The same where several bars stand on a line: then most of them have some air besides. */
  wide: number;
}

/** How a piece is set on lines of a given length. */
export interface Setting {
  /** The length of a line. */
  room: number;
  /** Where the first whole bar of every line begins: behind the clef and the key, and the place for a short bar. */
  lead: number;
  /** How long the bar is that the piece begins with, if it is a short one, and how wide its place before the whole ones. */
  pickup: number;
  short: number;
  /** How long a usual bar is, in ticks, and the width of a whole note's time. */
  bar: number;
  perWhole: number;
  /** How many usual bars stand on a line. */
  bars: number;
  /** How many times smaller than usual everything has to be drawn. */
  smaller: number;
}

/** As many bars as it is best to have on a line. */
const MOST = 4;
/** How many times smaller than usual a crowded piece may be drawn. That is the size of printed music. */
const SMALLEST = 1.45;
/** How many times smaller it is drawn where that brings another bar onto each line. */
const FOR_MORE = 1.2;
/** Air between two notes. */
const CLOSE = 1.4;
const WIDE = 4;
/** A few bars that are far more crowded than all others take more room by themselves. */
const FEW = 0.03;
const FAR_MORE = 1.25;
/** Where so many bars are longer than the usual one, there has to be room for them as well. */
const MANY = 0.1;
/** No more than so much of every line is kept free for the short bar that a piece begins with. */
const SHORT = 0.12;

/** From a bar line to the first note behind it, with the line itself. */
export const AFTER_LINE = 6;
/** Between the clef, the key and the time signature. */
export const IN_LEAD = 6;

const HEADS: Readonly<Record<string, number>> = { 0.5: 16.8, 1: 15, 2: 10.4 };
const HEAD = 9.8;
const RESTS: Readonly<Record<string, number>> = { 4: 7.9, 8: 7.5, 16: 9.7, 32: 11.4, 64: 12.5 };
const REST = 11.3;
const FLAG = 6.1;
/** What the library keeps free before a note for a sign: its width, and half of that again. */
const SIGNS: Readonly<Record<string, number>> = {
  '^': 14.4,
  _: 12.2,
  '=': 10.1,
  '^^': 14,
  __: 20.2,
};
const LITTLE = 10;
const LITTLE_SIGN = 7;
/** The wave before a rolled chord. */
const ROLLED = 10;
/** Between two notes that both have small lines of their own above or below the staff. */
const LEDGERS = 5.5;
/** The dots and the thick line of a repeat. */
const REPEAT = 14;

const BRACE = 10;
const CLEF = 25;
const TIME = 11.8;
/** The signs of a key: a sharp is wider than a flat. */
const keyWidth = (key: SheetKey) => {
  const signature = signatureOf(key);
  return signature > 0 ? 10.25 * signature + 4 : signature < 0 ? -8.75 * signature + 4 : 0;
};

/** The size of the letters under the notes, and of the chord letters and words above them. */
const SUNG = 17;
const CHORD = 16;
/** The words for the speed: their usual size, and the smallest that can still be read. */
const SPEED = 20;
const SPEED_SMALL = 13;
/** The note and the number behind them. */
const BEATS = 64;
const letterWidth = (letter: string) =>
  /[iljtfrI'.,:;!|-]/.test(letter)
    ? 0.34
    : /[mwMW]/.test(letter)
      ? 0.86
      : /\p{Lu}/u.test(letter)
        ? 0.72
        : 0.52;
const textWidth = (text: string, size: number) =>
  size * [...text].reduce((sum, letter) => sum + letterWidth(letter), 0);

const DEGREES = 'CDEFGAB';
const placeOf = ({ letter, octave }: { letter: string; octave: number }) =>
  7 * octave + DEGREES.indexOf(letter);

/** The lowest line of the staff in each clef, as it is written: E4 and G2. */
const LOWEST: Readonly<Record<SheetClef, number>> = { treble: 30, bass: 18, 'treble-8': 30 };

/** What stands at one moment in one voice: how far it reaches to both sides of its place. */
interface Item {
  at: number;
  left: number;
  right: number;
  /** Its lowest and highest note as places on the staff, 0 for the lowest line and 8 for the highest. */
  low?: number;
  high?: number;
  /** The kind of head: two voices share one where they play the same note for the same time. */
  head?: number;
}

function itemOf(
  event: SheetEvent,
  at: number,
  signs: { grace: readonly string[]; notes: readonly string[] },
  isAlone: boolean,
  clef: SheetClef,
): Item {
  const { base, dots } = event.shape;
  const isRest = event.pitches.length === 0;
  if (isHidden(event)) return { at, left: 0, right: 0 };
  const head = isRest ? (RESTS[base] ?? REST) : (HEADS[base] ?? HEAD);
  let left = 0;
  let right = head;
  const places = event.pitches.map((p) => placeOf(p) - LOWEST[clef]).sort((a, b) => a - b);
  if (!isRest) {
    if (base >= 8 && isAlone) right += FLAG;
    // Two notes on neighbouring places stand side by side.
    if (places.some((place, i) => i > 0 && place - places[i - 1]! <= 1)) right += HEAD;
    signs.notes.forEach((sign) => (left += SIGNS[sign] ?? 0));
    if (event.signs?.includes('arpeggio')) left += ROLLED;
    if (event.grace?.length)
      left +=
        LITTLE * event.grace.length +
        LITTLE_SIGN * signs.grace.filter(Boolean).length +
        // (A sign before the note stands between it and the little ones.)
        2;
  }
  if (dots) right += 1.5 + 5 * dots;
  if (event.word) {
    const half = textWidth(event.word + (event.joined ? '-' : ''), SUNG) / 2;
    left = Math.max(left, half);
    right = Math.max(right, half);
  }
  if (event.chord) {
    const half = textWidth(event.chord, CHORD) / 2;
    left = Math.max(left, half);
    right = Math.max(right, half + HEAD / 2);
  }
  return isRest
    ? { at, left, right }
    : { at, left, right, low: places[0]!, high: places.at(-1)!, head };
}

const hasLedger = ({ low, high }: Item) => (low ?? 0) < -1 || (high ?? 0) > 9;

/** Whether two notes on one staff are in each other's way, so that the lower voice has to step aside. */
function areInTheWay(a: Item, b: Item): boolean {
  if (a.low === undefined || b.low === undefined) return false;
  if (a.low === b.low && a.high === b.high && a.head === b.head) return false;
  const isNear = (place: number) => place <= a.high! + 1 && place >= a.low! - 1;
  return isNear(b.high!) || isNear(b.low);
}

/** How wide a bar is when all its notes stand as close as they can, with so much air between them. */
function packed(voices: readonly (readonly Item[])[], air: number, before = 0): number {
  const free = voices.map(() => AFTER_LINE + before);
  const next = voices.map(() => 0);
  let x = 0;
  for (;;) {
    const at = Math.min(...voices.map((items, v) => items[next[v]!]?.at ?? Infinity));
    if (at === Infinity) return Math.max(x, ...free);
    const here = voices.flatMap((items, v) => {
      const item = items[next[v]!];
      return item && item.at - at <= HAIR ? [{ item, v }] : [];
    });
    for (const { item, v } of here) x = Math.max(x, free[v]! + item.left);
    for (const { item, v } of here) {
      if (item.right > 0) free[v] = x + item.right + 1 + air;
      next[v]! += 1;
    }
  }
}

/** What each bar of a sheet asks for. */
export function needsOf(sheet: Sheet): BarNeed[] {
  const holds = inForce(sheet);
  const signs = signTable(sheet, holds);
  /** For each voice the first one on its staff. */
  const firsts = sheet.voices.map(({ staff }) => sheet.voices.findIndex((v) => v.staff === staff));
  return sheet.bars.map((bar, b) => {
    const { clefs, key, meter } = holds[b]!;
    const ticks = barLength(bar);
    const beat = beatTicksFor(meter);
    /** In which beat of its bar something begins. (A short bar is the end of one.) */
    const beatAt = (at: number) => Math.floor((at - ticks + HAIR) / beat);
    const voices = bar.voices.map((events, v) => {
      let at = 0;
      const starts = events.map((event) => (at += eventTicks(event)) - eventTicks(event));
      const hasFlag = (e: number) => !!events[e]?.pitches.length && events[e].shape.base >= 8;
      /** Whether a beam joins a note to the next one. Otherwise each has a flag of its own. */
      const isJoined = (e: number) =>
        hasFlag(e) &&
        hasFlag(e + 1) &&
        (!!events[e]!.tuplet || beatAt(starts[e]!) === beatAt(starts[e + 1]!));
      return events.map((event, e) =>
        itemOf(event, starts[e]!, signs[b]![v]![e]!, !isJoined(e - 1) && !isJoined(e), clefs[v]!),
      );
    });
    voices.forEach((items, v) => {
      items.forEach((item, i) => {
        const next = items[i + 1];
        if (next && hasLedger(item) && hasLedger(next)) item.right += LEDGERS;
      });
      const first = firsts[v]!;
      if (first === v) return;
      for (const item of items) {
        const other = voices[first]!.find(({ at }) => Math.abs(at - item.at) <= HAIR);
        if (other && areInTheWay(other, item)) item.right += other.head!;
      }
    });
    const [before, after] = [bar.opens ? REPEAT : 0, bar.closes ? REPEAT : 0];
    return {
      ticks,
      close: packed(voices, CLOSE, before) + after,
      wide: packed(voices, WIDE, before) + after,
      news:
        (bar.key ? keyWidth(key) + IN_LEAD : 0) +
        (bar.meter ? TIME * String(meter.num).length + IN_LEAD : 0) +
        (bar.clefs?.some(Boolean) ? CLEF : 0),
    };
  });
}

const mostOf = (numbers: readonly number[]): number => {
  const counts = new Map<number, number>();
  for (const one of numbers) counts.set(one, (counts.get(one) ?? 0) + 1);
  return [...counts].reduce((best, one) => (one[1] > best[1] ? one : best), [0, 0])[0];
};

/** Whether staves that belong together stand one under the other. */
const hasBrace = ({ voices }: Sheet, seen: readonly number[]) =>
  seen.some((v) =>
    seen.some((other) => {
      const [one, two] = [voices[v]!, voices[other]!];
      return one.brace !== undefined && one.brace === two.brace && one.staff !== two.staff;
    }),
  );

/** What all of a piece asks for, from what its bars do. */
export function needOf(
  sheet: Sheet,
  needs: readonly BarNeed[] = needsOf(sheet),
  views: Iterable<readonly number[]> = [sheet.voices.map((_, v) => v)],
): Need {
  const full = needs.filter(({ ticks }) => ticks > 0);
  const bar = mostOf(full.map(({ ticks }) => ticks)) || 1;
  /** For a usual bar as crowded as each of them. (What a very short one needs says little about a whole one.) */
  const asked = (which: 'close' | 'wide') =>
    full.map((need) => (need[which] * bar) / Math.max(need.ticks, bar / 2)).sort((a, b) => a - b);
  const crowded = asked('close');
  const most = crowded.at(-1) ?? 0;
  const usual = crowded[Math.floor((1 - FEW) * crowded.length)] ?? most;
  const close = most > FAR_MORE * usual ? usual : most;
  const holds = inForce(sheet);
  const digits = Math.max(1, ...holds.map(({ meter }) => String(meter.num).length));
  const [first] = needs;
  const isShort = needs.length > 1 && first!.ticks > 0 && first!.ticks < bar - HAIR;
  const lengths = full.map(({ ticks }) => ticks).sort((a, b) => a - b);
  const keys = Math.max(0, ...holds.map(({ key }) => keyWidth(key)));
  const brace = [...views].some((seen) => hasBrace(sheet, seen)) ? BRACE : 0;
  return {
    lead: brace + CLEF + IN_LEAD + keys + TIME * digits,
    bar,
    longest: Math.max(bar, lengths[Math.floor((1 - MANY) * lengths.length)] ?? 0),
    pickup: isShort ? first!.ticks : 0,
    short: isShort ? first!.wide : 0,
    close,
    wide: Math.max(close, asked('wide')[full.length >> 1] ?? 0),
  };
}

/** What a few bars ask for that are to fill one line by themselves. */
export function needOfLine(sheet: Sheet): Need {
  const needs = needsOf(sheet);
  const [bar, close] = (['ticks', 'close'] as const).map((of) =>
    needs.reduce((sum, need) => sum + need[of], 0),
  ) as [number, number];
  // (No second line is ever thought of, so nothing else has to fit in beside them.)
  const { lead } = needOf(sheet, needs);
  return { lead, bar, longest: bar, pickup: 0, short: 0, close, wide: Infinity };
}

/**
 * The same where some of the voices are seen in each bar, others in another, and `own` at rest. `each` holds
 * what all bars ask for with each of these.
 */
export function needOfViews(
  sheet: Sheet,
  seen: readonly (readonly number[])[],
  own: readonly number[],
) {
  const each = new Map(
    [...new Set([own, ...seen])].map((voices) => [voices, needsOf(onlyVoices(sheet, voices))]),
  );
  const needs = seen.map((voices, b) => each.get(voices)![b]!);
  return { need: needOf(sheet, needs, each.keys()), each };
}

/** Sets a piece on lines of a length: as many bars on one as there is room for, and none of them wider than the others. */
export function settingOf(need: Need, length: number): Setting {
  const { bar, longest, pickup, close, wide } = need;
  const short = need.short <= SHORT * length ? need.short : 0;
  const lead = need.lead + short;
  const bars = Math.max(1, Math.min(MOST, Math.floor((length * FOR_MORE - lead) / wide)));
  /** The time that stands on a line. */
  const time = Math.max(bars * bar, longest);
  const wanted = bars > 1 ? bars * wide : (close * time) / bar;
  const smaller = Math.min(SMALLEST, Math.max(1, (wanted + lead) / length));
  const room = length * smaller;
  const perWhole = ((room - lead) * TICKS_PER_WHOLE) / time;
  return { room, lead, pickup, short, bar, perWhole, bars, smaller };
}

/**
 * How a short bar begins a line, so that the whole ones behind it stand where they do on every other line, and
 * reach to its end: it has a place of its own before them, or, where it is too long for that and nothing goes
 * before it, the place of a whole one, and stands at the end of that.
 */
export function shortAt(
  { pickup, short }: Setting,
  ticks: number,
  isFirst: boolean,
): 'before' | 'inside' | null {
  if (pickup === 0 || ticks > pickup + HAIR) return null;
  return short > 0 ? 'before' : isFirst ? 'inside' : null;
}

/** So much more than its time asks for a bar may take before it counts as a crowded one. */
const A_LITTLE = 1.08;

/**
 * The width of a bar on a line that has so much room: as wide as its time is long. A crowded one takes twice as
 * much, or three times. So the bar lines stay where they are on the other lines.
 */
export function widthOf(time: number, needed: number, room: number): number {
  if (needed <= A_LITTLE * time) return Math.max(time, needed);
  return Math.max(needed, Math.min(room, Math.ceil(needed / time) * time));
}

/** The bars that begin a line in such a setting. */
export function linesIn(needs: readonly BarNeed[], setting: Setting): number[] {
  const { room, lead, bar, perWhole } = setting;
  const starts: number[] = [];
  const free = room - lead;
  const timeOf = (ticks: number) => (ticks / TICKS_PER_WHOLE) * perWhole;
  let left = 0;
  needs.forEach(({ ticks, close, news }, b) => {
    const behind = widthOf(timeOf(ticks), close + news, free);
    if (b > 0 && behind <= left + 0.5) return void (left -= behind);
    starts.push(b);
    const short = shortAt(setting, ticks, b === 0);
    left = free;
    if (short !== 'before') left -= widthOf(timeOf(short ? bar : ticks), close, free);
  });
  return starts;
}

/** A text without the last of its words, where all of them are wider than there is room for. */
function cut(text: string, size: number, room: number): string {
  if (textWidth(text, size) <= room) return text;
  const words = text.split(' ');
  while (words.length > 1 && textWidth(`${words.join(' ')} …`, size) > room) words.pop();
  return `${words.join(' ').replace(/[,;:.]+$/, '')} …`;
}

/**
 * The page with texts above its notes that are not wider than a line, and how large the words for
 * the speed are written. (In full they all stand under the notes, with what they mean.)
 */
export function textsIn(sheet: Sheet, room: number): { sheet: Sheet; speed: number } {
  const { mood = '' } = sheet;
  const free = room - BEATS;
  // (Its letters are fat ones.)
  const width = 1.08 * textWidth(mood, 1);
  const speed = Math.max(SPEED_SMALL, Math.min(SPEED, Math.floor(free / width)));
  const bars = sheet.bars.map((bar) =>
    bar.voices.some((events) => events.some(({ says }) => says))
      ? {
          ...bar,
          voices: bar.voices.map((events) =>
            events.map((event) =>
              event.says ? { ...event, says: cut(event.says, CHORD, room) } : event,
            ),
          ),
        }
      : bar,
  );
  return {
    sheet: { ...sheet, bars, ...(mood ? { mood: cut(mood, 1.08 * speed, free) } : {}) },
    speed,
  };
}
