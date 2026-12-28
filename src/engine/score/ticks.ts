// How time is counted on a page.

/**
 * Time is counted in whole-number ticks so that triplets and dotted notes add
 * up exactly, down to a sixty-fourth note with two dots. 20160 ticks make a
 * quarter note.
 */
export const TICKS_PER_QUARTER = 20160;
export const TICKS_PER_WHOLE = TICKS_PER_QUARTER * 4;
/** Lengths that differ by less than this are the same: eleven notes in a beat have no whole number of ticks. */
export const HAIR = TICKS_PER_WHOLE / 1024;

/** Beat length in ticks for a time signature: compound metres count dotted beats. */
export function beatTicksFor(meter: { num: number; den: number }): number {
  let multiplier = 1;
  if (
    meter.den === 8 &&
    (meter.num === 6 || meter.num === 9 || meter.num === 12 || meter.num === 3)
  ) {
    multiplier = 3;
  } else if (meter.den === 8 && (meter.num === 5 || meter.num === 7)) {
    multiplier = 2;
  }
  return Math.round((multiplier / meter.den) * TICKS_PER_WHOLE);
}
