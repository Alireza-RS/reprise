// How long the chords of a chord sheet last. The sheet says on which word a
// chord comes, and hardly ever for how long. But where the second is known at
// which each line is sung, most of it can be worked out. Three things help:
//
//   The lines of a song are a few whole bars long, mostly two or four. So there
//   is one length of a bar with which the times between them come out even.
//
//   Most chords begin with a bar, many in its middle, few elsewhere.
//
//   Lines with the same chords are equally long, whatever is sung over them.
//
// How often each of these is so was counted on the 742 charts of the hits. What
// comes out is a proposal: whoever hears it otherwise can say so, line by line.

import { secondAt, type SungWord } from '../lyrics/align';
import type { Meter } from '../score/sheet';
import { barLong, beatOf } from './chart';
import type { SheetLine } from './sheet';

/** When a line is sung, in seconds on the record. */
export interface When {
  /** Where its first bar begins. */
  from: number | null;
  /** Where each of its chords is struck, as far as the words tell. */
  chords: readonly (number | null)[];
}

export interface LineLength {
  /** Whole bars. */
  bars: number;
  /** Where each of its chords begins, in beats from the beginning of the line. */
  begins: readonly number[];
}

/** How many of a hundred lines are so many bars long. */
const LINES: readonly number[] = [0, 5, 38, 3, 45, 1.2, 2, 0.5, 4, 0.1, 0.2, 0.1, 0.4];
const RARE = 0.05;
/** How many of a hundred chords last so many bars. */
const CHORDS: readonly (readonly [number, number])[] = [
  ...([[0.25, 9] as const, [0.5, 33] as const, [0.75, 2.5] as const, [1, 36] as const] as const),
  ...([[1.5, 1.5] as const, [2, 13] as const, [3, 1] as const, [4, 2] as const] as const),
];

const often = (bars: number) => LINES[bars] ?? RARE;

// ---- when ---------------------------------------------------------------------------------

/** Words that are sung up to so long before the first chord lead into the line: "And | on the first beat". */
const LEAD_IN = 0.9;
/** A chord that stands before the first word is struck about so long before it. */
const BEFORE = 0.7;

/** What the words that were found in a text with seconds say about a line of the sheet. */
export function whenOf({ words, chords }: SheetLine, sung: readonly SungWord[]): When {
  const begun = secondAt(sung, 0);
  if (begun === null) return { from: null, chords: chords.map(() => null) };
  const seconds = chords.map(({ at }) =>
    at < 0 ? begun - BEFORE : at > words.length ? null : secondAt(sung, at),
  );
  const first = seconds[0] ?? null;
  // Where the first chord comes much later, the one from the line before still sounds.
  return {
    from: first !== null && first - begun <= LEAD_IN ? first : begun,
    chords: seconds,
  };
}

// ---- the length of a bar ------------------------------------------------------------------

/** The times between lines are off by about so much, in seconds: nobody sings like a clock. */
const LOOSE = 0.3;
/** How likely it is that something which lasts so long is some number of bars long. As a logarithm. */
function fits(long: number, bar: number, shares: readonly (readonly [number, number])[]): number {
  let sum = 0;
  for (const [bars, share] of shares) {
    const off = (long - bars * bar) / LOOSE;
    if (Math.abs(off) < 5) sum += share * Math.exp((-off * off) / 2);
  }
  return Math.log(sum / LOOSE + 0.8);
}
const LINE_SHARES = LINES.flatMap((share, bars) => (share >= 1 ? [[bars, share] as const] : []));

/** A bar lasts about two seconds, hardly ever half as long or twice as long. */
const USUAL = 2.01;
const [SHORTEST, LONGEST] = [0.9, 5.6];
/** So few lines say nothing. */
const FEWEST = 5;

/**
 * How long a bar lasts, in seconds, so that the lines and chords of a song come out as whole numbers of
 * bars, or halves. Null where too little is known.
 */
