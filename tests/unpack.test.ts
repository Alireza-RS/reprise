// The texts of the lessons as the plugin carries them: packed when it is built,
// and unpacked by the app's own code at its start.

import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { constants, deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { packedList, packedShapes, packedTexts } from '../build/lessons';
import kept from '../borrowed/instruments/notes.json';
import { TEXTS } from '../src/content/lessons/all';
import { unpacked, unpackedText } from '../src/engine/files/unpack';

const text = JSON.stringify(TEXTS);

describe('what was packed', () => {
  it('comes out as it went in, in whatever way it was packed', () => {
    const all: [string, Buffer][] = [
      ['the lessons', Buffer.from(text)],
      ['nothing', Buffer.alloc(0)],
      ['one letter', Buffer.from('a')],
      ['one letter again and again', Buffer.from('a'.repeat(1000))],
      ['what cannot be packed', randomBytes(70_000)],
      ['both, one after the other', Buffer.concat([randomBytes(70_000), Buffer.from(text)])],
    ];
    const ways = [
      { level: 0 },
      { level: 1 },
      { level: 9 },
      { level: 9, strategy: constants.Z_FIXED },
      { level: 9, strategy: constants.Z_HUFFMAN_ONLY },
    ];
    for (const [name, data] of all)
      for (const way of ways) {
        const out = unpacked(deflateRawSync(data, way), data.length);
        expect(Buffer.compare(Buffer.from(out), data), `${name}, ${JSON.stringify(way)}`).toBe(0);
      }
  });

  it('is not taken for whole where a part of it is missing, or its size is another', () => {
    const packed = deflateRawSync(text);
    const size = Buffer.byteLength(text);
    expect(() => unpacked(packed.subarray(0, packed.length / 2), size)).toThrow();
    expect(() => unpacked(packed, size + 1)).toThrow();
  });
});

describe('the lessons in the plugin', () => {
  it('are the same as those of the page, letter by letter, and weigh less than half', async () => {
    const code = await packedTexts(resolve('src/content/lessons/all.ts'));
    const [, packed, size] = /unpackedText\('([^']+)', (\d+)\)/.exec(code)!;
    expect(unpackedText(packed!, Number(size))).toBe(text);
    expect(code.length).toBeLessThan(0.45 * Number(size));
    // (Nothing in them may be lost on that way: they are text, numbers and lists.)
    expect(JSON.parse(text)).toEqual(TEXTS);
  });

  it('and so is the list of what is recorded of each instrument', () => {
    const code = packedList(resolve('borrowed/instruments/notes.json'));
    const [, packed, size] = /unpackedText\('([^']+)', (\d+)\)/.exec(code)!;
    expect(JSON.parse(unpackedText(packed!, Number(size)))).toEqual(kept);
  });

  it('and so are the shapes of the signs on a page of notes, which draw the same as the library’s own', () => {
    const file = resolve('node_modules/abcjs/src/write/creation/glyphs.js');
    /** What the file hands on, run as the library's other files run it. */
    const drawnBy = (code: string) => {
      const out = {
        exports: {} as { getPathForSymbol: (x: number, y: number, name: string) => unknown },
      };
      new Function('module', 'require', code)(out, () => ({ unpackedText }));
      return out.exports;
    };
    const own = readFileSync(file, 'utf8');
    const [ours, theirs] = [drawnBy(packedShapes(file)), drawnBy(own)];
    const names = [...own.matchAll(/^\t'([^']+)': \{ d:/gm)].map(([, name]) => name!);
    expect(names.length).toBeGreaterThan(80);
    for (const name of [...names, 'noteheads.slash.whole'])
      expect(ours.getPathForSymbol(3, 4, name), name).toEqual(theirs.getPathForSymbol(3, 4, name));
  });
});
