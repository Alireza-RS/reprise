// How hard the keys of a file are struck says how loud its page is meant.
// LilyPond, which nearly all free files are made with, gives every letter a
// strength of its own and moves evenly from one to the next under a wedge. So
// the signs that somebody typed can be read back, and the page has them again.
// Other files only have what a hand did, or a program: there the middle stroke
// of each bar is taken, and a letter changes when it really changes.

import {
  FADES,
  GROWS,
  isLetter,
  levelAt,
  LETTERS_OF_LOUDNESS,
  lineOf,
  SUDDEN,
  type LoudLetter,
} from '../score/loudness';
import { HAIR } from '../score/ticks';

export interface Strike {
  start: number;
  end: number;
  /** From 1 to 127. */
  force?: number;
}

/** What is said at each place, in ticks, by the names that ABC writing has for it. In the order of the places. */
export type Said = Map<number, string[]>;

/** LilyPond's letters, as shares of the strongest stroke, and what the app makes of them. */
const VOLUMES: readonly (readonly [number, LoudLetter])[] = [
  [0.25, 'pppp'],
  [0.34, 'pppp'],
  [0.42, 'ppp'],
  [0.49, 'pp'],
  [0.55, 'p'],
  [0.61, 'mp'],
  [0.68, 'mf'],
  [0.75, 'f'],
  [0.8, 'ff'],
  [0.85, 'fff'],
  [0.92, 'ffff'],
  [0.95, 'ffff'],
];
/** What it takes where nothing has been said yet, and for a single stroke that stands out ("sf"). */
const UNSAID = 90 / 127;
const MOST = 1;
type Range = readonly [number, number];
const FULL: Range = [0, 1];
/** Some instruments are kept within a range, so that they do not drown the others: by their number in General MIDI's list. */
const RANGES: ReadonlyMap<number, Range> = new Map<number, Range>([
  [40, [0.2, 1]],
  [41, [0.1, 0.7]],
  [42, [0.2, 0.8]],
  [43, [0.2, 0.8]],
  [47, [0.2, 0.9]],
  [56, [0.1, 0.8]],
  [60, [0.1, 0.7]],
  [68, [0, 0.7]],
  [70, [0, 0.6]],
  [71, [0, 0.7]],
  [73, [0, 0.7]],
]);
/** And some typists choose a range themselves, to hold one part back behind another. It has round numbers. */
const CHOSEN: readonly Range[] = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((low) =>
  [2, 3, 4, 5, 6, 7, 8, 9, 10]
    .filter((high) => high >= low + 2)
    .map((high): Range => [low / 10, high / 10]),
);
/** Hardly anybody types these. Where a part seems to be full of them it was read in a wrong range. */
const RARE: ReadonlySet<Meaning> = new Set<Meaning>(['pppp', 'ppp', 'fff', 'ffff']);
/** What a sign over a note adds to its stroke: an accent, or a roof. */
const ACCENTS: Readonly<Record<number, string>> = { 20: 'accent', 40: 'marcato' };
/** And a dot or a small wedge, which make it short as well. Where two players share a staff both of theirs count. */
const SHORT = [4, 6, 8, 12] as const;

type Meaning = LoudLetter | 'unsaid' | 'most';

interface Stroke {
  at: number;
  force: number;
}

/** Strokes in a row that are equally strong, but for the signs over some of them. */
interface Run {
  force: number;
  /** What that strength stands for, where it is one of LilyPond's. */
  means?: Meaning;
  strokes: Stroke[];
}

interface Moment {
  at: number;
  forces: number[];
  /** Until when something of it sounds. */
  end: number;
  /** It is over long before the next one. */
  isShort?: boolean;
}

/** The moments at which something is struck, each with its strengths. */
function momentsOf(strikes: readonly Strike[]): Moment[] {
  const out: Moment[] = [];
  for (const { start, end, force } of [...strikes].sort((a, b) => a.start - b.start)) {
    if (force === undefined) continue;
    const last = out.at(-1);
    if (last && start - last.at <= HAIR) {
      last.forces.push(force);
      last.end = Math.max(last.end, end);
    } else out.push({ at: start, forces: [force], end });
  }
  out.forEach((one, i) => {
    one.isShort = (out[i + 1]?.at ?? Infinity) - one.at > 1.9 * (one.end - one.at);
  });
  return out;
}