export function barFrom(whens: readonly When[]): number | null {
  const lines: number[] = [];
  const chords: number[] = [];
  let last: number | null = null;
  whens.forEach((when, i) => {
    const before = whens[i - 1]?.from ?? null;
    if (when.from !== null && before !== null && when.from > before) lines.push(when.from - before);
    for (const second of when.chords) {
      if (second !== null && last !== null && second > last) chords.push(second - last);
      last = second;
    }
  });
  if (lines.length < FEWEST) return null;
  const mean = (all: readonly number[], fit: (long: number) => number) =>
    all.reduce((sum, long) => sum + fit(long), 0) / Math.max(1, all.length);
  const worth = (bar: number) =>
    Math.min(40, lines.length) *
      (mean(lines, (long) => fits(long, bar, LINE_SHARES)) +
        0.65 * mean(chords, (long) => fits(long, bar, CHORDS))) -
    42 * Math.log(bar / USUAL) ** 2;

  let best = { bar: USUAL, worth: -Infinity };
  const look = (from: number, to: number, step: number) => {
    for (let bar = from; bar <= to; bar *= step) {
      const its = worth(bar);
      if (its > best.worth) best = { bar, worth: its };
    }
  };
  look(SHORTEST, LONGEST, 1.01);
  look(best.bar / 1.01, best.bar * 1.01, 1.001);
  return best.bar;
}

// ---- how many bars each line has ----------------------------------------------------------

/** How far a line may be from a whole number of bars, in seconds. */
const OFF = 0.4;
const MOST_BARS = 400;
/** No line has more bars than the last of these. */
const SIZES = Array.from({ length: 32 }, (_, i) => i + 1);

/** How many bars a line has that says so itself, by strokes between the bars or by strokes for beats. */
function written({ bars, beats }: SheetLine, count: number): number | null {
  if (bars) return Math.max(1, bars.length);
  if (beats) return Math.max(1, Math.ceil(beats.reduce((sum, one) => sum + one, 0) / count));
  return null;
}

/** What one would take it for that knows nothing but its chords. */
function guessed({ words, chords }: SheetLine): number {
  if (chords.length > 8) return Math.ceil(chords.length / 8) * 4;
  return words !== '' && chords.length < 3 ? 2 : 4;
}

const sameChords = ({ chords }: SheetLine) => chords.map(({ symbol }) => symbol ?? '-').join(' ');

/** How unlikely each number of bars is for a line. */
type Cost = (bars: number) => number;

/**
 * Shares out the bars between two moments that are known among the lines between them, so that each has
 * a number that is likely for it, and all of them together last as long as they should.
 */
function shareOut(costs: readonly Cost[], long: number, bar: number): number[] {
  const most = Math.min(MOST_BARS, Math.ceil(long / bar) + 2);
  /** The least cost with which the lines so far have so many bars together, and what the last one has then. */
  let least: number[] = [0];
  const taken: number[][] = [];
  for (const cost of costs) {
    const own = SIZES.map(cost);
    const next: number[] = new Array<number>(most + 1).fill(Infinity);
    const its: number[] = new Array<number>(most + 1).fill(0);
    least.forEach((before, sum) => {
      if (before === Infinity) return;
      for (const bars of SIZES) {
        if (sum + bars > most) break;
        const all = before + own[bars - 1]!;
        if (all < next[sum + bars]!) [next[sum + bars], its[sum + bars]] = [all, bars];
      }
    });
    least = next;
    taken.push(its);
  }
  let sum = 0;
  let best = Infinity;
  least.forEach((cost, bars) => {
    const all = cost + ((long - bars * bar) / OFF) ** 2 / 2;
    if (all < best) [best, sum] = [all, bars];
  });
  const out: number[] = [];
  for (const its of taken.toReversed()) {
    out.unshift(its[sum]!);
    sum -= its[sum]!;
  }
  return out;
}

