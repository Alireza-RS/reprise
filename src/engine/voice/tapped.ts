// A line sung to a record that the app cannot hear. The learner has it in the
// headphones and taps its beat, from the first beat of a bar on and all through
// the line. So the beat is where the taps are, evened out over their
// neighbours, for a finger is less exact than a band. In which of the tapped
// bars the line began is tried out: it fits into one of them only.

import { middle } from './line';
import type { Due } from './phrasing';
import { openingsIn, syllablesAt, type Openness } from './syllables';

/** The beat of a record. */
export interface Pulse {
  /** When a beat fell, in ms, by its number: the first tap is 0. Between two of them, and beyond the last, it goes on as it does there. */
  at: (beat: number) => number;
  /** How many beats the taps went on for. */
  beats: number;
  beatMs: number;
}

/** Of fewer taps nobody can tell a beat. */
export const FEWEST_TAPS = 6;
/** A tap is evened out with so many before and after it. */
const NEIGHBOURS = 4;

export function pulseOf(taps: readonly number[]): Pulse | null {
  const inOrder = [...taps].sort((a, b) => a - b);
  if (inOrder.length < FEWEST_TAPS) return null;
  const beatMs = middle(inOrder.slice(1).map((ms, i) => ms - inOrder[i]!));
  if (!(beatMs > 0)) return null;
  const known = [{ beat: 0, ms: inOrder[0]! }];
  for (const ms of inOrder.slice(1)) {
    const last = known.at(-1)!;
    // One that was left out is counted, and one that came twice is not.
    const steps = Math.round((ms - last.ms) / beatMs);
    if (steps > 0) known.push({ beat: last.beat + steps, ms });
  }
  const beats = known.at(-1)!.beat;
  const at = (beat: number) => {
    const place = Math.min(beats, Math.max(0, beat));
    const near = known.filter((one) => Math.abs(one.beat - place) <= NEIGHBOURS);
    const all = near.length >= 3 ? near : known;
    const [x, y] = [mean(all.map((one) => one.beat)), mean(all.map((one) => one.ms))];
    const across = all.reduce((sum, one) => sum + (one.beat - x) ** 2, 0);
    const along = all.reduce((sum, one) => sum + (one.beat - x) * (one.ms - y), 0);
    return y + (beat - x) * (across > 0 ? along / across : beatMs);
  };
  return { at, beats, beatMs };
}

const mean = (values: readonly number[]) => values.reduce((sum, x) => sum + x, 0) / values.length;

/** A line as it is written, in beats from its first bar line. */
export interface InBeats {
  syllables: readonly { beat: number; beats: number }[];
  beatsPerBar: number;
  bpm: number;
}

/** What it costs to have a syllable that was not heard, and one that is a whole beat away. */
const LOST = 2;
const ASTRAY = 1;
/** Somebody who taps every other beat, or twice in each, has to have more reasons for it. */
const OTHER_BEAT = 0.4;

/** When each syllable was due, by the taps. Null where the line fits nowhere. */
export function dueOnTaps(
  pulse: Pulse,
  { syllables, beatsPerBar, bpm }: InBeats,
  openness: readonly Openness[],
): { due: Due[]; beatMs: number } | null {
  const openings = openingsIn(openness);
  let best: { due: Due[]; beatMs: number; cost: number } | null = null;
  // (How many of the written beats go by with each tap.)
  for (const each of [1, 2, 0.5]) {
    const bar = beatsPerBar / each;
    if (!Number.isInteger(bar)) continue;
    const beatMs = pulse.beatMs / each;
    const strange =
      (each === 1 ? 0 : OTHER_BEAT) + 0.3 * Math.abs(Math.log2(60_000 / beatMs / bpm));
    for (let from = 0; from <= pulse.beats; from += bar) {
      const at = (beat: number) => pulse.at(from + beat / each);
      const due = syllables.map(({ beat, beats }) => ({
        ms: at(beat),
        lengthMs: at(beat + beats) - at(beat),
      }));
      const [first, last] = [due[0]!.ms - 1.5 * beatMs, due.at(-1)!.ms + 1.5 * beatMs];
      const found = syllablesAt(
        due.map(({ ms }) => ms),
        openings.filter(({ ms }) => ms > first && ms < last),
      );
      const costs = found.map((ms, i) =>
        ms === null ? LOST : ASTRAY * Math.min(1.5, Math.abs(ms - due[i]!.ms) / beatMs),
      );
      // What was sung before the line or after it speaks against its being there.
      const outside = openings.filter(({ ms }) => ms < first || ms > last + due.at(-1)!.lengthMs);
      const cost = mean(costs) + strange + outside.length / due.length;
      if (!best || cost < best.cost) best = { due, beatMs, cost };
    }
  }
  return best && best.cost < LOST ? best : null;
}
