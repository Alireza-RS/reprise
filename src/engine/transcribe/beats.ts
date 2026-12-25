// Where the beats of a recording lie.
//
// A recording has no bar lines, only moments at which something begins. But
// music does not begin things at random: most beats have a beginning, about
// half of the middles between two beats, few of the quarters. Long notes,
// low notes and many at once begin on a beat rather than beside it. So for
// any row of beats one can say how likely it is that music counted that way
// would begin its notes just there, and the likeliest row is the beat.
//
// Trying every row would take for ever. But the best row that ends with this
// beat is the best row that ended with the one before, plus this beat. Working
// forwards like that finds the best of them all (dynamic programming). The
// length of a beat may change a little from one to the next, for nobody plays
// like a clock, and every change has its price.
//
// How often things begin where was counted in some 170 songs of the free
// libraries that are not among the recordings this was tested with.

import type { HeardNote } from './notes';

/** Moments in a second at which a beat may lie. */
const MOMENTS = 50;
/** The beat is looked for between these two paces, in beats a minute. */
const SLOWEST = 42;
const FASTEST = 210;
/** Lengths of a beat that are tried: each is so many times the one before. */
const FINER = 1.025;
/** What it costs to change the length of the beat by one step, each time. */
const CHANGE = 2.2;
/** So many steps at once are the most. */
const LEAP = 2;
/**
 * The pace to which the guess leans, for beats of two parts and for longer ones of three, and how strongly
 * each note is held against a beat twice as fast or slow.
 */
const USUAL = { two: 105, three: 70 };
const LEAN = 2;
/** Far more music divides its beats by two than by three. */
const SELDOM = 3;
/** Two rows of beats go as fast when their paces differ by less than this share. */
const SAME = 0.06;
/** The paces between which each guess is made. They overlap, so that no pace lies on the edge of all. */
const RANGES: readonly (readonly [number, number])[] = [
  [42, 64],
  [58, 90],
  [82, 128],
  [118, 180],
  [160, 210],
];

/** What begins at one moment, taken together. */
interface Beginning {
  at: number;
  /** How plain it is: 1 for one note that is surely there. */
  weight: number;
  /** The longest of its notes, in seconds. */
  lasts: number;
  isLow: boolean;
  isMany: boolean;
}

/** A place within a beat, and how often something begins there. */
interface Place {
  at: number;
  often: number;
  /** How much a long, a low and a full beginning speak for this place, as logarithms. */
  long: number;
  low: number;
  many: number;
}

const inBeat = (often: number, at: number, long: number, low: number, many: number): Place => ({
  at,
  often,
  long,
  low,
  many,
});

/** The beat falls into two halves and four quarters, or into three thirds. */
const PLACES: Readonly<Record<'two' | 'three', readonly Place[]>> = {
  two: [
    inBeat(0.8, 0, 0.6, 0.35, 0.45),
    inBeat(0.42, 0.5, -1.2, -0.25, -0.35),
    inBeat(0.1, 0.25, -2.5, -0.3, -1.2),
    inBeat(0.14, 0.75, -2.5, -0.3, -1),
  ],
  three: [
    inBeat(0.85, 0, 0.6, 0.35, 0.45),
    inBeat(0.4, 1 / 3, -2.5, -0.3, -0.35),
    inBeat(0.55, 2 / 3, -1.8, -0.4, -0.35),
  ],
};
/** Beginnings at no place at all: ornaments, slips, notes that are not there. As many in a second. */
const STRAYS = Math.log(0.25);

export type Halving = keyof typeof PLACES;

export interface Beats {
  /** When each beat falls, in seconds. */
  at: number[];
  /** Beats a minute. */
  bpm: number;
  /** Whether each beat falls into two parts or into three. */
  parts: Halving;
  /** How likely this row is, as a logarithm. Only good for comparing rows of one recording. */
  likely: number;
}

/** Notes that begin within so many seconds were meant to begin together. */
const TOGETHER = 0.035;

function beginningsOf(notes: readonly HeardNote[]): Beginning[] {
  const inOrder = [...notes].sort((a, b) => a.from - b.from);
  const lowOnes = notes.map((n) => n.midi).sort((a, b) => a - b);
  const low = lowOnes[Math.floor(lowOnes.length / 4)] ?? 0;
  const out: Beginning[] = [];
  for (let i = 0; i < inOrder.length;) {
    const first = inOrder[i]!;
    const group: HeardNote[] = [];
    while (i < inOrder.length && inOrder[i]!.from - first.from <= TOGETHER)
      group.push(inOrder[i++]!);
    const whole = group.reduce((sum, n) => sum + n.sure, 0);
    out.push({
      at: group.reduce((sum, n) => sum + n.from * n.sure, 0) / whole,
      weight: Math.min(1, 1.4 * whole),
      lasts: Math.max(...group.map((n) => n.to - n.from)),
      isLow: group.some((n) => n.midi <= low),
      isMany: group.length >= 3,
    });
  }
  return out;
}

