// The beat of a track, found out by tapping along with it.
//
// Every tap is a few hundredths of a second off. But the beat itself is a
// straight line: the first one, and then the same step again and again. So one
// line is drawn through all the taps, as close to them as it can be, and its
// step is known far better than any gap between two taps. The same sums say
// how far the line can be trusted: well where it was tapped, and less and less
// the further it runs on beyond the last tap.

import { median } from '../time/match';

export interface Beat {
  /** The moment of beat 0, in milliseconds on the clock of the taps. */
  first: number;
  /** The length of a beat, in milliseconds. */
  ms: number;
  /** How far taps scatter around the line, in milliseconds. */
  spread: number;
  /** How many taps the line rests on, and the number of the last beat that was tapped. */
  taps: number;
  last: number;
  /** The middle one of the tapped beats, and how widely they lie around it: the sum of the squares. */
  middle: number;
  width: number;
}

/** Fewer taps than this draw no line. */
export const LEAST_TAPS = 4;
/** What a hand usually scatters, in milliseconds, and for how many taps' worth of evidence that counts. Four taps may lie on a line by luck. */
const USUAL = { spread: 20, worth: 4 } as const;
/**
 * A hand that is late stays late for a few taps, so neighbouring taps say the
 * same thing twice. The line is trusted that much less than if each tap were a
 * witness of its own.
 */
const LINGER = 1.8;
/** Two taps closer than this share of a beat are one tap that bounced. */
const BOUNCE = 0.5;
/** More beats than this without a tap are a pause. */
const PAUSE = 3;

/** A tap, and the number of the beat it was on. */
interface Tap {
  k: number;
  t: number;
}

export const bpmOf = ({ ms }: Pick<Beat, 'ms'>): number => 60_000 / ms;

/**
 * Which beat each tap was on, counted from the first. A beat that was left out
 * is counted, a bounce is not. Over a long pause, such as the verse between the
 * taps before it and the taps after it, the taps so far have to say how many
 * beats went by: the gap between two of them is not known well enough for that.
 * So many `more` are counted over the longest pause.
 */
function numbered(times: readonly number[], more: number): Tap[] {
  const gaps = times.slice(1).map((t, i) => t - times[i]!);
  const gap = median(gaps);
  const longest = gaps.reduce((best, one, i) => (one > gaps[best]! ? i : best), 0) + 1;
  const out: Tap[] = [];
  for (const [i, t] of times.entries()) {
    const last = out.at(-1);
    if (!last) {
      out.push({ k: 0, t });
      continue;
    }
    if (t - last.t < BOUNCE * gap) continue;
    const line = t - last.t > PAUSE * gap && out.length >= LEAST_TAPS ? lineThrough(out) : null;
    const k = line ? (t - line.first) / line.ms : last.k + (t - last.t) / gap;
    const extra = line && i === longest ? more : 0;
    out.push({ k: Math.max(last.k + 1, Math.round(k) + extra), t });
  }
  return out;
}

/** The line through some taps. */
function lineThrough(taps: readonly Tap[]): Beat {
  const n = taps.length;
  const middle = taps.reduce((sum, { k }) => sum + k, 0) / n;
  const at = taps.reduce((sum, { t }) => sum + t, 0) / n;
  const width = taps.reduce((sum, { k }) => sum + (k - middle) ** 2, 0);
  const ms = taps.reduce((sum, { k, t }) => sum + (k - middle) * (t - at), 0) / width;
  const first = at - middle * ms;
  const off = taps.reduce((sum, { k, t }) => sum + (t - first - k * ms) ** 2, 0);
  const { spread, worth } = USUAL;
  return {
    first,
    ms,
    spread: Math.sqrt((worth * spread ** 2 + off) / (worth + n - 2)),
    taps: n,
    last: taps.at(-1)!.k,
    middle,
    width,
  };
}

/** The beat that somebody has tapped, or null where there is too little to go by. */
export function fitBeat(times: readonly number[], more = 0): Beat | null {
  if (times.length < LEAST_TAPS) return null;
  const taps = numbered(times, more);
  if (taps.length < LEAST_TAPS) return null;
  const line = lineThrough(taps);
  // A tap that has nothing to do with the others would bend the line. Without it, it is drawn once more.
  const near = taps.filter(({ k, t }) => Math.abs(t - line.first - k * line.ms) < 3 * line.spread);
  if (near.length === taps.length || near.length < LEAST_TAPS) return line;
  return lineThrough(near);
}

/** A beat as it may have been, and how much the taps speak against it: the logarithm of how much less likely they make it. */
export interface MaybeBeat {
  beat: Beat;
  against: number;
}

/** So many beats more or fewer may have gone by in a pause than the taps before it say. */
const MISCOUNTS = [0, -1, 1, -2, 2];
/** What the taps speak against this much is no longer looked at. */
const RULED_OUT = 8;

/**
 * Eight taps do not say to the beat how many beats go by in the sixteen bars
 * after them. So where the beat was tapped before a verse and again after it,
 * these are all the ways to count what lies between. Each comes with a slightly
 * different speed, and the syllables of the verse will fit only one of them.
 */
export function possibleBeats(times: readonly number[]): MaybeBeat[] {
  const found: MaybeBeat[] = [];
  for (const more of MISCOUNTS) {
    const beat = fitBeat(times, more);
    // Without a pause there is nothing to miscount.
    if (!beat || found.some((one) => one.beat.ms === beat.ms)) continue;
    const against = ((USUAL.worth + beat.taps - 2) * Math.log(beat.spread)) / LINGER ** 2;
    found.push({ beat, against });
  }
  const least = Math.min(...found.map(({ against }) => against));
  return found
    .map(({ beat, against }) => ({ beat, against: against - least }))
    .filter(({ against }) => against < RULED_OUT);
}

/** The same line with so many beats in the time of one, or, for less than 1, with one in the time of several. */
export const fasterBeat = (beat: Beat, by: number): Beat => ({
  ...beat,
  ms: beat.ms / by,
  last: beat.last * by,
  middle: beat.middle * by,
  width: beat.width * by ** 2,
});

/** When a beat comes, in milliseconds. Beats between beats are fractions. */
export const momentOf = ({ first, ms }: Pick<Beat, 'first' | 'ms'>, beat: number): number =>
  first + beat * ms;

/** How exactly the moment of a beat is known, in milliseconds: the true one lies within twice this in 95 of 100 cases. */
export function errorAt({ spread, taps, middle, width }: Beat, beat: number): number {
  return LINGER * spread * Math.sqrt(1 / taps + (beat - middle) ** 2 / width);
}

/** How far syllables as a whole may lie from the beat, for no other reason than that a hand is never equally late twice, in milliseconds. */
const HAND = 40;
/** A verse whose place is not known within this share of a slot might as well lie one slot further on. */
const SURE = 0.45;

/**
 * For how many bars, begun after the last tap, the beat is known well enough.
 * What counts is how well it is known in the middle of them: the syllables
 * themselves keep the two ends straight.
 */
export function barsAhead(beat: Beat, cut = 4, most = 32): number {
  const allowed = (SURE * beat.ms) / cut;
  let bars = 0;
  while (bars < most && Math.hypot(errorAt(beat, beat.last + 2 * (bars + 1)), HAND) < allowed)
    bars += 1;
  return bars;
}
