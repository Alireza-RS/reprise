// A piece that can be played whole, whatever it is made of: written notes that
// instruments play, or recordings that run side by side. The bar at the bottom
// of the page, the switches in it and the pictures that light up know nothing
// but this.

import type { Mode } from '../music/scales';
import type { Place } from '../score/edit';
import { levelBy, timesOf, type Level } from '../score/loudness';
import type { Instrument } from '../score/players';

/** Where something stands on the page: by its place in the text of a song, or on a sheet. */
export type Mark = number | Place;

/** One thing that a part does: when, for how long, and how high. */
export interface Spot {
  /** Seconds from the beginning of the piece. */
  at: number;
  dur: number;
  /** A key of the piano. For drums, which of the drums that play it is, counted from the lowest. */
  high: number;
  mark?: Mark;
  /** How loud it is, where the page says so: at its beginning, at each corner, and at its end. */
  loud?: readonly Level[];
  /** One player of a whole group has it, and the others rest. */
  isAlone?: boolean;
}

/** A syllable, for as long as it is sung or said. */
export interface SungSpot extends Spot {
  word: string;
  /** The word goes on in the next one. */
  joined?: boolean;
  /** Said with weight, and which other syllables it rhymes with. */
  isStressed?: boolean;
  rhyme?: string;
}

/** Who plays a part, and from where it is heard (see ./stage). */
export interface Sits {
  /** Several parts may be one player's: both hands of a pianist. */
  player: string;
  /** Null is the piano. */
  who: Instrument | 'drums' | null;
  /** From -1, all the way to the left, to 1. Two who share a part have a place each. */
  pans: readonly number[];
  /** Many play it together. */
  isGroup?: boolean;
}

/** How far somebody has been moved from their own seat: to the right, in steps of `pans`, and back, in shares of the depth of the stage. */
export interface Shift {
  side: number;
  back: number;
}
/** Those who have been moved, by the names of their parts. */
export type Seats = ReadonlyMap<string, Shift>;

export interface PiecePart {
  /** What it is kept under when it is switched off: the number of a voice, "chords", "drums", or its name in a recording. */
  id: string;
  name: string;
  /** What it is in the band: the one in front, or the drums. Everybody else goes with them. */
  role?: 'tune' | 'drums';
  /** Its spots do not say which notes it plays. */
  isUnpitched?: boolean;
  /** In order of time. */
  spots: readonly Spot[];
  /** For a recording of which no notes are known: how loud it is, `every` so many seconds, from 0 to 1. Its spots are then when it sounds. */
  shape?: { every: number; loud: readonly number[] };
  /** It is seen and not heard, such as words that nobody says: there is nothing to switch. */
  isUnheard?: boolean;
  /** Left out where nobody has a seat: in a recording, and where a piano plays everything. */
  sits?: Sits;
}

export interface PieceBar {
  /** Seconds from the beginning of the piece. */
  at: number;
  /** The number printed at it. A bar that is played twice has it twice. */
  number: number;
  /** Which bar of the page it is, by its place there. */
  page?: number;
  beats: number;
  /** Each of its beats falls into three. */
  isThrees?: boolean;
  /** What begins with it: "Verse 1", "Chorus". */
  part?: string;
}

/** A key by its home note, 0 for C to 11 for B. */
export interface Home {
  pc: number;
  mode: Mode;
}

/** The key of a piece, and its chords. */
export interface Harmony {
  /** Null where nobody knows it. */
  key: Home | null;
  /**
   * Each chord from the second on at which it begins, as a songbook prints it, and the names of its notes. Where
   * nothing sounds it has none. A song may change its key on the way: then each of them says in which it stands.
   */
  chords: readonly { at: number; symbol: string; tones: readonly number[]; key?: Home }[];
}

export interface Running {
  stop: () => void;
  /** How far it has come, in seconds from the beginning of the piece. */
  at: () => number;
  /** Lets a part be heard, or not, while all of it goes on. */
  turn: (part: string, isOn: boolean) => void;
  /** Lets a part step back, and come forward again: how loud it is from each of these moments on, whatever was said before. */
  fade: (part: string, steps: readonly Step[]) => void;
  /** Lets a part be heard from another seat while all of it goes on, and with null from its own again. */
  seat?: (part: string, shift: Shift | null) => void;
}

