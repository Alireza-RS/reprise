// Where a page sends whoever plays, besides its repeat signs. "D.C." (da capo)
// means from the beginning, and "D.S." (dal segno) from the sign: then on to
// "Fine", the end, or to a sign that leads to a last part of its own, the coda.
//
// Printers said this in many ways, and left out half of it where everybody knew
// the custom: a singer goes back at "D.C." and is through where all of them
// wait, and a minuet is over at the double line in front of its trio. So it is
// worked out once, when a page is read with all its voices.

import type { Way } from './repeats';
import {
  barLength,
  eventTicks,
  hasPickup,
  inForce,
  meterTicks,
  sounding,
  type Sheet,
} from './sheet';
import { HAIR } from './ticks';

/** Some words, or the name of a sign, and where they stand. */
export interface Told {
  /** In ticks from the beginning of the page. */
  at: number;
  text: string;
  /** They stand at a bar line, and go for what is before it. */
  isBehind?: boolean;
}

/** A turn in the way through a page, in ticks from its beginning. */
export interface Leap {
  /** Here it is taken, when the music comes by for the last time. */
  at: number;
  /** What is between these two comes then. */
  again?: { from: number; to: number };
  /** And from here it goes on. Where nothing is said, it goes on where it was left. */
  on?: number;
}

/**
 * A turn that is set by hand, for a page whose words nobody could follow without knowing the piece.
 * Places are counted in bars from its beginning, and half a bar is a half: here it is taken, 0 is
 * before everything, this comes then, and here it goes on. The end of the page is the end of all.
 */
export type SetTurn = readonly [
  at: number,
  again: readonly [from: number, to: number] | null,
  on?: number,
];

/** What sends whoever plays elsewhere has names in ABC, and stands on a page in words. */
export const NAMED: Readonly<Record<string, string>> = {
  fine: 'Fine',
  'D.C.': 'D.C.',
  'D.S.': 'D.S.',
  dacapo: 'D.C.',
  dacoda: 'To Coda',
  'D.C.alcoda': 'D.C. al Coda',
  'D.C.alfine': 'D.C. al Fine',
  'D.S.alcoda': 'D.S. al Coda',
  'D.S.alfine': 'D.S. al Fine',
};

const TOP = /\bd\.? ?c\b|\bd[ae] ?capo\b/i;
const FROM = /\bd\.? ?s\b|\bdal? ?segn?o\b|\bto segno\b|\bvom zeichen\b|^al segno\b/i;
const FINE = /^(\dx )?fin[ei]?$/i;
const CODA = /\bcoda\b/i;
const SEGNO = /^segno\b/i;
/** Without the brackets around them and the full stop behind. */
export const bare = (words: string) =>
  words
    .replace(/[[\]()]/g, '')
    .replace(/[.:;,\s]+$/, '')
    .trim();

/** Whether some words say where to go on, and not how to play. ("Da capo l'ordinario" is said to a bow.) */
export const isWay = (words: string): boolean =>
  !/ordinario/i.test(words) &&
  [TOP, FROM, FINE, CODA, SEGNO, /^al fin/i].some((one) => one.test(bare(words)));

/** Whether a page sends whoever plays back to a sign that is not on it. */
export const lacksSign = (told: readonly Told[]): boolean =>
  told.some(({ text }) => FROM.test(text)) && !told.some(({ text }) => SEGNO.test(bare(text)));

/** From this part on that is the same, two passages are one that was written out twice. */
const SAME = 0.75;
/** So many bars tell whether they are. */
const FEW = 4;
/** So many of those who sound have to wait at the end of a part. */
const MOST = 0.5;

/** Where each bar of a page begins, and its end. */
export function startsOf({ bars }: Pick<Sheet, 'bars'>): number[] {
  const starts = [0];
  for (const bar of bars) starts.push(starts.at(-1)! + barLength(bar));
  return starts;
}

/** The bar that a moment lies in, or that begins with it. */
export const barAt = (starts: readonly number[], at: number) =>
  Math.max(
    0,
    starts.slice(0, -1).findLastIndex((start) => start <= at + HAIR),
  );

interface Place {
  at: number;
  bar: number;
  text: string;
}
/** An order to go back, with the bar behind which it is followed. */
interface Order extends Place {
  end: number;
}

