// Repeat signs, and the order in which bars are played. A page is read from left
// to right, but for these signs: two dots before a bar line send whoever plays
// back to the two dots behind an earlier one, and a bracket with a number stands
// over the bars that are played only that time through. Words do the same:
// "D.C. al Fine" is once more from the beginning, to where it says "Fine". What
// they mean on a page is worked out when it is read (ways.ts), and stands in the
// text of a song in a line that no reader of the notation minds.

import type { Sheet } from './sheet';

/** A bar as far as repeats go. */
export interface Turning {
  startRepeat: boolean;
  endRepeat: boolean;
  /** Which passes play it when it sits under a numbered ending, else null. */
  endings: readonly number[] | null;
}

/** A turn in the way through a page besides its repeat signs. A sheet names its bars by their `id`, a text by their place. */
export interface Way {
  /** It is taken behind this bar, the last time that it is played. Null: before the first one. */
  behind: number | null;
  /** These bars come then, from one to another: what is repeated in between comes once. */
  again?: readonly [from: number, to: number];
  /** And it goes on with this bar. Absent: with the one that would have come. Null: it is over. */
  on?: number | null;
}

/** The passes that a bracket names: "1,3-5". */
export function parseEndings(text: string): number[] {
  const out = new Set<number>();
  for (const part of text.split(/[,\s]+/)) {
    const range = /^(\d+)-(\d+)$/.exec(part);
    if (range) {
      for (let n = Number(range[1]); n <= Number(range[2]); n++) out.add(n);
    } else if (/^\d+$/.test(part)) {
      out.add(Number(part));
    }
  }
  return [...out].sort((a, b) => a - b);
}

/** The last bar under the bracket that stands over a bar. */
function endOfBracket(bars: readonly Turning[], b: number): number {
  const own = bars[b]!.endings!.join();
  let to = b;
  while (!bars[to]!.endRepeat && bars[to + 1]?.endings?.join() === own) to += 1;
  return to;
}

/**
 * The same bars with their brackets as they are meant. One in front of another
 * sends the player back, also where the two dots at its end are missing, and it
 * reaches to these dots, also where it is drawn shorter. The last one is for
 * the last time through, whatever its number, and a number that is left out
 * belongs to the bracket before.
 */
function meant(bars: readonly Turning[]): Turning[] {
  const out = bars.map((bar) => ({ ...bar }));
  let before: { from: number; to: number; passes: number[] } | null = null;
  for (let b = 0; b < out.length; b += 1) {
    const bar = out[b]!;
    if (!bar.endings) {
      if (bar.startRepeat) before = null;
      continue;
    }
    const to = endOfBracket(out, b);
    let passes = [...bar.endings];
    if (before && before.to < b - 1 && !out[b - 1]!.endRepeat) before = null;
    if (before) {
      const most = Math.max(...before.passes);
      if (Math.max(...passes) <= most) passes = [most + 1];
      for (let n = most + 1; n < Math.min(...passes); n += 1) before.passes.push(n);
      for (let i = before.from; i < b; i += 1) out[i]!.endings = before.passes;
      out[b - 1]!.endRepeat = true;
      bar.startRepeat = false;
    } else if (!passes.includes(1) && !out[b - 1]?.endRepeat) {
      const less = Math.min(...passes) - 1;
      passes = passes.map((n) => n - less);
    }
    for (let i = b; i <= to; i += 1) out[i]!.endings = passes;
    before = { from: b, to, passes };
    b = to;
  }
  return out;
}

