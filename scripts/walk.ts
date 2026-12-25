// What scripts/libraries.mjs asks the app itself: the chords of a song as
// numbers in its key. It is the app's own reader that tells them, so that a
// song of the list and the same song once it has been added say the same.

import { songOf } from '../src/engine/files/filesong';
import { readSongFile } from '../src/engine/files/read';
import { writeSheet } from '../src/engine/score/abc';
import { parseScore } from '../src/engine/score/score';
import { homeKey, lettersOf, stepsOf, writeWalk } from '../src/engine/songs/walks';

/** As `readWalk` reads it. Nothing for a song whose chords do not say where home is. */
export async function walkIn(file: Uint8Array): Promise<string> {
  const contents = await readSongFile(file);
  if (contents.kind !== 'songs') return '';
  const score = parseScore(writeSheet(songOf(contents.songs[0]!)).abc);
  const key = homeKey(score);
  if (!key) return '';
  return writeWalk({ mode: key.mode, letters: lettersOf(stepsOf({ ...score, key })) });
}
