// From taps to slots.
//
// The bar is cut into equal slots, four to a beat or three, and every syllable
// belongs to the slot it was tapped nearest to. Three things stand in the way.
// The beat was tapped by hand and runs on into bars where nobody tapped it, so
// it drifts. A hand is a little later on a syllable than on a beat, because it
// has to follow the voice. And two quick syllables may both lie nearest to the
// same slot. So the slots are first laid under the syllables where they fit
// best, not further from the tapped beat than the beat is uncertain. Then the
// taps are shared out over the slots together, one to a slot and in order.

import { errorAt, momentOf, type Beat } from './beat';

/** Into how many slots a beat is cut. */
export type Cut = 4 | 3;

export interface Snapped {
  /** The slot of each tap, counted from the first beat that was tapped. */
  slots: number[];
  /** How far each tap lay behind its slot, in milliseconds. Less than nothing is ahead of it. */
  off: number[];
  /** When slot 0 was, and how long a slot is, as they fit the syllables. */
  first: number;
  ms: number;
  /** How far the syllables as a whole came after the beat as it was tapped, in milliseconds. */
  late: number;
  /** How well it fits. The higher of two fits to the same taps is the better one, by its logarithm. */
  fit: number;
  /** Whether all of it one slot earlier or later would be clearly worse. The taps fit there just as well: only the beat can tell. */
  sure: boolean;
  /** By how much it would be worse, as a logarithm. */
  margin: number;
  /** How far the middle of it might have lain from where the beat had said, in milliseconds. */
  doubt: number;
}

/** How far a tapped syllable usually lies from its slot, in milliseconds, and as a share of a slot at most. */
const SCATTER = 28;
const SCATTER_SHARE = 0.22;
/** How much later than on beats a hand is on syllables, and how far that may differ, in milliseconds. */
export interface Hand {
  late: number;
  spread: number;
}
/** Any hand, following a voice on a record. */
export const FOLLOWS: Hand = { late: 15, spread: 40 };
/** So much likelier than one slot earlier or later the whole of it has to be to count as sure, as a logarithm. */
export const SURELY = 1;
/** The share of taps that belong nowhere. */
const STRAY = 0.05;
/** Taps closer together than this are one that bounced, in milliseconds. Two quick syllables under two fingers are further apart. */
const BOUNCE = 30;

/** Takes out taps that bounced. */
export function clean(times: readonly number[]): number[] {
  const out: number[] = [];
  for (const t of [...times].sort((a, b) => a - b))
    if (out.length === 0 || t - out.at(-1)! >= BOUNCE) out.push(t);
  return out;
}

/** Places are tried this far from each other, in milliseconds, at either end of the syllables too. */
const FINE = 6;
const steps = (reach: number): number => Math.max(1, Math.ceil(reach / FINE));

/** The syllables as a whole this much later than the beat, and each beat this much longer than it was tapped. */
interface Tried {
  p: number;
  b: number;
  fit: number;
}

/** Between the middle of a slot and its edge so many places are told apart. */
const SHARES = 200;

/** How well a tap fits that lies this share of the way from its slot to the edge of it, as a logarithm. Worked out once: it is looked up a million times. */
export function fitBySlotShare(slotMs: number, scatter: number, cut: Cut): Float64Array {
  const near = (1 - STRAY) / (cut * scatter * Math.sqrt(2 * Math.PI));
  const stray = STRAY / (cut * slotMs);
  return Float64Array.from({ length: SHARES + 1 }, (_, i) => {
    const d = (i / SHARES) * (slotMs / 2);
    return Math.log(near * Math.exp(-(d ** 2) / (2 * scatter ** 2)) + stray);
  });
}

/**
 * What is known before a single syllable is looked at: how far the middle of
 * them may lie from where the beat says, and how much longer or shorter a beat
 * may be than it was tapped. The two hang together: a beat that is longer puts
 * everything after it later.
 */
export function doubt(beat: Beat, centre: number, hand: Hand) {
  const slope = errorAt({ ...beat, taps: Infinity }, beat.middle + 1);
  // Beyond the last tap the music may change its speed, and what it gains or loses adds up.
  const [alone, wander] = [Math.max(0, centre - beat.last), (beat.wander ?? 0) ** 2];
  const length = slope ** 2 + wander * alone;
  const lean = slope ** 2 * (centre - beat.middle) + (wander * alone ** 2) / 2;
  const place = errorAt(beat, centre) ** 2 + (wander * alone ** 3) / 3 + hand.spread ** 2;
  const det = place * length - lean ** 2;
  return {
    /** How far the middle may lie off, and the length of a beat once that is known. */
    place: Math.sqrt(place),
    bend: Math.sqrt(det / place),
    /** What a middle that lies off by one makes likely for the length of a beat. */
    pull: lean / place,
    /** How unlikely the two are together, as a logarithm: nothing for what is likeliest. */
    unlikely(shift: number, b: number): number {
      const p = shift - hand.late;
      return (length * p ** 2 - 2 * lean * p * b + place * b ** 2) / (2 * det);
    },
  };
}