/** The order of bars whose brackets are as they are meant. */
function unrolled(bars: readonly Turning[]): number[] {
  const order: number[] = [];
  let sectionStart = 0;
  let pass = 1;
  let previousHadEndings = false;
  let i = 0;
  // Endings for a later pass sit directly after the repeat sign.
  const laterPassExists = (from: number, current: number): boolean => {
    for (let j = from; j < bars.length; j++) {
      const endings = bars[j]!.endings;
      if (!endings || bars[j]!.startRepeat) return false;
      if (endings.some((n) => n > current)) return true;
    }
    return false;
  };
  // A guard against malformed repeat structures: no tune needs more steps.
  let guard = bars.length * 16 + 16;
  while (i < bars.length && guard-- > 0) {
    const bar = bars[i]!;
    if (bar.startRepeat && i !== sectionStart) {
      sectionStart = i;
      pass = 1;
    } else if (!bar.endings && previousHadEndings && pass > 1) {
      // Walking out of the last ending closes the repeated section.
      sectionStart = i;
      pass = 1;
    }
    if (bar.endings && !bar.endings.includes(pass)) {
      i += 1;
      continue;
    }
    order.push(i);
    previousHadEndings = !!bar.endings;
    if (bar.endRepeat) {
      if (pass === 1 || laterPassExists(i + 1, pass)) {
        pass += 1;
        i = sectionStart;
        previousHadEndings = false;
        continue;
      }
      // (Behind the last sign an ending may follow that is for this time.)
      if (!bars[i + 1]?.endings?.includes(pass)) {
        pass = 1;
        sectionStart = i + 1;
        previousHadEndings = false;
      }
    }
    i += 1;
  }
  return order;
}

/** A passage as it is played the last time through: of its endings the last one, or the one in which it stops. */
function once(bars: readonly Turning[], from: number, to: number): number[] {
  const out: number[] = [];
  for (let b = from; b <= Math.min(to, bars.length - 1); b += 1) {
    const end = bars[b]!.endings ? endOfBracket(bars, b) : b;
    if (bars[b]!.endings && end < to && bars[end + 1]?.endings) b = end;
    else out.push(b);
  }
  return out;
}

/**
 * Works out the order in which bars are played. A repeat sign sends the
 * player back to the start of its section; a bar under a numbered ending is
 * played only on the passes that ending names. And behind some bars the way
 * goes elsewhere: these are named by their places.
 */
export function unrollRepeats(given: readonly Turning[], ways: readonly Way[] = []): number[] {
  const bars = meant(given);
  const order = unrolled(bars);
  // (From the last one to the first, so that each is taken where the page by itself has it.)
  const taken = ways
    .map((way, i) => ({ ...way, i, at: way.behind === null ? -1 : order.lastIndexOf(way.behind) }))
    .filter(({ behind, at }) => behind === null || at >= 0)
    .sort((a, b) => b.at - a.at || b.i - a.i);
  for (const { at, again, on } of taken) {
    const next = on === null ? order.length : on === undefined ? -1 : order.indexOf(on, at + 1);
    const passage = again ? once(bars, again[0], again[1]) : [];
    order.splice(at + 1, next < 0 ? 0 : next - at - 1, ...passage);
  }
  return order;
}

/**
 * The ways of a sheet whose bars have become others: `first` names the bar that begins now where one
 * began, and `last` the one that ends where it ended.
 */
export function waysMoved(
  { ways }: Pick<Sheet, 'ways'>,
  first: (id: number) => number,
  last: (id: number) => number,
): Pick<Sheet, 'ways'> {
  if (!ways) return {};
  return {
    ways: ways.map(({ behind, again, on }) => ({
      behind: behind === null ? null : last(behind),
      ...(again ? { again: [first(again[0]), last(again[1])] as const } : {}),
      ...(on === undefined ? {} : { on: on === null ? null : first(on) }),
    })),
  };
}

/** The ways of a sheet by the places of its bars. One whose bars are no longer there is none. */
function placesOf({ bars, ways }: Sheet): Way[] {
  const places = new Map(bars.map(({ id }, b) => [id, b]));
  return (ways ?? []).flatMap(({ behind, again, on }): Way[] => {
    const from = again && places.get(again[0]);
    const to = again && places.get(again[1]);
    const next = on === null || on === undefined ? on : places.get(on);
    const at = behind === null ? null : places.get(behind);
    if (at === undefined || (again && (from === undefined || to === undefined))) return [];
    if (typeof on === 'number' && next === undefined) return [];
    return [
      {
        behind: at,
        ...(again ? { again: [from!, to!] as const } : {}),
        ...(next === undefined ? {} : { on: next }),
      },
    ];
  });
}

