// The piano's recordings (see borrowed/piano) are a file of their own, in a
// folder beside the plugin's code. Inside that code they made it too big: Obsidian's own
// sync carries no file over 5 MB on its smaller plan.
//
// The code has to know the file it was built with from every other, because
// the list of where each key lies in it is part of the code. So the build
// tells it the file's length and fingerprint, and where the file can be
// fetched from on a device that has only the code.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { commit, source } from './facts.ts';

/** Where the file lies in the repository, and where in the plugin's folder: everything that sounds has a folder in there. */
export const PIANO_FILE = 'borrowed/piano/piano.flac';
export const PIANO_NAME = 'sounds/piano.flac';

export interface PianoFacts {
  bytes: number;
  /** SHA-256, in sixteens. */
  sha256: string;
  /** Addresses that have the file, the likeliest first. */
  from: string[];
}

export function fingerprintOf(file: Uint8Array): Pick<PianoFacts, 'bytes' | 'sha256'> {
  return { bytes: file.byteLength, sha256: createHash('sha256').update(file).digest('hex') };
}

/** The commit the plugin is built from, where there is one to name. A copy without its history has none. */
export function builtFrom(): string {
  if (commit) return commit;
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

/**
 * Where the file can be fetched: at the very state the plugin was built from,
 * which stays as it is whatever is changed later, and then at the newest
 * state. Nowhere, if the code is kept somewhere that hands out no single files.
 */
export function addressesOf(sourceUrl: string, builtAt: string, file = PIANO_FILE): string[] {
  const kept = sourceUrl.replace(/^https:\/\/github\.com\//, 'https://raw.githubusercontent.com/');
  if (kept === sourceUrl) return [];
  const states = [/^[0-9a-f]{40}$/.test(builtAt) ? builtAt : '', 'main'].filter(Boolean);
  return states.map((state) => `${kept}/${state}/${file}`);
}

export function pianoFacts(): PianoFacts {
  return { ...fingerprintOf(readFileSync(PIANO_FILE)), from: addressesOf(source, builtFrom()) };
}
