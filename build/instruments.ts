// The instruments beside the piano (see borrowed/instruments and, for the
// choir, borrowed/choir): one file of recordings each. None of them is part of
// the app's code, nor of what a browser keeps for times without a connection:
// each is fetched when a piece first needs it.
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
/** The choir has a folder of its own, because it is shared under a licence of its own. */
const CHOIR = 'choir';
const CHOIR_FOLDER = 'borrowed/choir';
/**
 * The app's own beats (see borrowed/beats) are files of the same kind and are fetched and kept
 * the same way. Among the instruments each goes by its name with this before it.
 */
export const BEATS_FOLDER = 'borrowed/beats';
const BEAT = 'beat-';

const filesIn = (folder: string): string[] =>
  readdirSync(folder)
    .filter((one) => one.endsWith('.mp3'))
    .map((one) => one.slice(0, -'.mp3'.length))
    .sort();

/** The names of the instruments that have a file, and of the beats. */
export const instrumentNames = (): string[] => [
  ...filesIn(INSTRUMENTS_FOLDER),
  ...filesIn(CHOIR_FOLDER),
  ...filesIn(BEATS_FOLDER).map((one) => BEAT + one),
];

/** Where a file lies in the repository, from its top. */
const placeOf = (name: string) =>
  name.startsWith(BEAT)
    ? `${BEATS_FOLDER}/${name.slice(BEAT.length)}.mp3`
    : `${name === CHOIR ? CHOIR_FOLDER : INSTRUMENTS_FOLDER}/${name}.mp3`;

const fileOf = (name: string) => join(...placeOf(name).split('/'));

/** What the file of an instrument is called beside the web page: by its content, so that a kept copy is never an older one. */
const besideThePage = (name: string, sha256: string) =>
  `instruments/${name}-${sha256.slice(0, 10)}.mp3`;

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
