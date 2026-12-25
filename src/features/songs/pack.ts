// The pieces that come with the app. The web page has them beside it. The
// plugin, which should stay light, fetches them from where its code is kept.

import listed from '../../../borrowed/mutopia/list.txt?raw';
import { SOURCE_URL } from '../../app/brand';
import { askFor, HOST } from '../../app/host';
import { fromSlice, sliceOf } from '../../engine/songs/pack';

const packed = new Set(listed.trim().split(/\s+/));

/** Where a slice is. */
function addressOf(slice: string): string {
  if (HOST === 'web') return new URL(`pieces/${slice}`, document.baseURI).href;
  const kept = SOURCE_URL.replace('https://github.com/', 'https://raw.githubusercontent.com/');
  return `${kept}/main/borrowed/mutopia/${slice}`;
}

export const isPacked = (id: string | undefined): id is string => !!id && packed.has(id);

/** The file of a piece, or nothing if it cannot be had. */
export async function fetchPacked(id: string): Promise<Uint8Array | null> {
  try {
    return await fromSlice(await askFor(addressOf(sliceOf(id))), id);
  } catch {
    // Its library still has it, and may give it.
    return null;
  }
}
