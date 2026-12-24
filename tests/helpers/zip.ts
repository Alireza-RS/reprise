// Packs files into a zip, for the tests of the reader. Programs that make zips
// like to put more in front of a file than in the list, and a remark behind
// an entry of the list: "extras" does both.

import { crc32, deflateRawSync } from 'node:zlib';

export function zipOf(
  files: Readonly<Record<string, Uint8Array | string>>,
  how: 'packed' | 'stored' | 'extras' = 'packed',
): Uint8Array {
  const parts: Buffer[] = [];
  const list: Buffer[] = [];
  let at = 0;
  for (const [name, contents] of Object.entries(files)) {
    const full = Buffer.from(contents);
    const data = how === 'stored' ? full : deflateRawSync(full);
    const title = Buffer.from(name);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(how === 'stored' ? 0 : 8, 8);
    head.writeUInt32LE(crc32(full), 14);
    head.writeUInt32LE(data.length, 18);
    head.writeUInt32LE(full.length, 22);
    head.writeUInt16LE(title.length, 26);
    const extra = Buffer.from(how === 'extras' ? 'UT\x05\0\x03time' : '', 'latin1');
    head.writeUInt16LE(extra.length, 28);
    parts.push(head, title, extra, data);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    head.copy(entry, 6, 4, 30);
    const [less, remark] = how === 'extras' ? [extra.subarray(0, 4), 'a remark'] : [extra, ''];
    entry.writeUInt16LE(less.length, 30);
    entry.writeUInt16LE(remark.length, 32);
    entry.writeUInt32LE(at, 42);
    list.push(entry, title, less, Buffer.from(remark));
    at += head.length + title.length + extra.length + data.length;
  }
  const size = list.reduce((sum, b) => sum + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, ...list, end]));
}
