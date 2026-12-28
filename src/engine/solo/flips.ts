// The flips of tahrir: for an instant the voice breaks up into its high
// register and falls back.
//
// To find them, the line of the voice is planed: every bump that is narrower
// than a seventh of a second is taken off, as a plane takes off what stands
// out of a board and leaves the board as it is, slopes and steps and all. What
// was taken off are the flips, and what is left is the melody that they sit
// on. A singer's vibrato is a bump too, but a round one. A flip has steep
// sides: the voice does not glide up, it jumps.

import { middle, stretches, type VoicePoint } from '../voice/line';
import { STEP } from './fine';

export interface Flip {
  /** The middle of it, and how long it is, in ms. */
  ms: number;
  lengthMs: number;
  /** How far above the melody it goes, in semitones. */
  up: number;
}

/** Half the width of what is planed off, in moments: narrower bumps than twice this go. */
const HALF = 14;
/** The voice may be gone for so many moments between two notes of tahrir: the throat closes for an instant. */
const CLOSED = 8;
/** A flip goes up by so much, in semitones, and is there for no longer than this, in ms. */
const LEAST = 1.8;
const MOST = 13;
const LONGEST = 125;
/**
 * It is a flip only between two notes. Hisses and clicks of a language are heard as high notes now and
 * then, at the edge of a sound: so there has to be a voice on both sides, in half of so many moments,
 * and the flip is not much fainter than that. (Its thin sound may well have a fifth of the strength.)
 */
const BESIDE = 12;
const FAINT = 0.15;
/** Within so many moments it climbs at least this share of its height: that is a jump. */
const AT_ONCE = 5;
const STEEP = 0.6;

/** The lowest, or the highest, value around each place. */
function around(values: Float32Array, pick: (a: number, b: number) => number): Float32Array {
  return values.map((_, i) => {
    let out = values[i]!;
    for (let k = Math.max(0, i - HALF); k <= Math.min(values.length - 1, i + HALF); k += 1)
      out = pick(out, values[k]!);
    return out;
  });
}

/** One sound without a real break: its flips, and the points of its melody. */
function planed(points: readonly VoicePoint[], flips: Flip[]): VoicePoint[] {
  const first = points[0]!.ms;
  const count = Math.round((points.at(-1)!.ms - first) / STEP) + 1;
  const line = new Float32Array(count).fill(NaN);
  const loud = new Float32Array(count);
  for (const { ms, midi, level } of points) {
    const i = Math.round((ms - first) / STEP);
    line[i] = midi;
    loud[i] = level;
  }
  /** How loud the voice is in some moments. Nothing where it is not there in half of them. */
  const voiceIn = (from: number, to: number): number => {
    const heard = loud.subarray(Math.max(0, from), Math.max(0, to)).filter((x) => x > 0);
    return 2 * heard.length >= Math.abs(to - from) ? middle([...heard]) : 0;
  };
  for (let i = 1; i < count; i += 1) if (Number.isNaN(line[i]!)) line[i] = line[i - 1]!;
  const board = around(around(line, Math.min), Math.max);
  const isFlip = new Uint8Array(count);
  for (let from = 0; from < count; from += 1) {
    if (line[from]! - board[from]! < 0.5) continue;
    let to = from;
    while (to < count && line[to]! - board[to]! >= 0.5) to += 1;
    const up = Array.from({ length: to - from }, (_, i) => line[from + i]! - board[from + i]!);
    const most = Math.max(...up);
    const high = up.flatMap((x, i) => (x >= most / 2 ? [from + i] : []));
    // How far it climbs, or falls, in an instant: from what is there before it, or to what comes after.
    let steepest = 0;
    for (let i = Math.max(AT_ONCE, from); i < Math.min(count, to + AT_ONCE); i += 1)
      steepest = Math.max(steepest, Math.abs(line[i]! - line[i - AT_ONCE]!));
    const top = up.filter((x) => x >= most - 0.7);
    const reach = middle(top);
    const beside = [voiceIn(from - BESIDE, from), voiceIn(to, to + BESIDE)];
    if (
      reach >= LEAST &&
      reach <= MOST &&
      top.length >= 2 &&
      high.length * STEP <= LONGEST &&
      steepest >= Math.max(STEEP * most, 0.75 * LEAST) &&
      Math.min(...beside) > 0 &&
      voiceIn(high[0]!, high.at(-1)! + 1) >= FAINT * Math.max(...beside)
    ) {
      flips.push({
        ms: first + ((high[0]! + high.at(-1)!) / 2) * STEP,
        lengthMs: high.length * STEP,
        up: reach,
      });
      isFlip.fill(1, from, to);
    }
    from = to;
  }
  return points.map((point) => {
    const i = Math.round((point.ms - first) / STEP);
    return isFlip[i] ? { ...point, midi: board[i]! } : point;
  });
}

/** Takes a fine line apart into its flips and the melody without them. */
export function apart(line: readonly VoicePoint[]): { flips: Flip[]; melody: VoicePoint[] } {
  const flips: Flip[] = [];
  const melody = stretches(line, CLOSED * STEP).flatMap((points) => planed(points, flips));
  return { flips, melody };
}

/** Flips that follow each other. */
export interface Tahrir {
  /** From the first of them to the last, in ms. */
  from: number;
  to: number;
  count: number;
  /** The middle ones of their heights, in semitones, and of their lengths, in ms. */
  up: number;
  lengthMs: number;
  /** How many of them there are to a second. */
  rate: number;
}

/** Two flips no further apart than this belong together, in ms, and so many of them are tahrir. */
const NEXT = 420;
const FEWEST = 3;

/** The places where the flips come one after the other. */
export function tahrirIn(flips: readonly Flip[]): Tahrir[] {
  const runs: Flip[][] = [];
  for (const flip of flips) {
    const last = runs.at(-1);
    if (last && flip.ms - last.at(-1)!.ms <= NEXT) last.push(flip);
    else runs.push([flip]);
  }
  return runs
    .filter((run) => run.length >= FEWEST)
    .map((run) => {
      const [first, last] = [run[0]!, run.at(-1)!];
      return {
        from: first.ms - first.lengthMs / 2,
        to: last.ms + last.lengthMs / 2,
        count: run.length,
        up: middle(run.map(({ up }) => up)),
        lengthMs: middle(run.map(({ lengthMs }) => lengthMs)),
        rate: (1000 * (run.length - 1)) / (last.ms - first.ms),
      };
    });
}
