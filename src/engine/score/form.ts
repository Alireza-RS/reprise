// The form of a long piece: where its sections begin, and which of them come back.
//
// A song of six minutes is not one thing to learn, and it is not a hundred and
// thirty bars either. It is verses, choruses and bridges, and most of them come
// back. Where one of them begins shows in two ways. The page says so itself, with
// a double line or a repeat. And the notes say so: where a stretch of bars that was
// there before begins again, something begins.

import type { Score } from './score';

/** So many bars are one section at most, and so many notes: more than a minute and a half, one by one, is no exercise any more. */
export const SECTION_BARS = 16;
export const SECTION_NOTES = 64;

export interface Form {
  /**
   * The bars that the sections begin with. What stands before the first of them, a pickup or a bar
   * with nothing but the first few notes in it, leads in to it and is none of its own.
   */
  sections: number[];
  /** The bars that the smallest pieces begin with. Every section begins with one. */
  cuts: number[];
}

/** One bar, as far as the form of a piece is concerned. */
interface Bar {
  number: number;
  /** Equal for bars with the same notes. */
  sign: number;
  notes: number;
  /** How plainly something begins here, by what stands on the page: 0 to 1. Below that nothing does. */
  begins: number;
}

/** What the page says about the beginning of a section, from not at all to certainly. */
const SAID = { repeat: 1, double: 1, meter: 0.6, silence: 0.6 } as const;

function barsOf(score: Score): Bar[] {
  const signs = new Map<string, number>();
  const full = score.bars.filter((bar) => bar.number > 0);
  const inBar = new Map<number, typeof score.melody>();
  for (const note of score.melody) inBar.set(note.bar, [...(inBar.get(note.bar) ?? []), note]);
  return full.map((bar, i) => {
    const notes = inBar.get(bar.number) ?? [];
    const text = notes
      // How long a last note is held on into the next bar says nothing about this one.
      .map((n) => `${n.tickInBar}:${Math.min(n.durTicks, bar.lengthTicks - n.tickInBar)}:${n.midi}`)
      .join(' ');
    const sign = signs.get(text) ?? signs.size;
    signs.set(text, sign);
    const before = full[i - 1];
    const isSilent = (inBar.get(before?.number ?? 0) ?? []).length === 0;
    /** The second ending goes on from the first: both are the end of one section. */
    const isOtherEnding = !!before?.endings && !!bar.endings;
    const begins = !before
      ? 1
      : isOtherEnding
        ? -1
        : Math.max(
            bar.startRepeat || (before.endRepeat && !bar.endings) ? SAID.repeat : 0,
            before.endings && !bar.endings ? SAID.repeat : 0,
            before.double ? SAID.double : 0,
            before.nominalTicks !== bar.nominalTicks ? SAID.meter : 0,
            isSilent && notes.length > 0 ? SAID.silence : 0,
          );
    return { number: bar.number, sign, notes: notes.length, begins };
  });
}

/** From how many bars on something that comes back is a sign of the form, and when it is as good as a sign on the page. */
const COMES_BACK = { from: 3, surely: 8 } as const;
/** Where it ends something else begins, but it may also end a bar early, on another last note. */
const ENDS = 0.7;

/** How plainly a stretch that is there twice begins at each bar, or has just ended: 0 to 1. */
function comesBack(bars: readonly Bar[]): number[] {
  const n = bars.length;
  const out = Array<number>(n + 1).fill(0);
  const note = (at: number, how: number) => (out[at] = Math.max(out[at]!, how));
  // How far two places in the piece go on alike.
  for (let apart = COMES_BACK.from; apart < n; apart += 1) {
    let alike = 0;
    for (let b = n - 1 - apart; b >= -1; b -= 1) {
      if (b >= 0 && bars[b]!.sign === bars[b + apart]!.sign) {
        alike += 1;
        continue;
      }
      const from = b + 1;
      const to = from + alike;
      const length = Math.min(alike, apart);
      alike = 0;
      if (length < COMES_BACK.from) continue;
      // The same bar over and over, or rests, begin nothing.
      if (new Set(bars.slice(from, from + length).map(({ sign }) => sign)).size < 3) continue;
      const how = Math.min(1, length / COMES_BACK.surely);
      for (const at of [from, from + apart]) note(at, how);
      for (const at of [to, to + apart]) note(at, how * ENDS);
    }
  }
  return out;
}

/** Less than no sign at all: a section begins in the middle of rests only where there are too many of them for one. */
const IN_SILENCE = -0.5;

