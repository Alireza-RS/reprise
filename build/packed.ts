// Long texts travel packed. A file imported as "name.txt?packed" arrives in
// the app as deflated bytes written in letters (base64), about a third of its
// size, and is unpacked there when it is first wanted.

import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import type { Plugin } from 'vite';

const QUERY = '?packed';

export function packedText(): Plugin {
  return {
    name: 'reprise-packed-text',
    enforce: 'pre',
    load(id) {
      if (!id.endsWith(QUERY)) return null;
      const file = id.slice(0, -QUERY.length);
      this.addWatchFile(file);
      const packed = deflateRawSync(readFileSync(file), { level: 9 }).toString('base64');
      return { code: `export default ${JSON.stringify(packed)};`, moduleType: 'js' };
    },
  };
}
