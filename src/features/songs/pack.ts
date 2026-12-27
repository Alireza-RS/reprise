// The pieces that come with the app. The web page has them beside it. The
// plugin, which should stay light, fetches them from where its code is kept.

import free from '../../../borrowed/mutopia/list.txt?raw';
import sharedAlike from '../../../borrowed/mutopia-share-alike/list.txt?raw';
import { BUILD_COMMIT, SOURCE_URL } from '../../app/brand';
import { askFor, HOST } from '../../app/host';
import { fromSlice, sliceOf } from '../../engine/songs/pack';

const numbersIn = (list: string) => new Set(list.trim().split(/\s+/));

/**
 * They lie in two folders. Whoever typed in those of the second one asks that what is made of them
 * is passed on under the same terms, so they are kept apart from the ones that ask for less.
 */
const PACKS = [
  { ids: numbersIn(free), beside: 'pieces', kept: 'borrowed/mutopia' },
  {
    ids: numbersIn(sharedAlike),
    beside: 'pieces/share-alike',
    kept: 'borrowed/mutopia-share-alike',
  },
];
const packOf = (id: string) => PACKS.find(({ ids }) => ids.has(id));

/**
 * Where the slice with a piece is. The plugin takes it from the very state of the code that it was
 * built from: these files are made for the reader of their day, and one that is older may misread
 * them. Only where that state cannot be had does it ask for the newest one.
 */
function addressesOf({ beside, kept }: (typeof PACKS)[number], id: string): string[] {
  if (HOST === 'web') return [new URL(`${beside}/${sliceOf(id)}`, document.baseURI).href];
  const code = SOURCE_URL.replace('https://github.com/', 'https://raw.githubusercontent.com/');
  const states = [/^[0-9a-f]{40}$/.test(BUILD_COMMIT) ? BUILD_COMMIT : '', 'main'];
  return states.filter(Boolean).map((state) => `${code}/${state}/${kept}/${sliceOf(id)}`);
}

export const isPacked = (id: string | undefined): id is string => !!id && !!packOf(id);

/** The file of a piece, or nothing if it cannot be had. */
export async function fetchPacked(id: string): Promise<Uint8Array | null> {
  const pack = packOf(id);
  if (!pack) return null;
  for (const address of addressesOf(pack, id))
    try {
      const file = await fromSlice(await askFor(address), id);
      if (file) return file;
    } catch {
      // The next address may have it, or else its library, which still has it and may give it.
    }
  return null;
}
