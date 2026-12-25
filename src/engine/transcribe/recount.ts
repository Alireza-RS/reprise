// What a listener says about the beat is seldom that it lies elsewhere. Mostly
// it is counted in another way: twice as fast, every third of them, or on those
// in between. The notes know better than a finger where the beats lie, and they
// know it up to the end. So the beats that were found are cut into their parts,
// and of these parts the ones are taken that the listener counts.

import { signsOf, WEIGHTS } from './bars';
import { beatAt, middle, paceOf, perMinute, type Beats, type Halving, type Known } from './beats';
import type { HeardNote } from './notes';

/** Into so many parts a beat falls. */
const PARTS: Readonly<Record<Halving, number>> = { two: 2, three: 3 };
/** A pace said by somebody, or tapped, may be off by this share. */
const ROUGHLY = 0.05;
const TAPPED = 0.12;
/** So far may a finger be off, in parts of a beat: always, by being late or early, and from tap to tap. */
const LATE = 0.42;
const UNEVEN = 0.24;

/**
 * Into how many parts a beat falls that is made of so many parts of the old
 * ones: "2/3" is three halves of a beat. What is not here nobody counts.
 */
const COUNTED: Readonly<Record<string, Halving>> = {
  '2/1': 'two',
  '2/2': 'two',
  '2/3': 'three',
  '2/4': 'two',
  '2/6': 'three',
  '2/8': 'two',
  '3/1': 'two',
  '3/2': 'two',
  '3/3': 'three',
  '3/6': 'two',
  '3/9': 'three',
  '3/12': 'two',
};

/** Every so-manyth part from one of them on, from before the first beat to behind the last one. */
function taken(at: readonly number[], each: number, step: number, first: number): number[] {
  const last = at.length - 1;
  /** When a part comes. Before the first beat and after the last one they go on as they were. */
  const when = (part: number) => {
    const beat = part / each;
    const from = Math.max(0, Math.min(last - 1, Math.floor(beat)));
    return at[from]! + (beat - from) * (at[from + 1]! - at[from]!);
  };
  const out: number[] = [];
  let part = first > 0 ? first - step : first;
  for (; part < last * each; part += step) out.push(when(part));
  out.push(when(part));
  return out;
}

/** How much the beats look like those on which something happens. */
function weightOf(at: readonly number[], notes: readonly HeardNote[]): number {
  const signs = signsOf(at, notes);
  const all = signs.map((row) => row.reduce((sum, x, i) => sum + x * WEIGHTS.signs[i]!, 0));
  return all.reduce((sum, x) => sum + x, 0) / all.length;
}

/** Which of the parts were tapped, or null where the taps lie somewhere else. */
function tapped(taps: readonly number[], at: readonly number[], each: number) {
  const places = taps.map((tap) => beatAt(at, tap) * each);
  const gap = middle(places.slice(1).map((place, i) => place - places[i]!));
  const step = Math.round(gap);
  if (step < 1 || Math.abs(gap / step - 1) > TAPPED) return null;
  /** How far each tap is from the nearest of the parts that are counted. */
  const off = (first: number) =>
    places.map((place) => place - first - step * Math.round((place - first) / step));
  const fits = Array.from({ length: step }, (_, first) => {
    const far = off(first);
    const late = far.reduce((sum, x) => sum + x, 0) / far.length;
    const uneven = Math.sqrt(far.reduce((sum, x) => sum + (x - late) ** 2, 0) / far.length);
    return { first, late: Math.abs(late), uneven };
  });
  const best = fits.reduce((a, b) => (b.late + b.uneven < a.late + a.uneven ? b : a));
  return best.late < LATE && best.uneven < UNEVEN ? { step, first: best.first } : null;
}

/**
 * The beats as the listener counts them, taken out of those that were found,
 * or null where it is another beat altogether.
 */
export function recounted(found: Beats, known: Known, notes: readonly HeardNote[]): Beats | null {
  const { at } = found;
  const each = PARTS[found.parts];
  const taps = known.taps ?? [];
  let step = each;
  let first = 0;
  if (paceOf(taps) !== null) {
    const these = tapped(taps, at, each);
    if (!these) return null;
    ({ step, first } = these);
  } else if (known.pace) {
    const wanted = (each * found.bpm) / known.pace;
    step = Math.round(wanted);
    if (step < 1 || Math.abs(wanted / step - 1) > ROUGHLY) return null;
    // Which of them it is, the notes say. Where whole beats are put together it is one of these.
    const by = step % each === 0 ? each : 1;
    let most = -Infinity;
    for (let one = 0; one < step; one += by) {
      const weight = weightOf(taken(at, each, step, one), notes);
      if (weight > most) [most, first] = [weight, one];
    }
  }
  const parts = COUNTED[`${each}/${step}`];
  if (!parts) return null;
  const beats = step === each && first === 0 ? at : taken(at, each, step, first);
  return { ...found, at: [...beats], bpm: perMinute(beats), parts: known.parts ?? parts };
}