/** The turns of a page, by what is told on it. */
export function leapsIn(sheet: Sheet, all: readonly Told[]): Leap[] {
  const { bars } = sheet;
  const last = bars.length - 1;
  const lengths = bars.map(barLength);
  const starts = startsOf(sheet);
  const end = starts.at(-1)!;
  const holds = inForce(sheet);
  const full = (b: number) => meterTicks(holds[b]!.meter);
  /** A double line, or a new key, which has one in print. */
  const hasLine = (b: number) => b < last && !!(bars[b]!.double || bars[b + 1]!.key);
  const isEnd = (b: number) => b >= last || hasLine(b) || !!(bars[b]!.closes || bars[b + 1]!.opens);
  const isSilent = (b: number) =>
    !bars[b]?.voices.some((events) => events.some((e) => e.pitches.length > 0));

  const told = [...all]
    .sort((a, b) => a.at - b.at)
    .map(({ at, text, isBehind }): Place => ({
      at,
      bar: barAt(starts, isBehind ? at - 2 * HAIR : at),
      text: bare(text),
    }));
  const fines = told.filter(({ text }) => FINE.test(text));
  const signs = told.filter(({ text }) => SEGNO.test(text));
  const isOrder = ({ text }: Place) => TOP.test(text) || FROM.test(text);
  const codas = told.filter((one) => CODA.test(one.text) && !isOrder(one));
  /** Whether a part ends with a bar: a line says so, or the sign over the next one. */
  const isLeft = (b: number) => isEnd(b) || codas.some(({ bar }) => bar === b + 1);
  const orders: Order[] = [];
  for (const one of told) {
    if (!isOrder(one)) continue;
    let b = one.bar;
    // The words stand a little before the end for which they go, where there is no room.
    while (b < Math.min(last, one.bar + 2) && !isLeft(b) && !isSilent(b + 1)) b += 1;
    // (Each hand may have them, one a beat after the other.)
    if (orders.at(-1)?.bar === one.bar) orders.pop();
    orders.push({ ...one, end: isLeft(b) ? b : one.bar });
  }
  /** (Where no order names the sign, "D.C." means it all the same: what else would it stand there for?) */
  const isNamed = orders.some(({ text }) => FROM.test(text));

  /** Whether nobody holds a note across a place in a bar. */
  const canPart = (b: number, place: number) =>
    bars[b]!.voices.every((events) => {
      let at = 0;
      return events.every((event) => {
        const from = at;
        at += eventTicks(event);
        const isIn = !!event.tuplet && !event.opens;
        if (from < place - HAIR)
          return at < place + HAIR || (event.pitches.length === 0 && !event.tuplet);
        return from > place + HAIR || !isIn;
      });
    });
  /** When a bar is over for whoever has read as far as `said`, if so much of an upbeat stands in it already. */
  const over = (b: number, lead: number, said: number) => {
    const place = full(b) - lead;
    const isIn = lead > HAIR && place > HAIR && lengths[b]! > place + HAIR;
    return isIn && said - starts[b]! < place + HAIR && canPart(b, place)
      ? starts[b]! + place
      : starts[b + 1]!;
  };
  /** How much of a bar is left from a place on: an upbeat, where that is not all of it. */
  const leadFrom = (at: number) => {
    const b = barAt(starts, at);
    const left = starts[b + 1]! - at;
    return left < full(b) - HAIR ? left : 0;
  };
  const upbeat = hasPickup(sheet) ? lengths[0]! : 0;
  /** A place at the beginning of a bar goes for what is before it, any other one for all of its bar. */
  const upTo = ({ at, bar }: Place) => starts[at - starts[bar]! <= HAIR ? bar : bar + 1]!;

  /** How many of those who sound wait in a bar. */
  const waiting = (b: number) => {
    const { voices } = bars[b]!;
    const sound = voices.filter((events) => events.some((e) => e.pitches.length > 0)).length;
    const held = voices.filter((events) => events.some((e) => /!fermata!/.test(e.signs ?? '')));
    return held.length / Math.max(1, sound);
  };
  /** Behind which bar the first part is over, where no word says so. */
  const through = (from: number, to: number): number | undefined => {
    const some = bars.flatMap((_, b) =>
      b > from && b < to && !orders.some((one) => one.end === b) ? [b] : [],
    );
    const calm = some.filter((b) => waiting(b) >= MOST);
    return (
      calm.find(isEnd) ?? some.find(hasLine) ?? some.find((b) => bars[b]!.closes) ?? calm.at(-1)
    );
  };

  const struck = orders.length > 0 ? sounding(sheet).sort((a, b) => a.start - b.start) : [];
  const heard = (from: number, length: number) =>
    new Set(
      struck
        .filter(({ start }) => start > from - HAIR && start < from + length - HAIR)
        .map(({ start, midi }) => `${Math.round((start - from) / (4 * HAIR))} ${midi}`),
    );
  /** Whether the same comes from two moments on, for so long. */
  const isSame = (a: number, b: number, length: number) => {
    if (Math.min(a, b) < -HAIR || Math.max(a, b) + length > end + HAIR) return false;
    const [one, other] = [heard(a, length), heard(b, length)];
    const both = [...one].filter((note) => other.has(note)).length;
    return both > 0 && both >= SAME * Math.max(one.size, other.size);
  };
  /** What may come next where an order stands: words are typed at the last note, or at the next one. */
  const nexts = (order: Order, at: number) => [
    ...new Set([
      at,
      starts[order.bar]!,
      starts[order.bar + 1]!,
      starts[order.end + 1]!,
      struck.find(({ start }) => start > order.at + HAIR)?.start ?? end,
    ]),
  ];
  /** Where a repeat begins that ends with a bar. */
  const openedBy = (b: number) => {
    let from = b;
    while (from > 0 && !bars[from]!.opens && !bars[from - 1]!.closes) from -= 1;
    return from;
  };

  const out = orders.flatMap(
    (order): (Required<Pick<Leap, 'again'>> & Leap & { order: Order })[] => {
      const { text, end: j } = order;
      const isInside = bars.some((_, b) => b < j && hasLine(b));
      // Of two dances only the second one is on this page, and the first one is to come again.
      if (/\b(I|aria)\b.*\bd[ae] ?capo/i.test(text) && !isInside) return [];
      const sign = isNamed && !FROM.test(text) ? undefined : signs.findLast(({ bar }) => bar < j);
      const place = sign ? sign.at - starts[sign.bar]! : 0;
      const from = !sign ? 0 : starts[sign.bar]! + (canPart(sign.bar, place) ? place : 0);
      const at = over(j, leadFrom(from), order.at);
      const first = barAt(starts, from);
      const isIn = ({ bar }: Place) => bar >= first && bar < j;
      if (CODA.test(text)) {
        const leave = codas.find(isIn);
        const coda = codas.find(({ bar }) => bar > j);
        const again = { from, to: leave ? upTo(leave) : at };
        return [{ order, at, again, ...(coda ? { on: starts[coda.bar]! } : {}) }];
      }
      const fine = fines.find(isIn);
      if (fine) return [{ order, at, again: { from, to: over(fine.bar, upbeat, fine.at) } }];
      const b = through(first, j) ?? (sign || /\bal fin/i.test(text) ? j : -1);
      return b < 0 ? [] : [{ order, at, again: { from, to: b === j ? at : starts[b + 1]! } }];
    },
  );

  // A "Fine" without an order is for the last time through, where a repeat goes back to before it.
  const only = fines[0];
  if (orders.length === 0 && only && only.bar < last && bars[last]!.closes)
    if (openedBy(last) <= only.bar) return [{ at: over(only.bar, upbeat, only.at), on: end }];

  return out.flatMap(({ order, at, again, on }, i): Leap[] => {
    const { from, to } = again;
    // A passage that was written out twice, for the sake of its repeat, has the order twice.
    const next = out[i + 1];
    if (next?.again.from === from && (next.again.to === to || to === at)) {
      const others = nexts(next.order, next.at);
      const isTwice = nexts(order, at).some((here) =>
        others.some((there) => isSame(2 * here - there, here, there - here)),
      );
      if (isTwice) return [];
    }
    // What is to come again may stand there written out all the same.
    const long = Math.min(to - from, FEW * full(order.end));
    const isOut = nexts(order, at).some((there) =>
      [0, from].some((here) => {
        const length = Math.min(long, end - there);
        return there > here + HAIR && length > 1.5 * full(order.end) && isSame(there, here, length);
      }),
    );
    if (isOut) return [];
    // And where it is a repeat that sends you back already, there is only the end of it left.
    if (bars[order.end]!.closes && openedBy(order.end) === barAt(starts, from))
      return to < at - HAIR ? [{ at: to, on: on ?? starts[order.end + 1]! }] : [];
    // (Behind the last order of all there may be the upbeat of what comes again. Then it is over.)
    const then = on ?? (order.end === last && at < end - HAIR ? end : undefined);
    return [{ at, again, ...(then === undefined ? {} : { on: then }) }];
  });
}

/** The turns of a page by its bars. One inside a bar goes for all of it. */
export function waysOf(sheet: Sheet, leaps: readonly Leap[]): Way[] {
  const starts = startsOf(sheet);
  const idAt = (at: number) => sheet.bars[barAt(starts, at)]!.id;
  /** The bar that is over then. */
  const idBefore = (at: number) => idAt(at - 2 * HAIR);
  return leaps.map(({ at, again, on }) => ({
    behind: at <= HAIR ? null : idBefore(at),
    ...(again ? { again: [idAt(again.from), idBefore(again.to)] as const } : {}),
    ...(on === undefined ? {} : { on: on >= starts.at(-1)! - HAIR ? null : idAt(on) }),
  }));
}
