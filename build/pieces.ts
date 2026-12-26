// The free pieces that lie beside the web page (see borrowed/mutopia and
// borrowed/mutopia-share-alike). They are too many to be kept for a time
// without a connection: each is fetched when somebody wants to hear or add it.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

/** Each folder of them, and where the web page finds it. The same stands in src/features/songs/pack.ts. */
const FOLDERS = [
  ['borrowed/mutopia', 'pieces'],
  ['borrowed/mutopia-share-alike', 'pieces/share-alike'],
] as const;

export function pieces(): Plugin {
  return {
    name: 'reprise-pieces',
    apply: 'build',
    generateBundle() {
      for (const [folder, beside] of FOLDERS)
        for (const name of readdirSync(folder).filter((one) => one.endsWith('.bin')))
          this.emitFile({
            type: 'asset',
            fileName: `${beside}/${name}`,
            source: readFileSync(join(folder, name)),
          });
    },
  };
}
