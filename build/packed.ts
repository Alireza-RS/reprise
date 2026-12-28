// Long texts travel packed. What is imported as "name.txt?packed" is a function
// that gives the file's bytes. The web page has them deflated and written in
// letters (base64), about a third of their size, and unpacks them when they are
// first wanted. The plugin reads them from a file beside its code: see parts.ts.

import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import type { Plugin } from 'vite';

export const QUERY = '?packed';

export function packedText(): Plugin {
  return {
    name: 'reprise-packed-text',
    enforce: 'pre',
    load(id) {
      if (!id.endsWith(QUERY)) return null;
      const file = id.slice(0, -QUERY.length);
      this.addWatchFile(file);
      const packed = deflateRawSync(readFileSync(file), { level: 9 }).toString('base64');
      const code = `import { inflate } from '/src/engine/files/zip.ts';
const packed = ${JSON.stringify(packed)};
const bytes = () => Uint8Array.from(atob(packed), (letter) => letter.charCodeAt(0));
export default () => inflate(bytes(), 'deflate-raw', ${JSON.stringify(basename(file))});`;
      return { code, moduleType: 'js' };
    },
  };
}
