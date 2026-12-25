// Taking a flow down, tap by tap. First the beat, until it is known. Then the
// syllables, for so many bars, counted from the first of them. The beat goes along
// with them (see follow), so that it is still the right one after a whole song.
// And where that did not settle which slots they fall on, the beat again.

import { fasterBeat, fitBeat, momentOf, type Beat } from './beat';
import { BEATS, MOST_BARS, type Taken } from './flow';
import { goOn, pieceEnd, setOut, type Tapped, type Trail } from './follow';
import { clean, cutOf, FOLLOWS, isHurried, type Hand } from './snap';

export interface Take {
  /** How many bars are wanted. Null: until it is stopped, or nothing more is tapped for so many beats. */
  bars: number | null;
  patience: number;
  /** The taps on the beat and on the syllables, in milliseconds on one clock. */
  beats: readonly number[];
  syllables: readonly number[];
  /** The beat, once it is known: where it goes now. */
  beat: Beat | null;
  /** The app keeps the beat itself, and knows it exactly. */
  isOwn: boolean;
  /** The bars that are taken down: from which beat on, and up to which. Null before the first syllable. */
  span: { from: number; to: number } | null;
  /** The verse so far, laid down piece by piece, and how many times as fast as it was tapped the beat is counted there. */
  trail: (Trail & { faster: number }) | null;
  /** What has been tapped since the last piece was complete. */
  waiting: readonly Tapped[];
}

/** While it is taken down a beat has four slots. */
const SLOTS = 4;
/** Many a verse begins a little before its first bar line. A first syllable from this slot of a bar on is such an upbeat. */
const UPBEAT = 12;
/** Nobody waits this many beats after a first syllable: it was a slip, and the verse begins with the next. */
const SLIP = 8;
/** After so many beats without a tap a verse with no end chosen is over, and a whole song. */
export const SILENCE = 16;
export const LONG_SILENCE = 64;
/** Taps on the beat further apart than this are no beat, in milliseconds. */
const SLOWEST = 2500;
/** A tap this far from where the beat would be, after a pause of so many beats, belongs to another one. */
const ELSEWHERE = { off: 0.2, pause: 3 } as const;

export const newTake = (
  bars: number | null,
  own: Beat | null = null,
  patience = SILENCE,
): Take => ({
  bars,
  patience,
  beats: [],
  syllables: [],
  beat: own,
  isOwn: own !== null,
  span: null,
  trail: null,
  waiting: [],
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

/** One more tap of a verse that is under way. After every few bars the beat is known anew. */
function goesAlong(take: Take, one: Tapped): Take {
  const { trail, waiting, beat } = take;
  const end = waiting[0] && pieceEnd(trail ?? setOut(beat!, SLOTS), waiting[0].t);
  if (end === undefined || one.t < end) return { ...take, waiting: [...waiting, one] };
  let begun = trail;
  if (!begun) {
    const syllables = waiting.filter(({ isStroke }) => !isStroke).map(({ t }) => t);
    const faster = isHurried(beat!, syllables) ? 2 : 1;
    const counted = fasterBeat(beat!, faster);
    begun = { ...setOut(counted, cutOf(counted, syllables)), faster };
  }
  const next = { ...goOn(begun, waiting), faster: begun.faster };
  return {
    ...take,
    trail: next,
    waiting: [one],
    beat: take.isOwn ? beat : fasterBeat(next.line, 1 / next.faster),
  };
}

/** A tap on the beat. While a verse is under way it says where the beat is by now. */
export function tapBeat(take: Take, t: number): Take {
  if (take.isOwn) return take;
  if (take.span)
    return goesAlong(
      { ...take, beats: [...take.beats, t] },
      { t: t + FOLLOWS.late, isStroke: true },
    );
  const beats = isAnew(take, t) ? [t] : [...take.beats, t];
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

/** The taps on the beat that came before the verse, and those that came since. */
function strokesOf({ beats, syllables }: Take) {
  const begun = syllables[0] ?? Infinity;
  return { before: beats.filter((t) => t < begun), since: beats.filter((t) => t >= begun) };
}

/** A tap on a syllable. It counts once the beat is known, and up to the end. */
export function tapSyllable(take: Take, t: number): Take {
  const { beat, bars, syllables } = take;
  if (!beat || (take.span && t > endOf(take)!)) return take;
  const last = syllables.at(-1);
  const isSlip = syllables.length === 1 && t - last! > SLIP * beat.ms;
  if (last !== undefined && !isSlip)
    return goesAlong({ ...take, syllables: [...syllables, t] }, { t, isStroke: false });
  // Whatever was tapped on the beat up to now came before the verse.
  const known = take.isOwn ? beat : fitBeat(take.beats)!;
  const first: Take = { ...take, beat: known, trail: null, waiting: [], syllables: [t] };
  return goesAlong({ ...first, span: spanFrom(known, t, bars) }, { t, isStroke: false });
}

/** When the verse is over: half a slot after its last bar, for a tap that comes late. Null before it has begun. */
export function endOf(take: Take): number | null {
  const { beat, span, bars, patience, syllables } = take;
  if (!beat || !span) return null;
  const end = momentOf(beat, span.to + 0.5 / SLOTS);
  if (bars !== null) return end;
  const last = Math.max(syllables.at(-1)!, strokesOf(take).since.at(-1) ?? 0);
  return Math.min(end, last + patience * beat.ms);
}

/** How far the verse has got at a moment, in slots from its first bar on, as well as that is known while it is taken down. Null before it has begun. */
export const slotAt = ({ beat, span }: Take, t: number): number | null =>
  beat && span ? ((t - beat.first) / beat.ms - span.from) * SLOTS : null;

/** The bar that is under way, from 1, and how many there will be. An upbeat is a bar of its own. */
export function barAt(take: Take, t: number): { bar: number; of: number } | null {
  const slot = slotAt(take, t);
  if (slot === null) return null;
  const of = (take.span!.to - take.span!.from) / BEATS;
  const bar = Math.floor(slot / (BEATS * SLOTS)) + 1;
  return { bar: Math.min(of, Math.max(1, bar)), of };
}

/**
 * The taps that belong to the bars wanted, on a clock that begins with the beat as
 * it was tapped before them. Null where there are none. The syllables have their
 * say here whether only every other beat was tapped.
 */
export function takenFrom(take: Take, hand?: Hand): Taken | null {
  const { span, syllables, beat } = take;
  if (!beat || !span) return null;
  const { before, since } = strokesOf(take);
  const known = take.isOwn ? beat : fitBeat(before)!;
  const counted = isHurried(known, clean(syllables)) ? fasterBeat(known, 2) : known;
  const end = momentOf(beat, span.to - 0.5 / SLOTS);
  const { first } = counted;
  const tenth = (t: number) => Math.round((t - first) * 10) / 10;
  const taps = syllables.filter((t) => t < end).map(tenth);
  if (taps.length === 0) return null;
  return {
    beat: { ...counted, first: 0 },
    taps,
    ...(since.length > 0 ? { strokes: since.map(tenth) } : {}),
    ...(hand ? { hand } : {}),
  };
}
