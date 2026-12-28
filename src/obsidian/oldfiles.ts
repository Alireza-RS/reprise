// The recordings that the plugin fetches have a folder of their own inside the
// plugin's folder. Until 1.22.7 they lay beside its code, and the instruments
// were packed as MP3. What lies there still and is the same file as today, as
// the beats are, is brought over, and what the app has no more is taken away.
// An instrument's old file goes once the new one is there and has been looked
// at (see `older` in ./pianofile): the app cannot play it, but nothing should be
// gone before something better has come.
//
// Only files are touched that the plugin itself put there, by the names it gave
// them. In that folder lie its settings too, and whatever its owner keeps there.

import { isTheOne, type PianoFacts } from './pianofile';

/** What the plugin once had and has no more: an instrument that never sounded like one, and the beats before they came apart. */
const GONE: readonly string[] = [
  'saxophone',
  'beat-dark-trap',
  'beat-hard-piano',
  'beat-skip-the-one',
  'beat-soul-sample',
];

/** What the file of some recordings was called at the old place. */
export const oldFileOf = (name: string): string =>
  name === 'piano' ? 'piano.mp3' : `instrument-${name}.mp3`;

/** The folder, as far as this needs it. */
export interface OldShelf {
  list(folder: string): Promise<{ files: string[] }>;
  exists(path: string): Promise<boolean>;
  readBinary(path: string): Promise<ArrayBuffer>;
  rename(from: string, to: string): Promise<void>;
  remove(path: string): Promise<void>;
}

/**
 * Looks at the old place. `facts` says of every file of today by its name what it is, and `placeOf`
 * where it belongs. One that cannot be moved or taken away stays, and is looked at the next time.
 */
export async function bringOver(
  shelf: OldShelf,
  folder: string,
  facts: Readonly<Record<string, PianoFacts>>,
  placeOf: (name: string) => string,
): Promise<void> {
  const names = new Map([...GONE, ...Object.keys(facts)].map((name) => [oldFileOf(name), name]));
  const { files } = await shelf.list(folder);
  for (const path of files) {
    const name = names.get(path.slice(path.lastIndexOf('/') + 1));
    if (name === undefined) continue;
    try {
      const its = facts[name];
      if (!its) await shelf.remove(path);
      else if (
        !(await shelf.exists(placeOf(name))) &&
        (await isTheOne(await shelf.readBinary(path), its))
      )
        await shelf.rename(path, placeOf(name));
    } catch {
      // The next time, then.
    }
  }
}
