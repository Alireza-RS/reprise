// A whole recording, from its sound to its notes.
//
// The reading of the stretches is nearly all of the work, and no stretch needs
// another one. So as many of them are read at once as there are helpers. The
// rest has to see everything together, and takes a second or two even for a
// long song.

import type { Heard } from './reading';
import type { Work, Works } from './ear';
import { Gathered, loudestIn, stretchAt, stretchesOf } from './net';
import type { SoFar } from './live';
import { looksAt, slowerBy } from './tuning';

/** Whoever does the pieces of work (see audio/ears.ts). */
export interface Helpers {
  readonly count: number;
  do<W extends Work>(work: W, given: Works[W]['given']): Promise<Works[W]['made']>;
}

/** What can be followed while it goes on. */
export interface Follows {
  /** The recording's tuning is known, in cents, and its picture is about to fill. */
  onBegin?: (activity: Gathered, slower: number, cents: number) => void;
  /** One more stretch is in the picture: so many of all. */
  onStretch?: (done: number, all: number) => void;
}

export interface Whole {
  activity: Gathered;
  /** So much slower than it is the sound was read: a time in it is a time in the picture divided by this. */
  slower: number;
  cents: number;
  heard: Heard;
}

/** Listens to a whole recording. `known` are stretches of it that were read already, while it was made. */
export async function takeDown(
  sound: Float32Array,
  helpers: Helpers,
  { onBegin, onStretch }: Follows = {},
  known: ReadonlyMap<number, SoFar['certain'][number]> = new Map(),
): Promise<Whole> {
  const cents = await helpers.do('tuning', { looks: looksAt(sound) });
  const slower = slowerBy(cents);
  const activity = new Gathered(sound.length, slower);
  const all = stretchesOf(sound.length, slower);
  onBegin?.(activity, slower, cents);
  const loudest = loudestIn(sound);

  let next = 0;
  let done = 0;
  const some = async () => {
    while (next < all) {
      const index = next;
      next += 1;
      const read =
        (slower === 1 ? known.get(index) : undefined) ??
        (await helpers.do('stretch', { sound: stretchAt(sound, index, slower), loudest }));
      activity.put(index, read);
      done += 1;
      onStretch?.(done, all);
    }
  };
  // Two for each helper: so there is always a stretch ready when one is done.
  await Promise.all(Array.from({ length: 2 * helpers.count }, some));
  return { activity, slower, cents, heard: await helpers.do('notes', { activity, slower }) };
}
