// Where the notes stand on a line. The drawing library stretches every line to
// the width of the page, so that a bar is wide on one line and narrow on the
// next. Here a bar is as wide as it is long, all through a piece, and its beats
// stand at equal distances. Only where the notes would run into each other do
// they move apart, as little as they have to, and the bar keeps its width.

import { AFTER_LINE, IN_LEAD, shortAt, widthOf, type Setting } from '../engine/score/room';
import { TICKS_PER_WHOLE } from '../engine/score/ticks';

/** A sign or a text that belongs to a note, as the drawing library keeps it. */
interface Part {
  x: number;
  dx?: number;
  type?: string;
  position?: string;
  realWidth?: number;
}
/** A note, a rest, a bar line, a clef or a signature. */
interface Item {
  x: number;
  w: number;
  minspacing: number;
  duration: number;
  type: string;
  abcelem: { type?: string; rest?: { type: string } };
  children: Part[];
  setX(x: number): void;
  center(before: Item, after: Item): void;
}
/** What is said at the end of a line about the next one, for each of its voices. */
export type News = readonly (readonly Item[])[];
/** A line of music: all its staves, one under the other. */
export interface Line {
  voices: { children: Item[] }[];
  setWidth(end: number): void;
}

/** All that stands at one moment, one under the other. */
interface Column {
  bar: number;
  at: number;
  /** What takes no time (a clef, a signature) comes before the notes of the same moment, in its own order. */
  rank: number;
  items: Item[];
  /** Where it stands when everything is as close together as it can be. */
  tight: number;
}

/** From a bar line to the first beat. */
const TO_FIRST = 15;
/** The air that is kept between two notes where there is some to share. */
const AIR = 5;
/** How far notes that stand as close as they can may still be pushed together. */
const TOGETHER = 0.92;
/** Behind the last bar line of a bar everything stands at this time. */
const END = Infinity;

/** How much of a bar line stands before the place where the bar ends: the dots of a repeat do, those of a beginning one do not. */
function beforeLine({ w, abcelem: { type } }: Item): number {
  if (type === 'bar_left_repeat') return 0;
  return type === 'bar_dbl_repeat' || type === 'bar_thin_thin' ? (w - 1) / 2 : w - 1;
}

/**
 * The places nearest to the wished ones that keep their distances: each at
 * least its gap from the one before. (Neighbours that are too close are taken
 * together, and as a group stand as near to their wishes as they can.)
 */
export function apart(
  wished: readonly number[],
  gaps: readonly number[],
  [from, to]: readonly [number, number],
): number[] {
  const before: number[] = [];
  gaps.forEach((gap, i) => before.push(i === 0 ? 0 : before[i - 1]! + gap));
  const groups: { sum: number; count: number }[] = [];
  wished.forEach((wish, i) => {
    let group = { sum: wish - before[i]!, count: 1 };
    for (;;) {
      const last = groups.at(-1);
      if (!last || last.sum / last.count <= group.sum / group.count) break;
      group = { sum: last.sum + group.sum, count: last.count + group.count };
      groups.pop();
    }
    groups.push(group);
  });
  const most = to - (before.at(-1) ?? 0);
  return groups
    .flatMap(({ sum, count }) => Array.from({ length: count }, () => sum / count))
    .map((place, i) => Math.max(from, Math.min(most, place)) + before[i]!);
}

