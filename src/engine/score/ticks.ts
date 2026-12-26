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
