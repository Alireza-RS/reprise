// The recordings of the instruments beside the web page (build/instruments.ts):
// each is fetched when a piece first needs it, and the browser keeps it from
// then on (see vite.config.ts), or all of them are fetched at once.

import type { Sounds } from './host';

/** What the build knows of each file. Its address has a part of its fingerprint in it, so that a kept copy is never an older one. */
export type WebFiles = Readonly<Record<string, { bytes: number; from: readonly string[] }>>;

/** What the browser's own copy of them is called. */
const KEPT = 'reprise-instruments-v1';

const addressOf = (files: WebFiles, name: string): string | null => {
  const at = files[name]?.from[0];
  return at ? new URL(at, document.baseURI).href : null;
};

async function ask(files: WebFiles, name: string): Promise<Response> {
  const at = addressOf(files, name);
  const answer = at ? await fetch(at) : null;
  if (!answer?.ok) throw new Error(`The recordings of the ${name} are not beside the page`);
  return answer;
}

/** Drops what the browser has kept for an older version of the app. */
export async function dropOlder(files: WebFiles): Promise<void> {
  if (typeof caches === 'undefined') return;
  const wanted = new Set(Object.keys(files).map((name) => addressOf(files, name)));
  const kept = await caches.open(KEPT);
  for (const request of await kept.keys()) if (!wanted.has(request.url)) await kept.delete(request);
}

export const webFile = async (files: WebFiles, name: string): Promise<ArrayBuffer> =>
  (await ask(files, name)).arrayBuffer();

export function webSounds(files: WebFiles): Sounds | null {
  // (A page that does not come over a safe connection has no such place.)
  if (typeof caches === 'undefined') return null;
  const all = Object.entries(files).map(([name, { bytes }]) => ({ name, bytes }));
  return {
    all,
    async missing() {
      const kept = await caches.open(KEPT);
      const there = new Set((await kept.keys()).map(({ url }) => url));
      return all.filter(({ name }) => !there.has(addressOf(files, name)!));
    },
    async keep(name) {
      const answer = await ask(files, name);
      const kept = await caches.open(KEPT);
      await kept.put(addressOf(files, name)!, answer);
    },
  };
}
