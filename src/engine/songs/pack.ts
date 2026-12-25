// Some of the free pieces come with the app. Their library lets no web page
// read its files, so scripts/pieces.py made files of its sources, which are
// free. They lie in slices of a few dozen pieces each: 00.bin, 01.bin, and so
// on. A slice is deflated, and begins with the length of a list (four bytes,
// the lowest first) and the list itself, which says where each piece lies.

import { inflate } from '../files/zip';

/** How many slices there are. A piece lies in the one that its number leaves when it is divided by this. */
export const SLICES = 40;

export const sliceOf = (id: string): string =>
  `${String(parseInt(id, 10) % SLICES).padStart(2, '0')}.bin`;

/** The file of one piece out of its slice: MIDI, or a zip of several. Nothing where it is not in there. */
export async function fromSlice(slice: Uint8Array, id: string): Promise<Uint8Array | null> {
  const all = await inflate(slice, 'deflate-raw', 'pieces');
  const length = new DataView(all.buffer, all.byteOffset).getUint32(0, true);
  const list = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + length))) as Record<
    string,
    [from: number, length: number]
  >;
  const place = list[id];
  if (!place) return null;
  const from = 4 + length + place[0];
  return all.slice(from, from + place[1]);
}