function runsOf(moments: readonly Moment[], meanings: ReadonlyMap<number, Meaning>): Run[] {
  const runs: Run[] = [];
  const forceOf = (meaning: Meaning) => [...meanings].find(([, means]) => means === meaning)?.[0];
  const [unsaid, most, ff] = [forceOf('unsaid'), forceOf('most'), forceOf('ff')];
  /** Whether a strength is that of a run, with a sign over the note or without. */
  const isOf = ({ force: base, means }: Run, force: number, isShort = false) => {
    // (The strongest of all is a sign of its own, and seldom one that was strong already with an accent.)
    if (force === base || (force === most && means !== 'most')) return force === base;
    const more = force - base;
    return more in ACCENTS || (isShort && SHORT.some((one) => one === more));
  };
  for (const { at, forces, isShort } of moments) {
    // Two voices of one staff may differ, and of the second one mostly nothing is said.
    const said = forces.filter((force) => force !== unsaid);
    const some = said.length > 0 ? said : forces;
    let run = runs.at(-1);
    const same = run && some.find((one) => isOf(run!, one, isShort));
    if (!run || same === undefined) {
      const force = Math.min(...some);
      // A short stroke that is as strong as fff is mostly one of ff with a dot over it.
      const isDotted = isShort && ff !== undefined && SHORT.some((more) => force === ff + more);
      const plain = isDotted ? ff : force;
      // The one before began with a dot, and this is the same strength without it.
      if (
        run &&
        !run.means &&
        meanings.has(plain) &&
        isOf({ ...run, force: plain }, run.force, true)
      )
        run.force = plain;
      else {
        run = { force: plain, strokes: [] };
        runs.push(run);
      }
    }
    run.strokes.push({ at, force: same ?? run.force });
    const means = meanings.get(run.force);
    if (means) run.means = means;
  }
  for (const run of runs) {
    if (run.means || run.strokes.length < 2) continue;
    // Short notes throughout: every stroke has its dot.
    const plain = SHORT.map((more) => run.force - more).find((force) => meanings.has(force));
    if (plain !== undefined) Object.assign(run, { force: plain, means: meanings.get(plain) });
  }
  // On its way from one letter to another a wedge passes others that nobody has typed.
  const isOnTheWay = (r: number): boolean => {
    const [before, run, after] = [runs[r - 1], runs[r]!, runs[r + 1]];
    if (!before || !after || run.strokes.length > 3) return false;
    const [up, on] = [run.force - before.force, after.force - run.force];
    return (
      up * on > 0 && Math.abs(up) <= 12 && Math.abs(on) <= 12 && !(before.means && after.means)
    );
  };
  for (const r of runs.keys()) if (runs[r]!.means && isOnTheWay(r)) delete runs[r]!.means;
  return runs;
}

/** So much has to change for it to be a wedge, in steps of strength. */
const WEDGE = 6;

/** What each strength stands for, in a range. */
function meaningsIn([low, high]: Range): ReadonlyMap<number, Meaning> {
  const strength = (share: number) => Math.trunc(127 * (low + (high - low) * share));
  return new Map<number, Meaning>([
    [strength(UNSAID), 'unsaid'],
    [strength(MOST), 'most'],
    ...VOLUMES.map(([share, letter]) => [strength(share), letter] as const),
  ]);
}