/** From a second of the sound card's clock on, something is so many times as loud as it is by itself. */
export interface Step {
  at: number;
  level: number;
}

/** For a piece that plays only for a while, as a part of something larger. */
export interface Cue {
  /** For how many seconds it plays. One that goes round goes on doing so. */
  long: number;
  /**
   * Asked when everything is there that it needs: at which second of the sound card's clock it is due to begin. It is
   * told the soonest that can be kept. Where that is later than what it says, the piece comes in late, and in step.
   */
  when: (soonest: number) => number;
}

export interface Piece {
  /** By this a page knows its own piece again. */
  name: string;
  title: string;
  parts: readonly PiecePart[];
  bars: readonly PieceBar[];
  /** How long it takes. */
  seconds: number;
  words?: readonly SungSpot[];
  /** What was written down of its key and its chords. What was not can be told from its notes (see engine/freestyle/fitting). */
  harmony?: Partial<Harmony>;
  /** It goes round and round until somebody stops it. */
  isRound?: boolean;
  /** Its sound is a recording: what began before a moment is heard at it, also when the piece is begun there. */
  isRecorded?: boolean;
  /** The page it belongs to. */
  home?: string;
  /** Somebody plays along on its page and needs the room there: who plays is shown only when it is asked for. */
  isAlong?: boolean;
  /** The parts that are silent when it begins, and who is to be told when that changes. */
  silent?: () => readonly string[];
  onSwitch?: (silent: readonly string[]) => void;
  /** Who sits elsewhere than in their own seat when it begins, and who is to be told when that changes. */
  seats?: () => Seats;
  onSeats?: (seats: Seats) => void;
  /** Begins to play so many seconds in. */
  begin: (
    from: number,
    how: {
      silent: ReadonlySet<string>;
      onEnd: () => void;
      /** Its sound could not be had. */
      onFail: () => void;
      cue?: Cue;
    },
  ) => Running;
}

/** What is lit when nothing sounds. */
const NONE: readonly never[] = [];

/**
 * Says which spots sound at a moment. It is asked again and again, each time a
 * little later, and then has hardly anything to look at. Where nothing has
 * changed it gives back the very same list.
 */
export function alight<T extends Spot>(spots: readonly T[]): (at: number) => readonly T[] {
  let next = 0;
  let last = -Infinity;
  let on: readonly T[] = NONE;
  return (at) => {
    if (at < last) [next, on] = [0, NONE];
    last = at;
    const isOver = ({ at: from, dur }: T) => from + dur <= at;
    const begun: T[] = [];
    for (; next < spots.length && spots[next]!.at <= at; next += 1)
      if (!isOver(spots[next]!)) begun.push(spots[next]!);
    if (begun.length > 0 || on.some(isOver)) {
      const all = [...on.filter((one) => !isOver(one)), ...begun];
      on = all.length > 0 ? all : NONE;
    }
    return on;
  };
}

/** Which bar a moment falls into, by its place among them. Before the first it is the first. */
export function barAt(bars: readonly Pick<PieceBar, 'at'>[], at: number): number {
  let [low, high] = [0, bars.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (bars[middle]!.at <= at + 1e-6) low = middle + 1;
    else high = middle;
  }
  return Math.max(0, low - 1);
}

/** Where a bar with this number is played for the first time, in seconds. */
export const timeOfBar = (bars: readonly PieceBar[], number: number): number =>
  bars.find((bar) => bar.number === number)?.at ?? 0;

/** A stretch of a piece that is looked at: whole bars, and the seconds they lie between. */
export interface Stretch {
  bars: readonly PieceBar[];
  from: number;
  to: number;
}