function barsOfLines(
  lines: readonly SheetLine[],
  whens: readonly When[],
  bar: number | null,
  count: number,
  said: readonly (LineLength | undefined)[],
): number[] {
  const says = lines.map((line, i) => said[i]?.bars ?? written(line, count));
  if (bar === null) return lines.map((line, i) => says[i] ?? guessed(line));

  const known = whens.flatMap(({ from }, i) => (from === null ? [] : [i]));
  const byChance: Cost = (bars) => -Math.log(often(bars) / 100);
  const gaps = known.slice(0, -1).map((i, k) => {
    const next = known[k + 1]!;
    return { i, next, long: Math.max(bar, whens[next]!.from! - whens[i]!.from!) };
  });

  // Lines with the same chords have the same number of bars, unless the seconds are against it.
  const alike = new Map<string, number[]>();
  for (const { i, next, long } of gaps)
    if (next === i + 1) {
      const name = sameChords(lines[i]!);
      alike.set(name, [...(alike.get(name) ?? []), long]);
    }
  const usual = new Map<string, number>();
  for (const [name, all] of alike) {
    const cost = (bars: number) =>
      byChance(bars) +
      all.reduce((sum, long) => sum + Math.min(4, ((long - bars * bar) / OFF) ** 2 / 2), 0);
    usual.set(
      name,
      SIZES.reduce((best, bars) => (cost(bars) < cost(best) ? bars : best)),
    );
  }
  const all = [...usual.values()];
  /** What most lines of this song have. */
  const common = [...all].sort(
    (a, b) => all.filter((one) => one === b).length - all.filter((one) => one === a).length,
  )[0];
  const likely = (i: number): { bars: number; sure: number } => {
    if (says[i]) return { bars: says[i], sure: 0.98 };
    const same = usual.get(sameChords(lines[i]!));
    if (same) return { bars: same, sure: 0.7 };
    const isSung = lines[i]!.words !== '';
    return { bars: (isSung && common) || guessed(lines[i]!), sure: 0.5 };
  };
  const costs = lines.map((_, i): Cost => {
    const { bars: its, sure } = likely(i);
    return (bars) => -Math.log((1 - sure) * (often(bars) / 100) + (bars === its ? sure : 0));
  });

  const out = lines.map((_, i) => likely(i).bars);
  for (const { i, next, long } of gaps)
    shareOut(costs.slice(i, next), long, bar).forEach((bars, k) => (out[i + k] = bars));
  return out;
}

// ---- where in the line its chords begin ---------------------------------------------------

/** A chord is meant to come where its word is, give or take so many seconds. */
const NEAR = 0.45;
/** Without any seconds it stands in the line about where it comes, give or take so many bars. */
const ROUGHLY = 0.4;
/** Nobody knows how fast the words of a line follow each other: the later, the less sure. As a share of the way. */
const SPREAD = 0.18;
/** The words of a line fill about so much of it. */
const FILLED = 0.76;

/** Where a chord should come, in bars from the beginning of its line, give or take. */
interface Wanted {
  at: number;
  off: number;
}

/** Where the chords of a line begin that says so itself. In beats. */
function writtenBegins({ bars, beats }: SheetLine, count: number): number[] | null {
  if (bars) {
    const out: number[] = [];
    bars.forEach((shares, i) =>
      shares.forEach((chord, k) => {
        if (chord !== null) out[chord] = i * count + startOf(k, shares.length, count);
      }),
    );
    return out;
  }
  let beat = 0;
  return beats && beats.map((long) => (beat += long) - long);
}

/** Where a share of a bar begins, in beats. Three chords in a bar of four: the first has two of them. */
function startOf(share: number, shares: number, count: number): number {
  if (shares === 3 && count === 4) return share === 0 ? 0 : share + 1;
  return (share * count) / shares;
}

function wantedIn(
  { chords, words }: SheetLine,
  when: When,
  bars: number,
  bar: number | null,
): (Wanted | null)[] {
  return chords.map(({ at }, i) => {
    const second = when.chords[i] ?? null;
    if (second !== null && when.from !== null && bar !== null) {
      const place = (second - when.from) / bar;
      return { at: place, off: Math.hypot(NEAR / bar, SPREAD * place) };
    }
    if (words === '' || at > words.length) return null;
    const place = (Math.max(0, at) / words.length) * bars * FILLED;
    return { at: place, off: Math.hypot(ROUGHLY, SPREAD * place) };
  });
}