/** What it costs to make a section of some bars. The form of a piece is the division that costs least. */
export const COST = {
  /** Each section, so that there are not too many. */
  each: 1,
  /** A beginning where nothing says that there is one. */
  noSign: 0.8,
  /**
   * A plain sign of a beginning in the middle of a section, and what counts as a plain one. Within
   * so many bars of either end it counts only as far as it is plainer than the sign there: the
   * first or the last bar of a section is often a little different each time, and then what comes
   * back seems to begin a bar later than it does.
   */
  ignored: 1,
  plain: 0.65,
  near: 3,
  /** A length that is not so many times four bars, or not even an even number. */
  notFour: 0.35,
  odd: 0.6,
  /** Eight bars are what most songs are made of. Shorter and longer ones cost more. */
  veryShort: 1.2,
  four: 0.4,
  twelve: 1,
  sixteen: 2,
  /** Each bar that has to be learned. What comes back is learned once, where it is cut in the same way. */
  learn: 0.4,
};

/** What a section costs by how long it is. */
function lengthCost(length: number): number {
  const grid = length % 4 === 0 ? 0 : length % 2 === 0 ? COST.notFour : COST.odd;
  if (length < 4) return COST.each + grid + COST.veryShort;
  if (length < 7) return COST.each + grid + COST.four;
  if (length < 10) return COST.each + grid;
  return COST.each + grid + (length < 14 ? COST.twelve : COST.sixteen);
}

/** The sections of a piece, as places in the list of its bars. */
function divide(bars: readonly Bar[], leafBars: number): number[] {
  const n = bars.length;
  const back = comesBack(bars);
  const begins = bars.map((bar, i) => (bar.begins < 0 ? -1 : Math.max(bar.begins, back[i]!)));
  // A section begins with its first notes. What seems to begin with bars in which nothing is played
  // yet begins after them, for they belong to what came before.
  for (let at = 1; at < n; at += 1)
    if (bars[at]!.notes === 0) {
      if (at + 1 < n && begins[at + 1]! >= 0)
        begins[at + 1] = Math.max(begins[at]!, begins[at + 1]!);
      begins[at] = IN_SILENCE;
    }
  /** How plainly something begins at a place. The end of the piece is as plain as anything. */
  const signAt = (at: number) => begins[at] ?? 1;
  const notes = [0];
  /** Where the last bar with notes in it ends, before each place. */
  const played = [0];
  bars.forEach((bar, i) => {
    notes.push(notes[i]! + bar.notes);
    played.push(bar.notes > 0 ? i + 1 : played[i]!);
  });

  /** How many bars of a stretch there are to play: those up to its last note. */
  const toPlay = (start: number, to: number) => Math.max(0, played[to]! - start);

  /** What a section costs by where it lies, whatever is learned in it. */
  const shapeCost = (start: number, to: number) => {
    let ignored = 0;
    for (let at = start + 1; at < to; at += 1) {
      const sign = signAt(at);
      if (sign < COST.plain) continue;
      const near = Math.max(
        at - start <= COST.near ? signAt(start) : 0,
        to - at <= COST.near ? signAt(to) : 0,
      );
      ignored += Math.max(0, sign - near);
    }
    // Eight bars with four of rest after them are as good as eight.
    const long = toPlay(start, to);
    const cost = long === 0 ? COST.each : Math.min(lengthCost(to - start), lengthCost(long));
    return cost + COST.noSign * (1 - signAt(start)) + COST.ignored * ignored;
  };

  // Pieces with the same notes have the same number.
  const numbers = new Map<string, number>();
  const known = new Map<number, number>();
  const nameOf = (at: number, long: number) => {
    const key = at * 64 + long;
    let number = known.get(key);
    if (number === undefined) {
      const name = bars
        .slice(at, at + toPlay(at, at + long))
        .map(({ sign }) => sign)
        .join(' ');
      number = numbers.get(name) ?? numbers.size;
      numbers.set(name, number);
      known.set(key, number);
    }
    return number;
  };
  numbers.set('', 0);

  const pieces = (starts: readonly number[]) =>
    starts.flatMap((start, i) =>
      piecesOf((starts[i + 1] ?? n) - start, leafBars).map(([at, long]) => ({
        at: start + at,
        long,
        name: nameOf(start + at, long),
      })),
    );
  const price = (starts: readonly number[]) => {
    const seen = new Set([0]);
    let cost = 0;
    starts.forEach((start, i) => (cost += shapeCost(start, starts[i + 1] ?? n)));
    for (const { name, at, long } of pieces(starts)) {
      if (!seen.has(name)) cost += COST.learn * toPlay(at, at + long);
      seen.add(name);
    }
    return cost;
  };

  /** The division that costs least, if it costs so much to learn a piece of so many bars from some place on. */
  const cheapest = (learning: (at: number, long: number) => number): number[] => {
    const least = [0, ...Array<number>(n).fill(Infinity)];
    const from = Array<number>(n + 1).fill(0);
    for (let to = 1; to <= n; to += 1)
      for (let start = to - 1; start >= Math.max(0, to - SECTION_BARS); start -= 1) {
        if (notes[to]! - notes[start]! > SECTION_NOTES && to - start > 4) break;
        let cost = least[start]! + shapeCost(start, to);
        for (const [at, long] of piecesOf(to - start, leafBars)) cost += learning(start + at, long);
        if (cost < least[to]!) [least[to], from[to]] = [cost, start];
      }
    const starts: number[] = [];
    for (let to = n; to > 0; to = from[to]!) starts.unshift(from[to]!);
    return starts;
  };

  // What comes back is learned once, but only where it is cut in the same way each time. So a
  // division is made better step by step: a piece costs nothing where the last division has the
  // same one somewhere else. That is done twice, beginning with what the signs say by themselves
  // and with eight bars each, and the better one of the two is taken.
  const everyEight = Array.from({ length: Math.ceil(n / 8) }, (_, i) => i * 8);
  let best = { starts: everyEight, cost: Infinity };
  for (let starts of [cheapest(() => 0), everyEight])
    for (let round = 0, last = Infinity; round < 8; round += 1) {
      const cost = price(starts);
      if (cost < best.cost) best = { starts, cost };
      if (cost >= last) break;
      last = cost;
      const places = new Map<number, number[]>();
      for (const { name, at } of pieces(starts))
        places.set(name, [...(places.get(name) ?? []), at]);
      starts = cheapest((at, long) => {
        const name = nameOf(at, long);
        const isElsewhere = places.get(name)?.some((other) => Math.abs(other - at) >= long);
        return name === 0 || isElsewhere ? 0 : COST.learn * toPlay(at, at + long);
      });
    }
  return best.starts;
}

