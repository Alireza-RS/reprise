// What the words over the notes mean. The list of them is read when a page with
// such words is first shown.

import { signal } from '@preact/signals';
import { readGlossary, type Glossary } from '../engine/words/plain';

const known = signal<Glossary | null>(null);
let coming: Promise<void> | null = null;

/** The list, or null as long as it is on its way. Whoever has asked is drawn again when it is there. */
export function glossary(): Glossary | null {
  if (!known.value) {
    coming ??= import('../content/words.txt?packed').then(async ({ default: bytes }) => {
      known.value = readGlossary(new TextDecoder().decode(await bytes()));
    });
    // (It may have to be fetched, which can fail. Then the next page tries again.)
    coming.catch(() => (coming = null));
  }
  return known.value;
}
