// An answer held against the phrase that it answers.
//
// Whoever sings a phrase back takes their own time over it, and in this music
// that is no mistake: there is no beat. So the two lines cannot be laid over
// each other by the clock. They are walked along together instead, and
// whoever is ahead waits: of all the ways to do that, the one is taken on
// which the two are closest to each other in height all the way. After that it
// is known which moment of the answer belongs to which moment of the phrase.
//
// The whole answer may also lie higher or lower than the phrase. An octave is
// no mistake: a man answers a woman that way. A little is told, and the notes
// are then judged by the steps between them. A lot means that the voice wants
// the phrase somewhere else, and it can be moved there.
//
// What counts is how close each held note came to the one the singer sang, and
// not to a key of the piano. Where a singer's note lies between two keys, the
// piano's note is a wrong one, so it must not count as near enough.

import { middle, stretches, type VoicePoint } from '../voice/line';
import type { Flip } from './flips';
import { besidePiano, rungAt, type Rung } from './heights';
import type { Held } from './notes';
import { sungIn } from './phrases';

/** What is known of a phrase, or of an answer to one. */
export interface Sung {
  melody: readonly VoicePoint[];
  flips: readonly Flip[];
  notes: readonly Held[];
}

/** What became of one held note of the singer's. */
export interface Met {
  outcome: 'met' | 'low' | 'high' | 'missing';
  /** How far off it was, in cents, and how far it might have been. */
  off: number;
  within: number;
  /** The singer's note lies between two keys of a piano, and the answer lay on one of them. */
  isPianos: boolean;
  /** For how long the answer stayed on it, in ms. */
  lengthMs: number;
}

export interface Answer {
  /** How far above the phrase the whole answer lay, in semitones: whole octaves, and what is left. */
  octaves: number;
  by: number;
  /** One for each held note of the phrase, in order. */
  notes: Met[];
  met: number;
  /** The melody of the answer, laid over the phrase: at the singer's times and heights. */
  laid: VoicePoint[];
  /** How often the voice stopped for a breath, beyond the singer's own stops, and how long the answer took, in ms. */
  breaths: number;
  lengthMs: number;
}

/** A moment of a line is taken every so many ms: roughly for the search, finely for the end. */
const ROUGH = 60;
const FINE = 20;
/** Further apart than this counts no more, in semitones: one wrong note must not outweigh all the right ones. */
const FAR = 3;
/** What it costs to wait for a moment, in semitones, and for how many moments one may go on while the other waits. */
const WAIT = 0.06;
const STEEPEST = 4;
/** What it costs to pass over a moment before the beginning or after the end. */
const PASS = 0.4;
/** How far to either side of the middle a whole answer is looked for, in semitones. */
const AROUND = 4;
/** The height that was asked for counts for as much as this share of all the notes when the height of the whole answer is found. */
const ASKED = 0.35;
/** So much of a note at either end is on the way to it or away from it. */
const WAYS = 0.2;
/** A note of the answer that is over sooner than this, in ms, is none. */
const LEAST = 60;
/** From here on a singer's note lies between two keys, in cents, and so near to a key the answer is on it. */
const BETWEEN = 20;
const ON_KEY = 15;
/** So near to the note before or after it, in cents, and so far from its own, a note was left out rather than missed. */
const NEXT_TO = 45;
const LEFT_OUT = 90;
/** The voice stops for longer than this to breathe, in ms. */
const BREATH = 280;
/** What sounds for less than this, in ms, is no singing between two breaths. */
const SCRAP = 150;
/** Less than this share of what the singer sang, or less than so many ms, is no answer. */
const ENOUGH = 0.35;
const ENOUGH_MS = 400;

interface Thin {
  ms: number[];
  midi: Float64Array;
}

/** One height for every so many ms in which there is a voice. */
function thinned(melody: readonly VoicePoint[], every: number): Thin {
  const ms: number[] = [];
  const midi: number[] = [];
  let group: number[] = [];
  let at = -1;
  const close = () => {
    if (group.length === 0) return;
    ms.push((at + 0.5) * every);
    midi.push(middle(group));
    group = [];
  };
  for (const point of melody) {
    const now = Math.floor(point.ms / every);
    if (now !== at) close();
    at = now;
    group.push(point.midi);
  }
  close();
  return { ms, midi: Float64Array.from(midi) };
}

interface Walk {
  cost: number;
  /** For each moment of the first line the first and the last one of the second that belong to it. */
  first: Int32Array;
  last: Int32Array;
  /** For each moment of the second line the one of the first that it belongs to. -1 where it was passed over. */
  back: Int32Array;
}

