// The texts of the lessons weigh half a megabyte, and the plugin is one file
// that must not grow too big (budget.ts). So it carries them packed, at two
// fifths of their size, and unpacks them when the app starts. The list of what
// is recorded of each instrument travels in the same way, at a third, and so do
// the shapes of the signs on a page of notes. The web page has all of it as it is:
// what a server sends is packed on the way.

import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import type { Plugin } from 'vite';
import '../scripts/as-ts.mjs';

const TEXTS = '/src/content/lessons/all.ts';
const LIST = '/borrowed/instruments/notes';
const UNPACK = '/src/engine/files/unpack.ts';
const SHAPES = '/abcjs/src/write/creation/glyphs.js';

/** A value that is unpacked once, when the app starts, as an expression. */
function unpackedOnce(value: unknown): string {
  const text = JSON.stringify(value);
  const packed = deflateRawSync(text, { level: 9 }).toString('base64');
  return `JSON.parse(unpackedText('${packed}', ${Buffer.byteLength(text)}))`;
}
const withUnpack = (file: string, code: string) =>
  `import { unpackedText } from ${JSON.stringify(file)};\n${code};`;

/** The file of the lessons, as the plugin has it. (On Windows a file is loaded only by its address, not by its path.) */
export async function packedTexts(file: string): Promise<string> {
  const { TEXTS: texts } = (await import(pathToFileURL(file).href)) as { TEXTS: unknown };
  return withUnpack(file.replace(TEXTS, UNPACK), `export const TEXTS = ${unpackedOnce(texts)}`);
}

/** The list of the instruments' recordings, as the plugin has it. */
export function packedList(file: string): string {
  const list: unknown = JSON.parse(readFileSync(file, 'utf8'));
  return withUnpack(file.replace(`${LIST}.json`, UNPACK), `export default ${unpackedOnce(list)}`);
}

/** The library's file with the shapes of the signs on a page of notes, as the plugin has it. */
export function packedShapes(file: string): string {
  const code = readFileSync(file, 'utf8');
  const from = code.indexOf('{', code.indexOf('var glyphs ='));
  const to = code.indexOf('\n};', from) + 2;
  const table = code
    .slice(from, to)
    .replaceAll("'", '"')
    .replace(/\b([dwh]):/g, '"$1":');
  const shapes: unknown = JSON.parse(table.replace(/,(\s*[}\]])/g, '$1'));
  const unpack = fileURLToPath(new URL(`..${UNPACK}`, import.meta.url)).replaceAll('\\', '/');
  const { length } = 'var glyphs =';
  const before = code.slice(0, code.indexOf('var glyphs =') + length);
  return `const { unpackedText } = require(${JSON.stringify(unpack)});\n${before} ${unpackedOnce(shapes)}${code.slice(to)}`;
}

export function packedLessons(): Plugin {
  return {
    name: 'reprise-packed-lessons',
    enforce: 'pre',
    // (The list goes by a name of its own: whatever ends in .json is read as JSON further on.)
    resolveId: (id, from) =>
      from && id.endsWith(`${LIST}.json`)
        ? posix.join(posix.dirname(from), id).replace(/json$/, 'packed')
        : null,
    async load(id) {
      if (id.endsWith(TEXTS)) return { code: await packedTexts(id), moduleType: 'js' };
      if (id.endsWith(SHAPES)) return { code: packedShapes(id), moduleType: 'js' };
      if (!id.endsWith(`${LIST}.packed`)) return null;
      return { code: packedList(id.replace(/packed$/, 'json')), moduleType: 'js' };
    },
  };
}