/** The signs behind the strokes of a part that LilyPond has written, or null where they are not of its making. */
function asTyped(strikes: readonly Strike[], program = 0): Said | null {
  const moments = momentsOf(strikes);
  /** The range of these in which most strokes have a likely meaning, and how large a share they are. */
  const bestOf = (ranges: readonly Range[]) =>
    ranges
      .map((range) => {
        const meanings = meaningsIn(range);
        const likely = moments.filter(({ forces }) => {
          const force = forces.find((one) => meanings.has(one));
          return force !== undefined && !RARE.has(meanings.get(force)!);
        });
        return { meanings, share: likely.length / moments.length };
      })
      .reduce((a, b) => (b.share > a.share ? b : a));
  // Whether an instrument is kept within its range depends on how its part was typed.
  let { meanings, share } = bestOf([RANGES.get(program) ?? FULL, FULL]);
  if (share < 0.5) {
    ({ meanings, share } = bestOf(CHOSEN));
    if (share < 0.7) return null;
  }
  const runs = runsOf(moments, meanings);

  const said: Said = new Map();
  /** Where letters stand at the end of a wedge, and which ones stand somewhere by themselves. */
  const behindWedges: { at: number; means: Meaning }[] = [];
  const alone = new Set<Meaning>();
  const say = (at: number, name: string) => {
    const here = said.get(at) ?? [];
    if (!here.includes(name)) said.set(at, [...here, name]);
  };
  let letter: LoudLetter | undefined;
  /** What was struck since the last letter with a strength on the way to another. */
  let way: Stroke[] = [];
  /** After a stroke that stands out the strength is no measure until the next letter. */
  let isLost = false;
  /** Wedges for those, up to the stroke that they lead to. */
  const closeWay = (to?: Stroke): boolean => {
    const line: Stroke[] = to ? [...way, to] : way;
    const isMoving = way.length > 1;
    way = [];
    if (!isMoving) return false;
    let from = 0;
    let hasWedge = false;
    while (from < line.length - 1) {
      // As far as it goes on in one direction. A dot over a note is no turn.
      let far = from;
      let sign = 0;
      for (let i = from + 1; i < line.length; i += 1) {
        const change = line[i]!.force - line[far]!.force;
        if (sign === 0 && Math.abs(line[i]!.force - line[from]!.force) >= WEDGE)
          sign = Math.sign(line[i]!.force - line[from]!.force);
        if (change * (sign || Math.sign(change)) > 0) far = i;
        else if (sign !== 0 && Math.abs(change) >= WEDGE) break;
      }
      if (sign === 0) break;
      const [begins, ends] = sign > 0 ? GROWS : FADES;
      // It begins with the last stroke that is as strong as the first.
      const { force } = line[from]!;
      const first = line.findLastIndex((one: Stroke, i: number) => i < far && one.force === force);
      say(line[Math.max(from, first)]!.at, begins);
      say(line[far]!.at, ends);
      hasWedge = true;
      from = far;
    }
    return hasWedge;
  };

  for (const { force, means, strokes } of runs) {
    const [first] = strokes;
    const last = { at: strokes.at(-1)!.at, force };
    if (!means) {
      if (!isLost) way.push({ at: first!.at, force }, ...(strokes.length > 1 ? [last] : []));
      continue;
    }
    if (means === 'unsaid') {
      closeWay();
      way = [last];
      continue;
    }
    if (means === 'most') {
      closeWay({ at: first!.at, force });
      say(first!.at, SUDDEN);
      isLost = true;
      continue;
    }
    isLost = false;
    const isBehind = closeWay({ at: first!.at, force });
    if (isBehind || means !== letter) {
      say(first!.at, means);
      if (isBehind) behindWedges.push({ at: first!.at, means });
      else alone.add(means);
    }
    letter = means;
    way = [last];
    for (const stroke of strokes) {
      const accent = ACCENTS[stroke.force - force];
      if (accent) say(stroke.at, accent);
    }
  }
  closeWay();
  // Where nobody has typed a letter behind a wedge it ends somewhere, and by chance that may be the
  // strength of a letter. So one that is rare anyway and never stands by itself is none.
  for (const { at, means } of behindWedges)
    if (RARE.has(means) && !alone.has(means))
      said.set(
        at,
        said.get(at)!.filter((name) => name !== means),
      );
  return said;
}

const middle = (some: readonly number[]) => [...some].sort((a, b) => a - b)[some.length >> 1]!;

/** So much louder or softer it has to be for another letter, in decibels, and for so many bars. */
const REALLY = 3;

/**
 * The letters for a part that somebody has played, or a program. They are measured against its own
 * ordinary stroke: that one part is always struck harder than another is no sign on a page.
 */