/** The bars that are seen together, so many at a time, when the piece is at some moment. They are turned like pages. */
export function stretchAt(
  { bars, seconds }: Pick<Piece, 'bars' | 'seconds'>,
  at: number,
  count: number,
): Stretch {
  const first = Math.floor(barAt(bars, at) / count) * count;
  const shown = bars.slice(first, first + count);
  const from = shown[0]?.at ?? 0;
  const behind = bars[first + count];
  if (behind) return { bars: shown, from, to: behind.at };
  // The last page may be shorter. It is drawn as wide as the others, so that nothing jumps.
  const each = bars.length > 1 ? (bars.at(-1)!.at - bars[0]!.at) / (bars.length - 1) : seconds;
  return { bars: shown, from, to: Math.max(shown.at(-1)!.at + each, from + count * each) };
}

/** How high a part goes and how low. */
export function reachOfSpots(spots: readonly Spot[]): { low: number; high: number } {
  let [low, high] = [Infinity, -Infinity];
  for (const spot of spots) {
    low = Math.min(low, spot.high);
    high = Math.max(high, spot.high);
  }
  return low > high ? { low: 0, high: 0 } : { low, high };
}

/** The picture of a part is so wide and so high, in units of its own, whatever room it has. */
export const WIDE = 1000;
export const HIGH = 100;
/** The narrowest and the flattest that a note is drawn. */
const NARROWEST = 9;
const FLATTEST = 14;
const THICKEST = 34;

/** A note of double the loudness is drawn this much thicker: a wedge on the page is a wedge here. */
const thickness = (level: number) => Math.sqrt(timesOf(level));

/**
 * Some notes as shapes to be drawn: a block for each, as long as it sounds, the
 * higher the higher up, and the thicker the louder. A hair is left between two
 * that follow each other.
 */
export function blocksOf(
  spots: readonly Spot[],
  { from, to }: Pick<Stretch, 'from' | 'to'>,
  { low, high }: { low: number; high: number },
): string {
  const each = WIDE / (to - from);
  const rows = high - low + 1;
  const thick = Math.min(THICKEST, Math.max(FLATTEST, HIGH / rows));
  let path = '';
  for (const { at, dur, high: key, loud } of spots) {
    const x = (at - from) * each;
    const end = (at + dur - from) * each;
    if (end <= 0 || x >= WIDE) continue;
    const [left, right] = [Math.max(0, x), Math.min(WIDE, Math.max(x + NARROWEST, end - 2))];
    const y = rows === 1 ? (HIGH - thick) / 2 : (HIGH - thick) * (1 - (key - low) / (rows - 1));
    if (loud) {
      const tall = (level: number) => (thick / 2) * thickness(level);
      const end = { x: right, tall: tall(levelBy(loud, from + right / each)) };
      const corners = loud
        .map(({ at: time, level }) => ({ x: (time - from) * each, tall: tall(level) }))
        .filter(({ x: place }) => place > left && place < right);
      const start = { x: left, tall: tall(levelBy(loud, from + left / each)) };
      path += about(y + thick / 2, [start, ...corners, end]);
      continue;
    }
    path += `M${left.toFixed(1)} ${y.toFixed(1)}h${(right - left).toFixed(1)}v${thick.toFixed(1)}H${left.toFixed(1)}z`;
  }
  return path;
}

/** A shape about a line, so tall above and below it at each place along the way. */
function about(line: number, places: readonly { x: number; tall: number }[]): string {
  const edge =
    (way: 1 | -1) =>
    ({ x, tall }: { x: number; tall: number }) =>
      `${x.toFixed(1)} ${Math.min(HIGH, Math.max(0, line + way * tall)).toFixed(1)}`;
  return `M${[...places.map(edge(-1)), ...places.toReversed().map(edge(1))].join('L')}z`;
}

/** How loud a recording is along a stretch, as a shape about its middle line. Of all that, only what lies within some seconds is drawn. */
export function hillsOf(
  { every, loud }: { every: number; loud: readonly number[] },
  { from, to }: Pick<Stretch, 'from' | 'to'>,
  within = { from, to },
): string {
  const first = Math.max(0, Math.floor(Math.max(from, within.from) / every));
  const last = Math.min(loud.length - 1, Math.ceil(Math.min(to, within.to) / every));
  if (last <= first) return '';
  const steps = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  return about(
    HIGH / 2,
    steps.map((step) => ({
      x: ((step * every - from) / (to - from)) * WIDE,
      tall: Math.max(1, (loud[step]! * HIGH) / 2),
    })),
  );
}
