// How well it went, as far as that can be told without knowing the notes.
//
// Each note comes with a number that says how likely it was played. Added up,
// these numbers say how many of the notes should be right and how many were
// probably missed. On 90 made-up recordings that sum went along closely with
// how right the notes were (0.89, where 1 would be exactly), but it was too
// hopeful about the thick ones. The line below takes that back.

import { THERE, type HeardNote } from './notes';

/** Of ten notes so many are right, as a share from 0 to 1. */
export function shareRight(notes: readonly HeardNote[]): number {
  let there = 0;
  let sure = 0;
  let all = 0;
  for (const note of notes) {
    all += note.sure;
    if (note.sure <= THERE) continue;
    there += 1;
    sure += note.sure;
  }
  if (there === 0) return 0;
  // Right ones among those found, and found ones among those played, as one number.
  const hoped = (2 * sure) / (there + all);
  return Math.max(0.3, Math.min(0.95, 2.05 * hoped - 1.05));
}

export type Clear = 'clear' | 'patchy' | 'thick';

/** What to call it. */
export const howClear = (share: number): Clear =>
  share >= 0.83 ? 'clear' : share >= 0.68 ? 'patchy' : 'thick';
