// What the words over the notes mean. The list of them is unpacked when a page
// with such words is first shown.

import { signal } from '@preact/signals';
import { inflate } from '../engine/files/zip';
import { readGlossary, type Glossary } from '../engine/words/plain';

const known = signal<Glossary | null>(null);
let coming: Promise<void> | null = null;

/** The list, or null as long as it is on its way. Whoever has asked is drawn again when it is there. */
export function glossary(): Glossary | null {
  if (!known.value) {
    coming ??= import('../content/words.txt?packed').then(async ({ default: packed }) => {
      const bytes = Uint8Array.from(atob(packed), (letter) => letter.charCodeAt(0));
      const text = new TextDecoder().decode(await inflate(bytes, 'deflate-raw', 'words'));
      known.value = readGlossary(text);
    });
    // (A web page fetches it from its own site, which can fail. Then the next page tries again.)
    coming.catch(() => (coming = null));
  }
  return known.value;
}