/** The columns of a line from left to right, and how long each bar of it is. The first ones, before any note, are its head. */
function columnsOf({ voices }: Line): { columns: Column[]; lengths: number[] } {
  const found = new Map<string, Column>();
  const lengths: number[] = [];
  for (const { children } of voices) {
    let [bar, at, rank] = [-1, 0, 0];
    // The head of a line reaches to its first note, or to a bar line behind which there is one.
    const first = children.findIndex(({ duration }) => duration > 0);
    children.forEach((item, i) => {
      if (i === first) [bar, at, rank] = [0, 0, 0];
      const isLine = bar >= 0 && item.type === 'bar';
      const isNote = item.duration > 0;
      const time = isLine ? END : at;
      const order = isNote || isLine ? 0 : (rank += 1) - 1000;
      const key = `${bar}/${Math.round(time * 1e4)}/${order}`;
      const column = found.get(key) ?? { bar, at: time, rank: order, items: [], tight: 0 };
      column.items.push(item);
      column.tight = Math.max(column.tight, item.x);
      found.set(key, column);
      if (isNote) {
        at += item.duration;
        rank = 0;
        lengths[bar] = Math.max(lengths[bar] ?? 0, at);
      } else if (isLine) [bar, at, rank] = [bar + 1, 0, 0];
    });
  }
  const columns = [...found.values()].sort(
    (a, b) => a.bar - b.bar || (a.at === b.at ? a.rank - b.rank : a.at - b.at),
  );
  return { columns, lengths };
}

const isHead = ({ type }: Item) => type.startsWith('staff-extra');
const isTime = ({ type }: Item) => type.endsWith('time-signature');

/**
 * The text says a new key or time at the end of the line before. There it would make that line
 * longer than the others. So it is taken away from there, and a new time stands at the head of
 * its own line. (The clef and the key do so on every line.)
 */
function handOn({ voices }: Line, news: News): News {
  return voices.map(({ children }, v) => {
    const first = children.findIndex((item) => !isHead(item));
    const time = news[v]?.filter(isTime) ?? [];
    if (first > 0 && !children.slice(0, first).some(isTime)) children.splice(first, 0, ...time);
    const last = children.findLastIndex((item) => !isHead(item));
    return last < 0 ? [] : children.splice(last + 1);
  });
}

/**
 * Where each time stands on a line that begins `left` on the page and has bars of these lengths, in
 * whole notes: the left edge of a note that begins then. It holds where no note had to make room.
 */
export function timesOn({ lead, perWhole }: Setting, left: number, lengths: readonly number[]) {
  return (at: number): number => {
    let [start, from] = [left + lead, 0];
    for (const [b, length] of lengths.entries()) {
      const width = length * perWhole;
      if (at < from + length - 1e-6 || b === lengths.length - 1)
        return start + TO_FIRST + ((at - from) / length) * (width - TO_FIRST);
      [start, from] = [start + width, from + length];
    }
    return start;
  };
}

/**
 * Lays out one line that begins `left` on the page, and gives back what it said about the next. `news`
 * is what the line before said, if this one is not the first. `pack` puts everything as close together
 * as it can stand.
 */
