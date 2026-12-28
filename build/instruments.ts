// The instruments beside the piano (see borrowed/instruments and, for those
// who sing, borrowed/choir and borrowed/singers): one file of recordings each.
// None of them is part of the app's code, nor of what a browser keeps for times
// without a connection: each is fetched when a piece first needs it.
//
// The code holds the list of where each note lies in each file, so it has to
// know the very files it was built with. The build tells it every file's
// length and fingerprint, and where the file can be fetched.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { source } from './facts.ts';
import { addressesOf, builtFrom, fingerprintOf, type PianoFacts } from './piano.ts';

export const INSTRUMENTS_FOLDER = 'borrowed/instruments';
/** The choir and the single singers have folders of their own, because they are shared under licences of their own. */
const FOLDERS = [INSTRUMENTS_FOLDER, 'borrowed/choir', 'borrowed/singers'];
/**
 * The app's own beats (see borrowed/beats) and what Mohammad Motamedi sings (see borrowed/motamedi)
 * are files of the same kind and are fetched and kept the same way. Among the instruments each goes
 * by its name with this before it.
 */
const NAMED_AFTER = { 'borrowed/beats': 'beat-', 'borrowed/motamedi': 'motamedi-' };

/** Instruments are kept as they were made (FLAC). The others are whole recordings, and packed (MP3). */
const endingIn = (folder: string) => (folder in NAMED_AFTER ? '.mp3' : '.flac');

const filesIn = (folder: string): string[] =>
  readdirSync(folder)
    .filter((one) => one.endsWith(endingIn(folder)))
    .map((one) => one.slice(0, -endingIn(folder).length))
    .sort();

/** Where every file lies in the repository, from its top, by the name that the app has for it. */
const PLACES: ReadonlyMap<string, string> = new Map(
  [
    ...FOLDERS.flatMap((folder) => filesIn(folder).map((one) => [one, folder, one] as const)),
    ...Object.entries(NAMED_AFTER).flatMap(([folder, before]) =>
      filesIn(folder).map((one) => [before + one, folder, one] as const),
    ),
  ].map(([name, folder, one]) => [name, `${folder}/${one}${endingIn(folder)}`]),
);

/** The names of the instruments that have a file, and of all that is fetched like them. */
export const instrumentNames = (): string[] => [...PLACES.keys()];

const placeOf = (name: string) => PLACES.get(name)!;
const fileOf = (name: string) => join(...placeOf(name).split('/'));
const endingOf = (name: string) => placeOf(name).slice(placeOf(name).lastIndexOf('.'));

/** What the file of an instrument is called beside the web page: by its content, so that a kept copy is never an older one. */
const besideThePage = (name: string, sha256: string) =>
  `instruments/${name}-${sha256.slice(0, 10)}${endingOf(name)}`;

/** For the web page: every file lies beside the page. */
export function instrumentsOfThePage(): Record<string, PianoFacts> {
  return Object.fromEntries(
    instrumentNames().map((name) => {
      const print = fingerprintOf(readFileSync(fileOf(name)));
      return [name, { ...print, from: [besideThePage(name, print.sha256)] }];
    }),
  );
}

/** For the plugin: every file is fetched from where the code is kept, at the state the plugin was built from. */
export function instrumentsOfThePlugin(): Record<string, PianoFacts> {
  const builtAt = builtFrom();
  return Object.fromEntries(
    instrumentNames().map((name) => [
      name,
      {
        ...fingerprintOf(readFileSync(fileOf(name))),
        from: addressesOf(source, builtAt, placeOf(name)),
      },
    ]),
  );
}

/** Puts the files beside the web page. */
export function instruments(): Plugin {
  return {
    name: 'reprise-instruments',
    apply: 'build',
    generateBundle() {
      for (const [name, { sha256 }] of Object.entries(instrumentsOfThePage()))
        this.emitFile({
          type: 'asset',
          fileName: besideThePage(name, sha256),
          source: readFileSync(fileOf(name)),
        });
    },
  };
}
