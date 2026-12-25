// The free pieces that lie beside the web page (see borrowed/mutopia). They
// are too many to be kept for a time without a connection: each is fetched
// when somebody wants to hear or add it.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

const FOLDER = 'borrowed/mutopia';

export function pieces(): Plugin {
  return {
    name: 'reprise-pieces',
    apply: 'build',
    generateBundle() {
      for (const name of readdirSync(FOLDER).filter((one) => one.endsWith('.bin')))
        this.emitFile({
          type: 'asset',
          fileName: `pieces/${name}`,
          source: readFileSync(join(FOLDER, name)),
        });
    },
  };
}