/** Where the smallest pieces of a section begin, and how long they are. A bar that is left over at its end belongs to the last one. */
function piecesOf(length: number, leafBars: number): [at: number, long: number][] {
  const count = Math.max(1, Math.floor(length / leafBars));
  return Array.from({ length: count }, (_, k) => [
    k * leafBars,
    k === count - 1 ? length - k * leafBars : leafBars,
  ]);
}

/** The form of a piece, whose smallest pieces are to have so many bars. */
export function formOf(score: Score, leafBars: number): Form {
  const bars = barsOf(score);
  const starts = divide(bars, leafBars);
  const cuts = starts.flatMap((start, i) =>
    piecesOf((starts[i + 1] ?? bars.length) - start, leafBars).map(([at]) => start + at),
  );
  const numbers = (places: number[]) => places.map((place) => bars[place]!.number);
  // One bar before everything else is a way in.
  if (starts[1] === 1) for (const list of [starts, cuts]) list.shift();
  return { sections: numbers(starts), cuts: numbers(cuts) };
}

/** A section by its name: the first is A, and one that comes back has the same letter again. */
export interface Named {
  /** Null where nothing is played, as in the piano's bars between two verses of a song. */
  letter: string | null;
  /** It is the same as an earlier one but for a few notes. */
  isVaried: boolean;
}

/** So much of a section has to be there again for it to have the same letter. */
const ALIKE = 0.5;

/** The names of the sections that begin with these bars. */
export function lettersOf(score: Score, sections: readonly number[]): Named[] {
  const bars = barsOf(score);
  const at = (number: number) => bars.findIndex((bar) => bar.number >= number);
  const its = sections.map((from, i) => {
    const next = sections[i + 1];
    const own = bars.slice(at(from), next === undefined ? undefined : at(next));
    // Rests at the end make no other section of it.
    return own.slice(0, own.findLastIndex(({ notes }) => notes > 0) + 1);
  });
  const letters: { its: Bar[]; letter: string }[] = [];
  return its.map((own) => {
    if (own.length === 0) return { letter: null, isVaried: false };
    let best: { letter: string; alike: number; isSame: boolean } | null = null;
    for (const { its: other, letter } of letters) {
      const alike = own.filter(({ sign, notes }, i) => notes > 0 && other[i]?.sign === sign).length;
      const full = Math.max(...[own, other].map((bars) => bars.filter((b) => b.notes > 0).length));
      if (alike / full < ALIKE || alike / full <= (best?.alike ?? 0)) continue;
      best = { letter, alike: alike / full, isSame: alike === full };
    }
    if (best) return { letter: best.letter, isVaried: !best.isSame };
    const letter = letterAt(letters.length);
    letters.push({ its: own, letter });
    return { letter, isVaried: false };
  });
}

/** A, B, C ... Z, and then AA, AB: as the columns of a table are called. */
function letterAt(index: number): string {
  const letter = String.fromCharCode(65 + (index % 26));
  return index < 26 ? letter : letterAt(Math.floor(index / 26) - 1) + letter;
}