/**
 * The cheapest way along both lines, the second one lying `by` semitones
 * above the first. Nobody waits for longer than a few moments: else a wrong
 * note would be hidden by letting all of it fall on one moment of a slide that
 * happens to pass its height. What was sung before the phrase began, or after
 * it was over, may be passed over.
 */
function walked(a: Float64Array, b: Float64Array, by: number): Walk {
  const [n, m] = [a.length, b.length];
  /** Row i of the costs is row i + 1 here, and place j place j + 1: before the first of each there is a beginning. */
  const wide = m + 1;
  const costs = new Float64Array((n + 1) * wide).fill(Infinity);
  const steps = new Int8Array((n + 1) * wide);
  for (let j = 0; j <= m; j += 1) costs[j] = PASS * j;
  const apart = (i: number, j: number) => Math.min(FAR, Math.abs(a[i - 1]! + by - b[j - 1]!));
  for (let i = 1; i <= n; i += 1)
    for (let j = 1; j <= m; j += 1) {
      const here = apart(i, j);
      let best = costs[(i - 1) * wide + j - 1]! + here;
      let step = 1;
      // The second line goes on by several moments while the first waits, or the other way round.
      for (let k = 2, sum = here; k <= Math.min(j, STEEPEST); k += 1) {
        sum += apart(i, j - k + 1) + WAIT;
        const cost = costs[(i - 1) * wide + j - k]! + sum;
        if (cost < best) [best, step] = [cost, k];
      }
      for (let k = 2, sum = here; k <= Math.min(i, STEEPEST); k += 1) {
        sum += apart(i - k + 1, j) + WAIT;
        const cost = costs[(i - k) * wide + j - 1]! + sum;
        if (cost < best) [best, step] = [cost, -k];
      }
      costs[i * wide + j] = best;
      steps[i * wide + j] = step;
    }
  let end = m;
  const total = (j: number) => costs[n * wide + j]! + PASS * (m - j);
  for (let j = 1; j < m; j += 1) if (total(j) < total(end)) end = j;
  const [first, last] = [new Int32Array(n).fill(m), new Int32Array(n).fill(-1)];
  const back = new Int32Array(m).fill(-1);
  if (total(end) < Infinity)
    for (let i = n, j = end; i > 0;) {
      const step = steps[i * wide + j]!;
      const [down, along] = step < 0 ? [-step, 1] : [1, step];
      for (let k = 0; k < down; k += 1) {
        first[i - 1 - k] = j - along;
        last[i - 1 - k] = j - 1;
      }
      for (let k = 0; k < along; k += 1) back[j - 1 - k] = i - down;
      i -= down;
      j -= along;
    }
  return { cost: total(end), first, last, back };
}

/** The middle of some values of which each counts for as much as its weight. */
function weighed(values: readonly { value: number; weight: number }[]): number {
  const sorted = [...values].sort((a, b) => a.value - b.value);
  const half = sorted.reduce((sum, { weight }) => sum + weight, 0) / 2;
  let sum = 0;
  for (const { value, weight } of sorted) {
    sum += weight;
    if (sum >= half) return value;
  }
  return NaN;
}

/**
 * How far from a note a voice may be, in cents: `within`, or as far as twice the
 * singer's own straying. But where the note lies between two keys of a piano the
 * nearer key must not count.
 */
export function marginOf(cents: number, within: number, spread: number): number {
  const wide = Math.max(within, 2 * spread);
  const between = Math.abs(besidePiano(cents).off);
  return Math.round(between >= BETWEEN ? Math.min(wide, Math.max(BETWEEN, between - 10)) : wide);
}

/**
 * Holds an answer against a phrase. `moved`: how far the phrase was moved
 * before it was heard, in semitones. `within`: how far from a note a voice may
 * be, in cents, unless the note asks for more care. Null where too little was heard.
 */
