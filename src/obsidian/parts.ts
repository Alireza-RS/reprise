// What the app needs and is not code lies in files of its own, in the folder
// `parts` beside the plugin's code: the texts of the lessons, the list of free
// pieces, the chords of the hits, the typefaces and a few more (build/parts.ts
// has the list). Obsidian goes through all of a plugin's code when it starts,
// and none of this is looked at before the app is opened.
//
// Whoever builds the plugin gets these files with it. A sync may carry the code
// alone. Then they are fetched once, when the app is first opened, from where its
// code is kept, and lie beside the plugin from then on. Only the very files that
// the code was built with are taken (./pianofile).

import { pianoFrom, type FileFrom, type PianoFacts, type PianoPlace } from './pianofile';

/** What the build knows of a part. */
export interface PartFacts extends PianoFacts {
  /** The file's name. It carries the beginning of the fingerprint, so that an older version, which may still be running, keeps its own file beside this one. */
  called: string;
  /** Whether no page can be drawn without it: then it is read before the app's own modules are run. */
  isFirst: boolean;
}

export interface PartsPlace extends Pick<PianoPlace, 'files' | 'ask' | 'say'> {
  folder: string;
  facts: Record<string, PartFacts>;
  /** The names of the files in the folder. */
  list: () => Promise<string[]>;
}

/** What a file of the plugin's own is called in there, in every version. */
const OURS = /^[a-z][\w-]*-[0-9a-f]{8}\.\w+$/;

const parts = new Map<string, FileFrom>();
const texts = new Map<string, string>();

/** The bytes of a part. Rejects where it cannot be had. */
export async function part(name: string): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await parts.get(name)!(true));
}

/** The text of a part without which no page can be drawn. The app's modules want it the moment they are run. */
export const textInHand = (name: string): string => texts.get(name)!;

/** Learns where the parts are, and reads those without which no page can be drawn. Rejects where one of them cannot be had. */
export async function openParts({ folder, facts, files, ask, say }: PartsPlace): Promise<void> {
  const all = Object.entries(facts);
  for (const [name, own] of all)
    parts.set(name, pianoFrom({ files, path: `${folder}/${own.called}`, facts: own, ask, say }));
  await Promise.all(
    all.map(async ([name, { isFirst }]) => {
      if (isFirst) texts.set(name, new TextDecoder().decode(await part(name)));
    }),
  );
}

/**
 * For when the app is open. What a sync has left behind is fetched, so that
 * everything is there without a connection as well. Once nothing is missing, the
 * files of older versions go.
 */
export async function tidyParts({ folder, facts, files, list }: PartsPlace): Promise<void> {
  const ours = new Map(Object.entries(facts).map(([name, { called }]) => [called, name]));
  const there = await list();
  const missing = [...ours].filter(([called]) => !there.includes(called));
  await Promise.all(missing.map(([, name]) => parts.get(name)!(true, true)));
  for (const called of there)
    if (OURS.test(called) && !ours.has(called)) await files.remove(`${folder}/${called}`);
}
