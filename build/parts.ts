// What the plugin needs and is not code lies in files of its own beside
// main.js, in the folder `parts`. Obsidian goes through the whole of main.js
// whenever it starts, whether the app is opened or not, and its sync carries no
// file over 5 MB (budget.ts). The web page has all of this inside its own files.
//
// Every one of them is a file of this repository as it stands, so a device that
// got the code alone can fetch it from there (src/obsidian/parts.ts).

import { readFileSync } from 'node:fs';
import { basename, extname, posix } from 'node:path';
import type { Plugin } from 'vite';
import type { PartFacts } from '../src/obsidian/parts.ts';
import { source } from './facts.ts';
import { QUERY } from './packed.ts';
import { addressesOf, builtFrom, fingerprintOf } from './piano.ts';

/** The folder beside the plugin's code. */
export const PARTS_FOLDER = 'parts';

/** No page can be drawn without these two: the lessons, and which notes of each instrument are recorded. */
const FIRST = {
  lessons: 'src/content/lessons/texts.json',
  instruments: 'borrowed/instruments/notes.json',
};
/** What is imported with "?packed": it is read when a page wants it. */
const WHEN_WANTED: Record<string, string> = {
  pieces: 'src/content/catalogue.txt',
  hits: 'borrowed/billboard/charts.txt',
  words: 'src/content/words.txt',
  band: 'borrowed/drums/sounds.bin',
  ear: 'borrowed/basic-pitch/numbers.f32',
  nastaliq: 'borrowed/typefaces/nastaliq.json',
};
/** And the typefaces that this stylesheet names. */
const TYPEFACES = 'src/styles/fonts.css';
const FACE = /url\('\.\.\/\.\.\/(borrowed\/typefaces\/[\w-]+\.woff2)'\)/g;
const nameOfFace = (file: string) => basename(file, '.woff2');

/** Every part by its name, as the file of the repository that it is. */
export function partFiles(): Record<string, string> {
  const faces = [...readFileSync(TYPEFACES, 'utf8').matchAll(FACE)].map(([, file]) => file!);
  return {
    ...FIRST,
    ...WHEN_WANTED,
    ...Object.fromEntries(faces.map((file) => [nameOfFace(file), file])),
  };
}

/** What the code is told of every part. */
export function partFacts(): Record<string, PartFacts> {
  const builtAt = builtFrom();
  return Object.fromEntries(
    Object.entries(partFiles()).map(([name, file]) => {
      const print = fingerprintOf(readFileSync(file));
      const called = `${name}-${print.sha256.slice(0, 8)}${extname(file)}`;
      const from = addressesOf(source, builtAt, file);
      return [name, { ...print, called, isFirst: name in FIRST, from }];
    }),
  );
}

const PARTS_CODE = '/src/obsidian/parts.ts';
/** The one file through which the app reads the texts of its lessons. */
const TEXTS = '/src/content/lessons/all.ts';
/** (The list of recordings goes by a name of its own here: whatever ends in .json is read as JSON further on.) */
const listName = (id: string) => id.replace(/json$/, 'part');

/** Puts a way to the file in the place of what the file holds. */
export function partsBeside(): Plugin {
  const js = (code: string) => ({ code, moduleType: 'js' as const });
  const inHand = (name: keyof typeof FIRST) => `JSON.parse(textInHand('${name}'))`;
  const reads = `import { textInHand } from '${PARTS_CODE}';\n`;
  return {
    name: 'reprise-parts',
    enforce: 'pre',
    resolveId: (id, from) =>
      from && id.endsWith(`/${FIRST.instruments}`)
        ? listName(posix.join(posix.dirname(from), id))
        : null,
    load(id) {
      if (id.endsWith(TEXTS)) return js(`${reads}export const TEXTS = ${inHand('lessons')};`);
      if (id.endsWith(`/${listName(FIRST.instruments)}`))
        return js(`${reads}export default ${inHand('instruments')};`);
      if (!id.endsWith(QUERY)) return null;
      const file = id.slice(0, -QUERY.length);
      const name = Object.keys(WHEN_WANTED).find((one) => file.endsWith(`/${WHEN_WANTED[one]}`));
      if (!name) return this.error(`${file} is not on the list in build/parts.ts`);
      return js(`import { part } from '${PARTS_CODE}';\nexport default () => part('${name}');`);
    },
    // A typeface is named here, and its address is put in when the file has been read.
    transform: (code, id) =>
      id.includes(`/${TYPEFACES}`)
        ? code.replace(FACE, (_, file: string) => `url('part://${nameOfFace(file)}')`)
        : null,
  };
}