export function answerTo(
  phrase: Sung,
  answer: Sung,
  how: { rungs: readonly Rung[]; home: number; moved: number; within: number },
): Answer | null {
  const { rungs, home, moved, within } = how;
  const sung = sungIn(answer.melody);
  if (sung < ENOUGH_MS || sung < ENOUGH * sungIn(phrase.melody)) return null;

  // Where the whole answer lies.
  const rough = [thinned(phrase.melody, ROUGH).midi, thinned(answer.melody, ROUGH).midi] as const;
  const centre = middle([...rough[1]]) - middle([...rough[0]]);
  const places = [-24, -12, 0, 12, 24].map((octave) => moved + octave);
  for (let by = -AROUND; by <= AROUND; by += 0.5) places.push(centre + by);
  let by = moved;
  let least = Infinity;
  for (const place of places) {
    const { cost } = walked(rough[0], rough[1], place);
    if (cost < least) [least, by] = [cost, place];
  }

  const [ours, theirs] = [thinned(phrase.melody, FINE), thinned(answer.melody, FINE)];
  const [n, m] = [ours.midi.length, theirs.midi.length];
  /** What of the answer belongs to each held note, all of it moved by `by`. */
  const heardOn = (way: Walk) =>
    phrase.notes.map(({ from, to, midi }) => {
      const room = WAYS * (to - from);
      let [low, high] = [m, -1];
      for (let i = 0; i < n; i += 1) {
        const ms = ours.ms[i]!;
        if (ms < from + room || ms > to - room) continue;
        low = Math.min(low, way.first[i]!);
        high = Math.max(high, way.last[i]!);
      }
      const heights = [...theirs.midi.subarray(low, high + 1)];
      return {
        lengthMs: heights.length * FINE,
        apart: heights.length > 0 ? middle(heights) - midi : NaN,
        weight: Math.min(1, (to - from) / 1000),
      };
    });

  const heights = phrase.notes.map(({ midi }) => midi);
  const isOneNote = Math.max(...heights) - Math.min(...heights) < 0.8;
  let way = walked(ours.midi, theirs.midi, by);
  let on = heardOn(way);
  for (let round = 0; round < 2; round += 1) {
    const near = on.flatMap(({ apart, weight, lengthMs }) =>
      lengthMs >= LEAST && Math.abs(apart - by) < 1.5 ? [{ value: apart, weight }] : [],
    );
    if (near.length === 0) break;
    const octave = 12 * Math.round((weighed(near) - moved) / 12);
    // Where all is one note there are no steps to go by: then its height is what counts. And
    // where it is unclear which note was off, the one where it was asked for was not.
    const asked = moved + octave;
    const all = near.reduce((sum, { weight }) => sum + weight, 0);
    by = isOneNote ? asked : weighed([...near, { value: asked, weight: ASKED * all }]);
    way = walked(ours.midi, theirs.midi, by);
    on = heardOn(way);
  }

  const notes = phrase.notes.map((note, i): Met => {
    const { apart, lengthMs } = on[i]!;
    const cents = 100 * (note.midi - home);
    const { off: between } = besidePiano(cents);
    const isBetween = Math.abs(between) >= BETWEEN;
    const rung = rungs[rungAt(rungs, note.midi)];
    const near = marginOf(cents, within, rung?.spread ?? 0);
    const met = { within: near, isPianos: false, lengthMs };
    if (lengthMs < LEAST) return { ...met, outcome: 'missing', off: 0 };
    const off = Math.round(100 * (apart - by));
    if (Math.abs(off) <= near) return { ...met, outcome: 'met', off };
    const isNextTo = [i - 1, i + 1].some((k) => {
      const other = phrase.notes[k];
      return other && Math.abs(100 * (other.midi - note.midi) - off) <= NEXT_TO;
    });
    if (isNextTo && Math.abs(off) >= LEFT_OUT) return { ...met, outcome: 'missing', off };
    return {
      ...met,
      outcome: off < 0 ? 'low' : 'high',
      off,
      isPianos: isBetween && Math.abs(off + between) <= ON_KEY,
    };
  });

  // The answer at the singer's times: each of its moments where the one stands to which it belongs.
  const loud = new Map(answer.melody.map(({ ms, level }) => [Math.floor(ms / FINE), level]));
  const laid = theirs.ms.flatMap((ms, j): VoicePoint[] => {
    const i = way.back[j]!;
    if (i < 0) return [];
    // Several that belong to the same moment share the way to the next one.
    let same = j;
    while (same > 0 && way.back[same - 1] === i) same -= 1;
    let after = j;
    while (after < m && way.back[after] === i) after += 1;
    const next = Math.min(FINE, (ours.ms[i + 1] ?? ours.ms[i]!) - ours.ms[i]!);
    return [
      {
        ms: ours.ms[i]! + (next * (j - same)) / (after - same),
        midi: theirs.midi[j]! - by,
        level: loud.get(Math.floor(ms / FINE)) ?? 0,
      },
    ];
  });

  const octaves = Math.round((by - moved) / 12);
  const stops = (melody: readonly VoicePoint[]) =>
    stretches(melody, BREATH).filter((one) => one.at(-1)!.ms - one[0]!.ms >= SCRAP).length - 1;
  return {
    octaves,
    by: by - moved - 12 * octaves,
    notes,
    met: notes.filter(({ outcome }) => outcome === 'met').length,
    laid,
    breaths: Math.max(0, stops(answer.melody) - stops(phrase.melody)),
    lengthMs: answer.melody.at(-1)!.ms - answer.melody[0]!.ms,
  };
}
