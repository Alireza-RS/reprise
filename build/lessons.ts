// The texts of the lessons weigh half a megabyte, and the plugin is one file
// that must not grow too big (budget.ts). So it carries them packed, at two
// fifths of their size, and unpacks them when the app starts. The web page has
// them as they are: what a server sends is packed on the way.

import { pathToFileURL } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import type { Plugin } from 'vite';
import '../scripts/as-ts.mjs';

const TEXTS = '/src/content/lessons/all.ts';
const UNPACK = '/src/engine/files/unpack.ts';

/** The file of the lessons, as the plugin has it. (On Windows a file is loaded only by its address, not by its path.) */
export async function packedTexts(file: string): Promise<string> {
  const { TEXTS: texts } = (await import(pathToFileURL(file).href)) as { TEXTS: unknown };
  const text = JSON.stringify(texts);
  const packed = deflateRawSync(text, { level: 9 }).toString('base64');
  const unpack = JSON.stringify(file.replace(TEXTS, UNPACK));
  return [
    `import { unpackedText } from ${unpack};`,
    `export const TEXTS = JSON.parse(unpackedText('${packed}', ${Buffer.byteLength(text)}));`,
  ].join('\n');
}

export function packedLessons(): Plugin {
  return {
    name: 'reprise-packed-lessons',
    enforce: 'pre',
    async load(id) {
      return id.endsWith(TEXTS) ? { code: await packedTexts(id), moduleType: 'js' } : null;
    },
  };
}