function asStruck(
  strikes: readonly Strike[],
  bars: readonly { start: number; length: number }[],
): Said {
  const moments = momentsOf(strikes);
  if (moments.length === 0) return new Map();
  const usual = middle(moments.flatMap(({ forces }) => forces));
  const played = bars.flatMap(({ start, length }) => {
    const here = moments.filter(({ at }) => at >= start - HAIR && at < start + length - HAIR);
    if (here.length === 0) return [];
    const force = middle(here.flatMap(({ forces }) => forces));
    return [{ at: here[0]!.at, level: 40 * Math.log10(force / usual) }];
  });
  const said: Said = new Map();
  let letter: LoudLetter = 'mf';
  played.forEach(({ at, level }, i) => {
    const off = (one: number) => one - LETTERS_OF_LOUDNESS[letter];
    const next = off(played[i + 1]?.level ?? level);
    if (Math.abs(off(level)) < REALLY || next * off(level) <= 0 || Math.abs(next) < REALLY / 2)
      return;
    const all = (Object.entries(LETTERS_OF_LOUDNESS) as [LoudLetter, number][]).filter(
      ([one]) => !RARE.has(one),
    );
    const [nearest] = all.reduce((best, one) =>
      Math.abs(one[1] - level) < Math.abs(best[1] - level) ? one : best,
    );
    if (nearest !== letter) said.set(at, [nearest]);
    letter = nearest;
  });
  return said;
}

/** So much a wedge changes at least, in decibels, that is the same as another. */
const CHANGES = 2;

/**
 * The signs of a piano stand once, between its two staves, and hold for both hands. But a file has
 * them in the strokes of each hand, from the next one on that it strikes. So what the left hand only
 * says after the right one is left out.
 */
export function unlessSaid(left: Said, right: Said): Said {
  const line = lineOf(
    [...right].flatMap(([at, names]) => names.map((name) => ({ at, until: at, name }))),
  );
  const all = [...left].flatMap(([at, names]) => names.map((name) => ({ at, name })));
  const gone = new Set<(typeof all)[number]>();
  all.forEach((sign, i) => {
    const { at, name } = sign;
    if (isLetter(name)) {
      if (Math.abs(levelAt(line, at) - LETTERS_OF_LOUDNESS[name]) < 1) gone.add(sign);
    } else if (name === SUDDEN) {
      if (right.get(at)?.includes(name)) gone.add(sign);
    } else if (name.endsWith('(')) {
      const end = all.slice(i + 1).find((other) => other.name === name.replace('(', ')'));
      const change = end ? levelAt(line, end.at) - levelAt(line, at) : 0;
      if (end && change * (name === GROWS[0] ? 1 : -1) >= CHANGES) gone.add(sign).add(end);
    }
  });
  const out: Said = new Map();
  for (const sign of all)
    if (!gone.has(sign)) out.set(sign.at, [...(out.get(sign.at) ?? []), sign.name]);
  return out;
}

/** So many letters in a part are never too many. */
const FEW = 8;
const lettersIn = (said: Said | null) => [...(said?.values() ?? [])].flat().filter(isLetter).length;

/**
 * The signs for each part of a file, and whether they are only worked out from
 * how hard the keys were struck. A file whose strokes are all alike says
 * nothing. Some typists give the tune one letter and what goes with it on the
 * same staff another, so that it stands out: then the signs are the tune's.
 */
export function signsBehind(
  parts: readonly { notes: readonly Strike[]; tune: readonly Strike[]; program?: number }[],
  bars: readonly { start: number; length: number }[],
): { said: Said[]; isGuess: boolean } {
  const all = parts.flatMap(({ notes }) => notes.flatMap(({ force }) => force ?? []));
  if (new Set(all).size < 2) return { said: parts.map(() => new Map()), isGuess: false };
  let isGuess = false;
  const said = parts.map(({ notes, tune, program }): Said => {
    const typed = asTyped(notes, program);
    const own = tune.length < notes.length ? asTyped(tune, program) : null;
    const best = own && lettersIn(typed) > 2 * lettersIn(own) + 4 ? own : typed;
    // Nobody types a letter into every second bar: this was no letter then, but something else that the typist did.
    if (best && lettersIn(best) <= Math.max(FEW, bars.length / 2)) return best;
    const guessed = asStruck(notes, bars);
    isGuess ||= guessed.size > 0;
    return guessed;
  });
  const inOrder = said.map((one) => new Map([...one].sort((a, b) => a[0] - b[0])));
  return { said: inOrder, isGuess };
}