/** The order in which the bars of a page are played. A bracket reaches to the next bar line that is not a plain one. */
export function orderOf(sheet: Sheet): number[] {
  let under: number[] | null = null;
  const bars = sheet.bars.map(({ opens, closes, ending, double }, b): Turning => {
    if (opens) under = null;
    if (ending) under = parseEndings(ending);
    const endings = under?.length ? under : null;
    if (closes || double || sheet.bars[b + 1]?.opens) under = null;
    return { startRepeat: !!opens, endRepeat: !!closes, endings };
  });
  return unrollRepeats(bars, placesOf(sheet));
}

/**
 * The ways through some bars of a page, from one place on, when these are a page of their own. What
 * comes in the others is silence there: nobody is sent to it, and behind the last one left it is over.
 */
export function waysWithin(sheet: Sheet, from: number, page: Sheet): Pick<Sheet, 'ways'> {
  if (!sheet.ways) return {};
  const { bars } = page;
  const last = bars.length - 1;
  const idOf = (b: number) => bars[Math.min(last, Math.max(0, b - from))]!.id;
  const ways = placesOf(sheet).map(({ behind, again, on }) => ({
    behind: behind === null || behind < from ? null : idOf(behind),
    ...(again && again[1] >= from && again[0] <= from + last
      ? { again: [idOf(again[0]), idOf(again[1])] as const }
      : {}),
    ...(on === undefined ? {} : { on: on === null || on > from + last ? null : idOf(on) }),
  }));
  const order = orderOf(sheet).flatMap((b) => (bars[b - from] ? [b - from] : []));
  if (orderOf({ ...page, ways }).join() === order.join()) return { ways };
  // Where it is over before the first of them would come once more, they say it passage by passage.
  const passages: [number, number][] = [];
  for (const b of order) {
    if (passages.at(-1)?.[1] === b - 1) passages.at(-1)![1] = b;
    else passages.push([b, b]);
  }
  return {
    ways: passages.map(([a, b], i) => ({
      behind: null,
      again: [bars[a]!.id, bars[b]!.id],
      ...(i === passages.length - 1 ? { on: null } : {}),
    })),
  };
}

const LINE = /^% reprise-ways (\[.*\])[ \t]*$/m;

/**
 * The line of a text that says them: behind which bar, from which to which, and where it goes on, -1
 * for nowhere. It is empty where a page has such words and they say no more than what comes anyway.
 */
export function waysLine(sheet: Sheet): string | null {
  if (!sheet.ways) return null;
  const all = placesOf(sheet).map(({ behind, again, on }) => [
    behind,
    ...(again ?? [null, null]),
    on === null ? -1 : (on ?? null),
  ]);
  return `% reprise-ways ${JSON.stringify(all)}`;
}

/** What a text says of them. Nothing where it has no such line, or one that is not what it should be. */
export function waysIn(abc: string): Way[] | undefined {
  const found = LINE.exec(abc);
  if (!found) return undefined;
  const isPlace = (one: unknown): one is number => Number.isInteger(one) && (one as number) >= 0;
  try {
    return (JSON.parse(found[1]!) as unknown[]).flatMap((one): Way[] => {
      const [behind, from, to, on] = one as unknown[];
      if (behind !== null && !isPlace(behind)) return [];
      return [
        {
          behind,
          ...(isPlace(from) && isPlace(to) && from <= to ? { again: [from, to] as const } : {}),
          ...(on === -1 ? { on: null } : isPlace(on) ? { on } : {}),
        },
      ];
    });
  } catch {
    return undefined;
  }
}
