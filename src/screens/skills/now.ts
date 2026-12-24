// The map as it is at this moment.

import { catalog, learner, now, prefs } from '../../app/state';
import { hasDrill } from '../../drills/registry';
import { mountain, skillMap, songsOnMap, type Island } from '../../engine/map';
import { currentSong } from '../../engine/session/planner';
import type { SkillDef } from '../../engine/skills/types';

const input = () => ({
  learner: learner(),
  catalog: catalog.value,
  now: now(),
  has: (def: SkillDef) => hasDrill(def.drill),
});

/** The song a page is about: "song/small-waltz", or a part of it on the map, "skills/song.small-waltz.1-4". */
const songOf = (page: string) => /^(?:skills\/)?song[./]([^./]+)/.exec(page)?.[1] ?? '';

/**
 * The songs that have been begun, the notes they need, and all the rest. A
 * song may be looked at before it has been begun, on its own page, and so may
 * its notes. `pages` are those that were gone through on the way here: what
 * they are about is on the map as well.
 */
export function mapNow(pages: readonly string[]): Island[] {
  const current = currentSong(learner(), catalog.value, prefs.value.songId);
  const songs = songsOnMap(learner(), catalog.value, current, pages.map(songOf));
  return skillMap({ ...input(), songs, also: pages.map((page) => page.replace(/^skills\//, '')) });
}

/** One song as a mountain. */
export const mountainNow = (songId: string): Island | null => mountain(songId, input());
