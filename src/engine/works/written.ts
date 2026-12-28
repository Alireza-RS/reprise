// The notes of a page as they are written, counted in quarter notes from its
// beginning: what is said about the lines of a piece is counted from these,
// and not from how somebody plays them. A player is a little early here and a
// little late there, and two notes that are written on the same beat would
// not begin at the same moment.

import type { Spot } from '../player/piece';
import { beatTicksFor, TICKS_PER_QUARTER } from '../score/score';
import { barLength, barNumber, inForce, sounding, type Sheet } from '../score/sheet';
import type { Place } from './lines';

/** Every voice of a page: its notes in order, a quarter note being 1. */
export function writtenOf(sheet: Sheet): Spot[][] {
  const out: Spot[][] = sheet.voices.map(() => []);
  for (const { voice, midi, start, dur } of sounding(sheet))
    out[voice]?.push({ at: start / TICKS_PER_QUARTER, dur: dur / TICKS_PER_QUARTER, high: midi });
  for (const notes of out) notes.sort((a, b) => a.at - b.at || a.high - b.high);
  return out;
}

/** How many quarter notes lie before a place, where its bar stands for the first time. Not a number where the page has no such bar. */
export function quartersTo(sheet: Sheet, { bar, beats }: Place): number {
  const holds = inForce(sheet);
  let ticks = 0;
  for (const [b, one] of sheet.bars.entries()) {
    if (barNumber(sheet, b) === bar)
      return (ticks + beats * beatTicksFor(holds[b]!.meter)) / TICKS_PER_QUARTER;
    ticks += barLength(one);
  }
  return NaN;
}

/** The place at which so many quarter notes of a page are over: the bar by its printed number, and the beats of it. */
export function placeAt(sheet: Sheet, quarters: number): Place {
  const holds = inForce(sheet);
  const ticks = quarters * TICKS_PER_QUARTER;
  let before = 0;
  for (const [b, one] of sheet.bars.entries()) {
    const long = barLength(one);
    // (What lies past the last bar is counted on in that bar.)
    if (ticks < before + long - 1e-6 || b === sheet.bars.length - 1)
      return { bar: barNumber(sheet, b), beats: (ticks - before) / beatTicksFor(holds[b]!.meter) };
    before += long;
  }
  return { bar: 0, beats: 0 };
}
