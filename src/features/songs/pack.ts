// The pieces that come with the app. The web page has them beside it. The
// plugin, which should stay light, fetches them from where its code is kept.

import free from '../../../borrowed/mutopia/list.txt?raw';
import sharedAlike from '../../../borrowed/mutopia-share-alike/list.txt?raw';
import { SOURCE_URL } from '../../app/brand';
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

/** Where the slice with a piece is. */
function addressOf({ beside, kept }: (typeof PACKS)[number], id: string): string {
  if (HOST === 'web') return new URL(`${beside}/${sliceOf(id)}`, document.baseURI).href;
  const code = SOURCE_URL.replace('https://github.com/', 'https://raw.githubusercontent.com/');
  return `${code}/main/${kept}/${sliceOf(id)}`;
}

export const isPacked = (id: string | undefined): id is string => !!id && !!packOf(id);

/** The file of a piece, or nothing if it cannot be had. */
export async function fetchPacked(id: string): Promise<Uint8Array | null> {
  const pack = packOf(id);
  if (!pack) return null;
  try {
    return await fromSlice(await askFor(addressOf(pack, id)), id);
  } catch {
    // Its library still has it, and may give it.
    return null;
  }
}