/** What one beat of a given length is worth when it begins at a given moment: the more, the better its notes fit. */
class Worth {
  /** Each place of this beat in seconds, and how much speaks for it before anything is heard. */
  private readonly places: readonly (Place & { after: number; start: number })[];
  private readonly missing: number;
  private readonly width: number;
  private readonly edge: number;

  constructor(
    private readonly begun: readonly Beginning[],
    parts: Halving,
    private readonly gap: number,
  ) {
    this.width = 0.012 + 0.022 * gap;
    this.edge = 0.5 * Math.min(0.125 * gap, 0.06);
    this.places = PLACES[parts].map((place) => ({
      ...place,
      after: place.at * gap,
      start: Math.log(place.often / (1 - place.often)) - Math.log(this.width * 2.5066),
    }));
    // Nothing at any place: that alone has its likelihood.
    this.missing = this.places.reduce((sum, { often }) => sum + Math.log(1 - often), 0);
  }

  /** The worth of a beat that begins at `from`. The first beginning that may matter is number `first`. */
  at(from: number, first: number): number {
    const { begun, places, gap, width, edge } = this;
    let sum = this.missing;
    for (let i = first; i < begun.length; i += 1) {
      const b = begun[i]!;
      if (b.at >= from + gap - edge) break;
      if (b.at < from - edge) continue;
      let best = STRAYS;
      for (const p of places) {
        const off = (b.at - from - p.after) / width;
        if (off > 4 || off < -4) continue;
        let fits = p.start - 0.5 * off * off;
        if (b.lasts > 0.85 * gap) fits += p.long;
        if (b.isLow) fits += p.low;
        if (b.isMany) fits += p.many;
        if (fits > best) best = fits;
      }
      sum += b.weight * best;
    }
    return sum;
  }
}

export function middle(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[sorted.length >> 1] ?? 0;
}

/** Where a moment lies in a row of beats, counted in beats. */
export function beatAt(beats: readonly number[], seconds: number): number {
  if (beats.length < 2) return 0;
  // The last gap that begins before it, found by halving what is left again and again.
  let [low, high] = [0, beats.length - 2];
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (beats[middle]! <= seconds) low = middle;
    else high = middle - 1;
  }
  return low + (seconds - beats[low]!) / (beats[low + 1]! - beats[low]!);
}

/** The likeliest row of beats that fall into so many parts each, with a pace between two others. */
function row(
  begun: readonly Beginning[],
  parts: Halving,
  [slowest, fastest]: readonly [number, number],
): Beats | null {
  const gaps: number[] = [];
  for (let gap = 60 / fastest; gap <= 60 / slowest; gap *= FINER) gaps.push(gap);
  if (gaps.length === 0 || begun.length === 0) return null;
  const G = gaps.length;
  const end = begun.at(-1)!.at + 0.02;
  const start = begun[0]!.at;
  const steps = Math.ceil((end - start) * MOMENTS) + 2;
  // Beats may begin a little before the first note does.
  const lead = Math.ceil(1.1 * gaps[G - 1]! * MOMENTS);
  const size = steps + lead;
  const timeOf = (i: number) => start + (i - lead) / MOMENTS;
  const best = new Float64Array(size * G).fill(-Infinity);
  const from = new Int32Array(size * G).fill(-1);
  const worths = gaps.map((gap) => new Worth(begun, parts, gap));
  const jumps = gaps.map((gap) => Math.round(gap * MOMENTS));

  // For every moment, the first beginning that is not long past.
  const first = new Int32Array(size);
  for (let i = 0, k = 0; i < size; i += 1) {
    while (k < begun.length && begun[k]!.at < timeOf(i) - 0.05) k += 1;
    first[i] = k;
  }
  let last = -1;
  let most = -Infinity;
  for (let i = 0; i < size; i += 1) {
    const time = timeOf(i);
    for (let g = 0; g < G; g += 1) {
      const gap = gaps[g]!;
      // The row may start with this beat, as long as no note has been passed over.
      let value = time <= start + 0.05 ? 0 : -Infinity;
      let came = -1;
      for (let h = Math.max(0, g - LEAP); h <= Math.min(G - 1, g + LEAP); h += 1) {
        const back = i - jumps[h]!;
        if (back < 0) continue;
        const sum = best[back * G + h]! - CHANGE * Math.abs(h - g);
        if (sum > value) {
          value = sum;
          came = back * G + h;
        }
      }
      if (value === -Infinity) continue;
      const total = value + worths[g]!.at(time, first[i]!);
      best[i * G + g] = total;
      from[i * G + g] = came;
      if (time + gap >= end && total > most) {
        most = total;
        last = i * G + g;
      }
    }
  }
  if (last < 0) return null;
  const at: number[] = [];
  const lastGap = gaps[last % G]!;
  for (let s = last; s >= 0; s = from[s]!) at.push(timeOf(Math.floor(s / G)));
  at.reverse();
  at.push(at.at(-1)! + lastGap);
  return { at, bpm: perMinute(at), parts, likely: most };
}