export function snap(beat: Beat, taps: readonly number[], cut: Cut, hand = FOLLOWS): Snapped {
  const centre = taps.reduce((sum, t) => sum + (t - beat.first) / beat.ms, 0) / taps.length;
  const slotMs = beat.ms / cut;
  const scatter = Math.min(SCATTER, SCATTER_SHARE * slotMs);
  const { place, bend, pull, unlikely } = doubt(beat, centre, hand);
  const fits = fitBySlotShare(slotMs, scatter, cut);
  const from = taps.map((t) => t - momentOf(beat, centre));
  const longest = from.reduce((most, t) => Math.max(most, Math.abs(t)), 0) / beat.ms;
  const tried: Tried[] = [];
  // More than half a slot to either side is the next slot, and a worse reason for the same picture.
  const reach = Math.min(3 * place, slotMs / 2);
  const [across, along] = [steps(reach), steps(3 * bend * longest)];
  for (let i = -across; i <= across; i += 1)
    for (let j = -along; j <= along; j += 1) {
      const p = hand.late + (i / across) * reach;
      // Around what the shift itself makes likely.
      const b = pull * (p - hand.late) + (j / along) * 3 * bend;
      let fit = -unlikely(p, b);
      for (const t of from) {
        const x = ((t - p) / (beat.ms + b) + centre) * cut;
        fit += fits[Math.round(Math.abs(x - Math.round(x)) * 2 * SHARES)]!;
      }
      tried.push({ fit, p, b });
    }
  const best = tried.reduce((one, other) => (other.fit > one.fit ? other : one));
  // What else it could be: all of it one slot earlier or later, where the taps fit just as well,
  // or a beat a little faster or slower, with other slots at the two ends.
  const apart = ({ p, b }: Tried) => Math.abs(p - best.p) + Math.abs(b - best.b) * longest;
  let other = -Infinity;
  for (const one of tried) {
    const { p, b, fit } = one;
    const beside = Math.min(unlikely(p - slotMs, b), unlikely(p + slotMs, b));
    other = Math.max(other, fit + unlikely(p, b) - beside);
    if (apart(one) > slotMs / 2) other = Math.max(other, fit);
  }
  const ms = (beat.ms + best.b) / cut;
  const first = momentOf(beat, centre) + best.p - centre * cut * ms;
  const slots = shareOut(taps.map((t) => (t - first) / ms));
  const margin = best.fit - other;
  return {
    slots,
    off: taps.map((t, i) => t - first - slots[i]! * ms),
    first,
    ms,
    late: best.p,
    fit: best.fit,
    sure: margin > SURELY,
    margin,
    doubt: place,
  };
}

/** Places further apart than this do not get into each other's way, in slots. */
const APART = 1.5;

/** One slot for each place, in the same order and none used twice, so that all together lie as near as they can. */
export function shareOut(places: readonly number[]): number[] {
  // Run by run: a whole song at once would take minutes and not milliseconds.
  const runs: { from: number; slots: number[] }[] = [];
  let from = 0;
  for (let to = 1; to <= places.length; to += 1) {
    if (to < places.length && places[to]! - places[to - 1]! <= APART) continue;
    let run = { from, slots: shareOneRun(places.slice(from, to)) };
    // So crowded that it runs into the one before it: then the two are one.
    while (runs.length > 0 && runs.at(-1)!.slots.at(-1)! >= run.slots[0]!) {
      const { from: earlier } = runs.pop()!;
      run = { from: earlier, slots: shareOneRun(places.slice(earlier, to)) };
    }
    runs.push(run);
    from = to;
  }
  return runs.flatMap(({ slots }) => slots);
}

/** Worked out from left to right: the best way to have come as far as this slot with so many taps. */
function shareOneRun(places: readonly number[]): number[] {
  const low = Math.floor(Math.min(...places)) - places.length;
  const count = Math.ceil(Math.max(...places)) + places.length - low + 1;
  let cost = new Float64Array(count + 1);
  const taken: Uint8Array[] = [];
  for (const place of places) {
    const next = new Float64Array(count + 1).fill(Infinity);
    const takes = new Uint8Array(count + 1);
    for (let s = 1; s <= count; s += 1) {
      const here = cost[s - 1]! + (place - (low + s - 1)) ** 2;
      const before = next[s - 1]!;
      takes[s] = here < before ? 1 : 0;
      next[s] = Math.min(here, before);
    }
    taken.push(takes);
    cost = next;
  }
  const out: number[] = new Array<number>(places.length);
  let s = count;
  for (let i = places.length - 1; i >= 0; i -= 1) {
    while (!taken[i]![s]) s -= 1;
    s -= 1;
    out[i] = low + s;
  }
  return out;
}

/** How much better three slots to a beat have to fit before they are taken instead of four, as a logarithm. */
export const CLEARLY = 4;

/** Four slots to a beat, unless three fit clearly better. */
export function cutOf(beat: Beat, taps: readonly number[], hand?: Hand): Cut {
  return snap(beat, taps, 3, hand).fit - snap(beat, taps, 4, hand).fit > CLEARLY ? 3 : 4;
}

/** Two taps nearer together than this share of a slot do not both fit into the bar as it is cut. */
const CROWDED = 0.7;
/** From this share of such pairs on, it is the bar that is cut too coarsely. */
const MANY = 0.35;

/** Whether the syllables come too fast for four slots to a beat. */
export function isHurried({ ms }: Beat, taps: readonly number[]): boolean {
  const gaps = taps.slice(1).map((t, i) => t - taps[i]!);
  return gaps.length > 0 && gaps.filter((g) => g < (CROWDED * ms) / 4).length / gaps.length > MANY;
}
