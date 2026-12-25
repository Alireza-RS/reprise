// How a pattern sounds: each chord with its root below, twice through and then
// home, so that the ear hears where all of it leads.

import { playSequence, type Sequence } from '../../audio/engine';
import { homeOf, type Degree } from '../../engine/music/degrees';
import type { Key } from '../../engine/music/scales';
import { voiced } from '../../engine/music/voices';

/** How long a chord lasts, in seconds. */
export const CHORD_SECONDS = 1.1;

export function hearPattern(
  pattern: readonly Degree[],
  key: Key,
  /** Told which chord of the pattern begins to sound. Null for the one that ends it all, and when it is over. */
  onChord: (index: number | null) => void,
  onEnd: () => void,
): Sequence {
  const home = homeOf(key.mode);
  const last = pattern.at(-1)!;
  const isHome = last.at === home.at && last.kind === home.kind;
  const row = [...pattern, ...pattern, ...(isHome ? [] : [home])];
  return playSequence(
    voiced(row, key).map(({ bass, hand }, i) => ({
      at: i * CHORD_SECONDS,
      dur: (i === row.length - 1 ? 1.8 : 0.96) * CHORD_SECONDS,
      midi: [bass, ...hand],
    })),
    {
      gain: 0.34,
      onNote: (i) => onChord(i < 2 * pattern.length ? i % pattern.length : null),
      onEnd,
    },
  );
}