/** What several lines with the same chords say together: the one in the middle, and surer the more they are. */
function together(all: readonly (Wanted | null)[][]): (Wanted | null)[] {
  return all[0]!.map((_, i) => {
    const its = all.flatMap((line) => line[i] ?? []).sort((a, b) => a.at - b.at);
    const middle = its[Math.floor(its.length / 2)];
    return middle ? { at: middle.at, off: middle.off / Math.sqrt(Math.min(4, its.length)) } : null;
  });
}

/** A chord that lasts longer than this many bars is not looked for: the last one of a line may. */
const LONGEST_CHORD = 8;

/** Puts each chord on a beat: near where it is wanted, and so that it comes and lasts as chords mostly do. */
function settle(wanted: readonly (Wanted | null)[], bars: number, count: number): number[] {
  const last = wanted.length - 1;
  const places = bars * count;
  // More chords than beats: they share the line evenly.
  if (wanted.length > places) return wanted.map((_, i) => (i * places) / wanted.length);

  const isLate = (wanted[0]?.at ?? 0) > 0.4;
  const where = Array.from(
    { length: count },
    (_, beat) => -Math.log(beat === 0 ? 0.71 : beat * 2 === count ? 0.21 : 0.04),
  );
  const lasting = Array.from(
    { length: places + 1 },
    (_, beats) => -Math.log((CHORDS.find(([its]) => its * count === beats)?.[1] ?? 0.2) / 100),
  );
  const cost = (i: number, place: number) => {
    const its = wanted[i];
    return where[place % count]! + (its ? ((place / count - its.at) / its.off) ** 2 / 2 : 0);
  };

  // From the last chord to the first: the least cost of all that follow, for each place of the chord.
  let after = Array.from(
    { length: places },
    (_, place) => cost(last, place) + lasting[places - place]!,
  );
  const next: number[][] = [];
  for (let i = last - 1; i >= 0; i -= 1) {
    const least = new Array<number>(places).fill(Infinity);
    const its = new Array<number>(places).fill(-1);
    for (let place = 0; place < places; place += 1) {
      const end = Math.min(places - 1, place + LONGEST_CHORD * count);
      for (let to = place + 1; to <= end; to += 1) {
        const all = lasting[to - place]! + after[to]!;
        if (all < least[place]!) {
          least[place] = all;
          its[place] = to;
        }
      }
      least[place]! += cost(i, place);
    }
    after = least;
    next[i] = its;
  }
  let place = isLate ? after.indexOf(Math.min(...after)) : 0;
  return wanted.map((_, i) => {
    const here = place;
    place = next[i]?.[place] ?? -1;
    return here;
  });
}

// ---- all of it ----------------------------------------------------------------------------

/**
 * How long every line is and where its chords begin. `bar` is how long a bar lasts, in seconds, where
 * that is known. `said` is what somebody has said about some of the lines: that counts before all else.
 */
export function lengthsOf(
  lines: readonly SheetLine[],
  whens: readonly When[],
  meter: Meter,
  bar: number | null,
  said: readonly (LineLength | undefined)[] = [],
): LineLength[] {
  const count = Math.max(1, Math.round(barLong(meter) / beatOf(meter)));
  const bars = barsOfLines(lines, whens, bar, count, said);
  // Lines with the same chords and as many bars go the same way.
  const alike = new Map<string, number[]>();
  lines.forEach((line, i) => {
    const name = `${bars[i]} ${sameChords(line)}`;
    alike.set(name, [...(alike.get(name) ?? []), i]);
  });
  const out = lines.map((line, i) => ({
    bars: bars[i]!,
    begins: said[i]?.begins ?? writtenBegins(line, count),
  }));
  for (const its of alike.values()) {
    const free = its.filter((i) => out[i]!.begins === null);
    if (free.length === 0) continue;
    const wanted = together(free.map((i) => wantedIn(lines[i]!, whens[i]!, bars[i]!, bar)));
    const begins = wanted.length > 0 ? settle(wanted, bars[its[0]!]!, count) : [];
    for (const i of free) out[i]!.begins = begins;
  }
  return out.map(({ bars: its, begins }) => ({ bars: its, begins: begins ?? [] }));
}