/** Beats that keep more evenly to the notes: each is moved to where the notes around it say it lies. */
function settled(beats: Beats, begun: readonly Beginning[]): Beats {
  const places = PLACES[beats.parts];
  const marks: { beat: number; at: number; weight: number }[] = [];
  for (const b of begun) {
    const beat = beatAt(beats.at, b.at);
    const whole = Math.floor(beat);
    for (const p of [...places, { at: 1 }]) {
      const off = beat - whole - p.at;
      if (Math.abs(off) < 0.09) marks.push({ beat: whole + p.at, at: b.at, weight: b.weight });
    }
  }
  marks.sort((a, b) => a.beat - b.beat);
  let first = 0;
  const at = beats.at.map((time, i) => {
    // A straight line through the marks of the two beats before and after, near ones counting most.
    let w = 0;
    let x = 0;
    let y = 0;
    let xx = 0;
    let xy = 0;
    while (first < marks.length && marks[first]!.beat < i - 2.5) first += 1;
    for (let k = first; k < marks.length; k += 1) {
      const m = marks[k]!;
      const away = m.beat - i;
      if (away > 2.5) break;
      const weight = m.weight * Math.exp(-0.5 * (away / 1.2) ** 2);
      w += weight;
      x += weight * away;
      y += weight * m.at;
      xx += weight * away * away;
      xy += weight * away * m.at;
    }
    const turn = w * xx - x * x;
    if (w < 1 || turn < 0.05 * w * w) return time;
    const line = (y * xx - x * xy) / turn;
    return Math.abs(line - time) < 0.08 ? line : time;
  });
  // Never out of order, whatever the lines say.
  if (!at.every((time, i) => i === 0 || time > at[i - 1]!)) return beats;
  return { ...beats, at, bpm: perMinute(at) };
}

/** What a listener knows about the beat. */
export interface Known {
  /** Beats a minute, as they are counted. */
  pace?: number;
  /** When the listener tapped along, in seconds. */
  taps?: readonly number[];
  /** Whether a beat falls into two parts or into three. */
  parts?: Halving;
  /** The beats as they were taken until now. */
  until?: Beats;
}

/** Nobody plays quite evenly: the beat may be this many times slower or faster than the pace that was said. */
const AROUND = 1.12;
/** So many taps are needed to tell a pace. */
const TAPS = 4;
/** How much a tap says, against a note that is surely there. */
const A_TAP = 2;

/** Beats further apart or closer together than the others by this share are a pause or a slip, and no pace. */
const ODD = 0.25;

/** Beats a minute: the mean of all gaps but the odd ones. */
export function perMinute(beats: readonly number[]): number {
  const gaps = beats.slice(1).map((at, i) => at - beats[i]!);
  const usual = middle(gaps);
  const even = gaps.filter((gap) => Math.abs(gap / usual - 1) < ODD);
  return (60 * even.length) / even.reduce((sum, gap) => sum + gap, 0);
}

/** The pace of someone who taps along, in beats a minute, or null when there are too few taps. */
export const paceOf = (taps: readonly number[]): number | null =>
  taps.length < TAPS ? null : perMinute(taps);

/**
 * The likeliest beat of a recording, or null when there is too little to go
 * by. Whether it is this one or one twice as fast is not in the sound: both
 * catch the same notes. So the pace nearest to a brisk walk is taken, unless
 * another one fits the notes far better, or somebody says how it is counted.
 */
export function beatsIn(notes: readonly HeardNote[], known: Known = {}): Beats | null {
  if (notes.length < 4) return null;
  const taps = known.taps ?? [];
  const pace = known.pace ?? paceOf(taps);
  const heard = beginningsOf(notes);
  // A tap is as good as a long, low, full chord on the beat.
  const begun = taps
    .map((at): Beginning => {
      const lasts = 60 / (pace ?? USUAL.two);
      return { at, weight: A_TAP, lasts, isLow: true, isMany: true };
    })
    .concat(heard)
    .sort((a, b) => a.at - b.at);
  const within = (bpm: number) => Math.max(SLOWEST, Math.min(FASTEST, bpm));
  const ranges = pace ? [[within(pace / AROUND), within(pace * AROUND)] as const] : RANGES;
  // How fast the beat goes is not in the sound, but whether it falls into two or
  // into three is. So the pace decides within each kind, and the fit between them.
  const worth = ({ likely, bpm, parts }: Beats) =>
    likely - LEAN * notes.length * Math.log2(bpm / (pace ?? USUAL[parts])) ** 2;
  const rowsOf = (parts: Halving) =>
    ranges
      .map((range) => row(begun, parts, range))
      .filter((beats) => beats !== null)
      .sort((a, b) => worth(b) - worth(a));
  const twos = known.parts === 'three' ? [] : rowsOf('two');
  const [three] = known.parts === 'two' ? [] : rowsOf('three');
  const [two] = twos;
  // Three it is only where the thirds of a beat are heard: where it fits better than two,
  // and also better than the same beats would if they fell into two.
  const isAsFast = ({ bpm }: Beats) => Math.abs(bpm / three!.bpm - 1) < SAME;
  const best =
    three &&
    twos.every((one) => one.likely < three.likely - SELDOM || (one !== two && !isAsFast(one)))
      ? three
      : two;
  // (Those who tap are a little early or late. Where the beat lies exactly, the notes say.)
  return best ? settled(best, heard) : null;
}
