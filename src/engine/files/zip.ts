// Opens a zip file. Notation programs wrap their files in one to make them
// smaller. A zip ends with a list of what is in it, and where: only that list
// is read, and each file is taken out when it is asked for.

export interface Packed {
  /** The names of all files in it, with their folders. */
  names: string[];
  /** Takes one of them out. */
  take(name: string): Promise<Uint8Array>;
}

export class ZipError extends Error {
  override readonly name = 'ZipError';
}

const LIST_END = 0x06054b50;
const LIST_ENTRY = 0x02014b50;
const FILE_HEAD = 0x04034b50;
/** No page of music is as large as this. A file that claims to be is a trap or broken. */
const LARGEST = 64 * 1024 * 1024;

export const isZip = (data: Uint8Array) =>
  data.length > 30 && data[0] === 0x50 && data[1] === 0x4b && data[2] === 3 && data[3] === 4;

export function openZip(data: Uint8Array): Packed {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  // Only a remark of at most 65,535 characters may follow the end of the list.
  let end = data.length - 22;
  const stop = Math.max(0, end - 0xffff);
  while (end >= stop && view.getUint32(end, true) !== LIST_END) end -= 1;
  if (end < stop) throw new ZipError('The file is cut off: its list of contents is missing.');

  const entries = new Map<string, { method: number; size: number; full: number; at: number }>();
  const text = new TextDecoder();
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i -= 1) {
    if (at + 46 > data.length || view.getUint32(at, true) !== LIST_ENTRY)
      throw new ZipError('The list of contents is damaged.');
    const [nameSize, extraSize, noteSize] = [28, 30, 32].map((o) => view.getUint16(at + o, true));
    entries.set(text.decode(data.subarray(at + 46, at + 46 + nameSize!)), {
      method: view.getUint16(at + 10, true),
      size: view.getUint32(at + 20, true),
      full: view.getUint32(at + 24, true),
      at: view.getUint32(at + 42, true),
    });
    at += 46 + nameSize! + extraSize! + noteSize!;
  }

  return {
    names: [...entries.keys()].filter((name) => !name.endsWith('/')),
    async take(name) {
      const entry = entries.get(name);
      if (!entry) throw new ZipError(`There is no "${name}" in the file.`);
      if (entry.full > LARGEST) throw new ZipError(`"${name}" is too large.`);
      if (entry.at + 30 > data.length || view.getUint32(entry.at, true) !== FILE_HEAD)
        throw new ZipError(`"${name}" is damaged.`);
      const from =
        entry.at + 30 + view.getUint16(entry.at + 26, true) + view.getUint16(entry.at + 28, true);
      const packed = data.subarray(from, from + entry.size);
      if (entry.method === 0) return packed;
      if (entry.method !== 8) throw new ZipError(`"${name}" is packed in a way not known here.`);
      return inflate(packed, 'deflate-raw', name);
    },
  };
}

/** Unpacks what was packed with "deflate". It stops when more comes out than any page of music could be. */
export async function inflate(
  packed: Uint8Array,
  how: 'deflate-raw' | 'gzip',
  name: string,
): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    const stream = new Blob([packed as Uint8Array<ArrayBuffer>])
      .stream()
      .pipeThrough(new DecompressionStream(how));
    const reader = stream.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > LARGEST) {
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
  } catch {
    throw new ZipError(`"${name}" is damaged.`);
  }
  if (size > LARGEST) throw new ZipError(`"${name}" is too large.`);
  const out = new Uint8Array(size);
  let to = 0;
  for (const chunk of chunks) {
    out.set(chunk, to);
    to += chunk.length;
  }
  return out;
}