export function layLine(
  line: Line,
  pack: () => void,
  setting: Setting,
  left: number,
  news: News | null,
): News {
  const { room, lead, perWhole } = setting;
  const next = handOn(line, news ?? []);
  for (const { children } of line.voices)
    for (const item of children)
      if (item.type === 'bar') item.minspacing = AFTER_LINE - 1;
      else if (isHead(item)) item.minspacing = IN_LEAD;
  pack();
  const { columns, lengths } = columnsOf(line);
  const whole = setting.bar / TICKS_PER_WHOLE;
  const short = shortAt(setting, (lengths[0] ?? whole) * TICKS_PER_WHOLE, !news);
  /** What is missing of the first bar: so much later its first note comes than that of a whole one. */
  const missing = short === 'inside' ? whole - lengths[0]! : 0;
  /** Where the first bar begins. */
  const begins = left + lead - (short === 'before' ? setting.short : 0);
  const edge = left + room;

  /** Each bar with what is in it, and what it needs at the least from where it begins to where it ends. */
  const bars = lengths.map((length, b) => {
    const inIt = columns.filter(({ bar, at }) => bar === b && at !== END);
    const end = columns.find(({ bar, at }) => bar === b && at === END);
    return { length, inIt, end };
  });
  /** How much of the line at the end of a bar stands before that place, and how far the whole of it reaches. */
  const before = (end: Column | undefined) => (end ? Math.max(...end.items.map(beforeLine)) : 0);
  const closeEnd = (b: number) => {
    const { inIt, end } = bars[b]!;
    if (end) return end.tight + before(end);
    return Math.max(...inIt.flatMap(({ items }) => items.map(({ x, w }) => x + w + 1)));
  };
  let from = begins;
  const least = bars.map((_, b) => {
    const to = closeEnd(b);
    const width = to - (b === 0 ? begins : from);
    from = to;
    return width;
  });
  const wanted = bars.map(({ length }, b) =>
    b === 0 && short === 'before'
      ? Math.max(setting.short, least[b]!)
      : widthOf((b === 0 ? length + missing : length) * perWhole, least[b]! + 2, room - lead),
  );
  const sum = (all: readonly number[]) => all.reduce((a, b) => a + b, 0);
  const spare = sum(wanted) - sum(least);
  const share = spare > 0 ? Math.max(0, Math.min(1, (edge - begins - sum(least)) / spare)) : 1;
  // What is too long by a hair is pushed together, and nobody sees it.
  const push = (edge - begins) / sum(least);
  const by = push < 1 && push > TOGETHER ? push : 1;
  const move = (column: Column, x: number) =>
    column.items.forEach((item) => item.setX(begins + (x - begins) * by));

  let start = begins;
  /** Where the line stood that the bar begins with, when all was close together. */
  let closeStart = begins;
  bars.forEach(({ length, inIt, end }, b) => {
    const width = least[b]! + share * (wanted[b]! - least[b]!);
    const stop = start + width;
    const closeStop = closeEnd(b);
    if (inIt.length > 0) {
      const steps = inIt.map(({ tight }, i) => tight - (i === 0 ? closeStart : inIt[i - 1]!.tight));
      const last = closeStop - inIt.at(-1)!.tight;
      const tightSteps = steps.filter((step, i) => i > 0 && step > 1).length + 1;
      const air = Math.min(AIR, (0.75 * (width - least[b]!)) / tightSteps);
      const gaps = steps.map((step, i) => (i > 0 && step > 1 ? step + air : step));
      const notes = inIt.findIndex(({ rank }) => rank === 0);
      // The signatures at the head of a bar stand at once behind its line, and the beats begin behind them.
      const first = Math.max(TO_FIRST, notes > 0 ? inIt[notes]!.tight - closeStart + 3 : 0);
      const late = b === 0 ? missing : 0;
      const partAt = (at: number) => (late + at) / (late + length);
      const wished = inIt.map(({ at, rank, tight }, i) =>
        rank < 0 && i < notes
          ? start + tight - closeStart
          : start + first + partAt(at) * (width - first) - (rank < 0 ? (steps[i + 1] ?? 0) : 0),
      );
      const places = apart(wished, gaps, [start + steps[0]!, stop - last - Math.min(air, 2)]);
      inIt.forEach((column, i) => move(column, places[i]!));
    }
    if (end) move(end, stop - before(end));
    [start, closeStart] = [stop, closeStop];
  });

  for (const { children } of line.voices)
    children.forEach((item, i) => {
      // How fast it goes stands over the clef. So there is a whole line's room for it.
      if (item.type === 'tempo') item.setX(left);
      const { rest } = item.abcelem;
      const [last, next] = [children[i - 1], children[i + 1]];
      if (last && next && (rest?.type === 'whole' || rest?.type === 'multimeasure'))
        item.center(last, next);
    });
  line.setWidth(begins + (start - begins) * by);
  keepTexts(line, [left, edge]);
  return next;
}

/** A word above the last notes of a line may be longer than what is left of the line. It begins earlier then, and nothing makes room for it. */
function keepTexts({ voices }: Line, [left, edge]: readonly [number, number]): void {
  for (const { children } of voices)
    for (const { children: parts } of children)
      for (const part of parts) {
        if (part.type !== 'text' || !part.realWidth) continue;
        if (part.position !== 'above' && part.position !== 'below') continue;
        const over = Math.min(part.x + part.realWidth - edge, part.x - left);
        if (over <= 0) continue;
        part.x -= over;
        part.dx = (part.dx ?? 0) - over;
      }
}
