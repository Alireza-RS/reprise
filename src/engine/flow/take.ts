// Taking a flow down, tap by tap. First the beat, until it is known. Then the
// syllables, for so many bars, counted from the first of them. And where that
// did not settle which slots they fall on, the beat again.

import { fasterBeat, fitBeat, momentOf, possibleBeats, type Beat } from './beat';
import { BEATS, MOST_BARS, type Taken } from './flow';
import { clean, isHurried, likeliest, type Hand } from './snap';

export interface Take {
  /** How many bars are wanted. Null: until it is stopped, or nothing more is tapped. */
  bars: number | null;
  /** The taps on the beat and on the syllables, in milliseconds on one clock. */
  beats: readonly number[];
  syllables: readonly number[];
  /** The beat, once it is known. */
  beat: Beat | null;
  /** The app keeps the beat itself, and knows it exactly. */
  isOwn: boolean;
  /** The bars that are taken down: from which beat on, and up to which. Null before the first syllable. */
  span: { from: number; to: number } | null;
}

/** While it is taken down a beat has four slots. */
const SLOTS = 4;
/** Many a verse begins a little before its first bar line. A first syllable from this slot of a bar on is such an upbeat. */
const UPBEAT = 12;
/** Nobody waits this many beats after a first syllable: it was a slip, and the verse begins with the next. */
const SLIP = 8;
/** After so many beats without a syllable a verse with no end chosen is over. */
const SILENCE = 16;
/** Taps on the beat further apart than this are no beat, in milliseconds. */
const SLOWEST = 2500;
/** A tap this far from where the beat would be, after a pause of so many beats, belongs to another one. */
const ELSEWHERE = { off: 0.2, pause: 3 } as const;

export const newTake = (bars: number | null, own: Beat | null = null): Take => ({
  bars,
  beats: [],
  syllables: [],
  beat: own,
  isOwn: own !== null,
  span: null,
});

/** The beat of a drum that the app plays: it is where the app has put it. */
export const exactBeat = (first: number, ms: number): Beat => ({
  first,
  ms,
  spread: 2,
  taps: 64,
  last: 0,
  middle: 0,
  width: 1e9,
});

/** Whether a tap on the beat begins it anew, after another song was put on or the first try was given up. */
function isAnew({ beats, beat }: Take, t: number): boolean {
  const last = beats.at(-1);
  if (last === undefined) return false;
  if (!beat) return t - last > SLOWEST;
  if (t - last < ELSEWHERE.pause * beat.ms) return false;
  const at = (t - beat.first) / beat.ms;
  return Math.abs(at - Math.round(at)) > ELSEWHERE.off;
}

/** A tap on the beat. */
export function tapBeat(take: Take, t: number): Take {
  if (take.isOwn) return take;
  const beats = !take.span && isAnew(take, t) ? [t] : [...take.beats, t];
  return { ...take, beats, beat: fitBeat(beats) };
}

function spanFrom(beat: Beat, t: number, bars: number | null): Take['span'] {
  const slot = Math.round(((t - beat.first) / beat.ms) * SLOTS);
  const wide = BEATS * SLOTS;
  const bar = Math.floor(slot / wide);
  const isUpbeat = slot - bar * wide >= UPBEAT;
  const most = Math.min(bars ?? MOST_BARS, MOST_BARS - (isUpbeat ? 1 : 0));
  return { from: bar * BEATS, to: (bar + (isUpbeat ? 1 : 0) + most) * BEATS };
}

/** A tap on a syllable. It counts once the beat is known, and up to the end. */
export function tapSyllable(take: Take, t: number): Take {
  const { beat, bars, syllables } = take;
  if (!beat || (take.span && t > endOf(take)!)) return take;
  const last = syllables.at(-1);
  if (last === undefined || (syllables.length === 1 && t - last > SLIP * beat.ms))
    return { ...take, syllables: [t], span: spanFrom(beat, t, bars) };
  return { ...take, syllables: [...syllables, t] };
}

/** When the verse is over: half a slot after its last bar, for a tap that comes late. Null before it has begun. */
export function endOf({ beat, span, bars, syllables }: Take): number | null {
  if (!beat || !span) return null;
  const end = momentOf(beat, span.to + 0.5 / SLOTS);
  return bars === null ? Math.min(end, syllables.at(-1)! + SILENCE * beat.ms) : end;
}

/** The bar that is under way, from 1, and how many there will be. An upbeat is a bar of its own. */
export function barAt({ beat, span }: Take, t: number): { bar: number; of: number } | null {
  if (!beat || !span) return null;
  const of = (span.to - span.from) / BEATS;
  const bar = Math.floor(((t - beat.first) / beat.ms - span.from) / BEATS) + 1;
  return { bar: Math.min(of, Math.max(1, bar)), of };
}

/**
 * The taps that belong to the bars wanted, and the beat under them, on a clock
 * that begins with that beat. Null where there are none. How the beat is counted
 * is settled here, where the syllables can have their say: how many beats went by
 * between the taps before the verse and those after it, and whether only every
 * other beat was tapped.
 */
export function takenFrom(take: Take, hand?: Hand): Taken | null {
  const { span, syllables } = take;
  if (!take.beat || !span) return null;
  const faster = isHurried(take.beat, clean(syllables)) ? 2 : 1;
  const ways = take.isOwn ? [{ beat: take.beat, against: 0 }] : possibleBeats(take.beats);
  const beat = likeliest(
    ways.map((way) => ({ ...way, beat: fasterBeat(way.beat, faster) })),
    syllables,
    hand,
  );
  const end = momentOf(beat, faster * (span.to - 0.5 / SLOTS));
  const tenth = (ms: number) => Math.round(ms * 10) / 10;
  const taps = syllables.filter((t) => t < end).map((t) => tenth(t - beat.first));
  if (taps.length === 0) return null;
  return { beat: { ...beat, first: 0 }, taps, ...(hand ? { hand } : {}) };
}
