// The piano's recordings are a file of their own beside the plugin's code:
// inside the code they made it too big for Obsidian's own sync, which carries
// no file over 5 MB on its smaller plan.
//
// Whoever builds the plugin gets the file with it. Obsidian's installer
// carries three files only, and a sync may do the same. On a device that got
// the plugin that way the file is fetched once, from where the app's code is
// kept, when a note is first to be heard, and kept beside the plugin from
// then on.
//
// The code holds the list of where each key lies in the file. A file that is
// not the very one the code was built with would play wrong notes, so nothing
// is played from a file whose fingerprint is another.

/** Where the files are read and written. Paths are counted from the vault. */
export interface Shelf {
  /** Rejects when there is no such file. */
  readBinary(path: string): Promise<ArrayBuffer>;
  writeBinary(path: string, data: ArrayBuffer): Promise<void>;
  /** Takes a file away, if there is one. */
  remove(path: string): Promise<void>;
}

/** What the build knows of the file (build/piano.ts). */
export interface PianoFacts {
  bytes: number;
  sha256: string;
  from: readonly string[];
}

export interface PianoPlace {
  files: Shelf;
  /** Where the file lies in the plugin's folder. */
  path: string;
  /** Where an older version of the app kept its own. That file goes once this one is there. */
  older?: string;
  facts: PianoFacts;
  /** What comes from an address, whatever the answer calls itself: the fingerprint says whether it is the file. Rejects when nothing comes. */
  ask: (url: string) => Promise<ArrayBuffer>;
  /** Tells the learner that the file was fetched and kept, or that it could not be had. */
  say: (what: 'fetched' | 'missing') => void;
}

export async function isTheOne(file: ArrayBuffer, { bytes, sha256 }: PianoFacts): Promise<boolean> {
  if (file.byteLength !== bytes) return false;
  const print = new Uint8Array(await crypto.subtle.digest('SHA-256', file));
  return Array.from(print, (byte) => byte.toString(16).padStart(2, '0')).join('') === sha256;
}

/**
 * Gives the file: from beside the plugin or, where it is not there and other
 * sites may be asked, from where the code is kept. Rejects where it cannot be had.
 * `isToStay` is for a file that is not to be heard now but to be kept: then it rejects as well
 * where it cannot be written, and nobody is told of it.
 */
export type FileFrom = (mayAsk: boolean, isToStay?: boolean) => Promise<ArrayBuffer>;

export function pianoFrom(place: PianoPlace): FileFrom {
  const { files, path, facts, ask, say } = place;
  let { older } = place;
  const tidy = () => {
    if (older) void files.remove(older).catch(() => undefined);
    older = undefined;
  };
  let saidMissing = false;
  /** Places that keep another piano: they will not have this one a minute later, and it is a lot to fetch for nothing. */
  const keepAnother = new Set<string>();
  return async (mayAsk, isToStay = false) => {
    // (A file that cannot be read is as good as none: an older one, or one that was cut short.)
    const there = await files.readBinary(path).catch(() => null);
    if (there && (await isTheOne(there, facts))) {
      tidy();
      return there;
    }
    if (!mayAsk) throw new Error('The piano is not beside the plugin');
    for (const address of facts.from) {
      if (keepAnother.has(address)) continue;
      const came = await ask(address).catch(() => null);
      if (!came) continue;
      if (!(await isTheOne(came, facts))) {
        // (A page that says "not found", or asks to sign in to a network, is small, and gone a minute later.)
        if (came.byteLength > facts.bytes / 2) keepAnother.add(address);
        continue;
      }
      // Kept for the next time, while it is listened to already: Obsidian may have a great deal to
      // read before it comes to writing this. Where it cannot be written, it serves this once.
      const written = files.writeBinary(path, came.slice(0)).then(() => {
        tidy();
        if (!isToStay) say('fetched');
      });
      if (isToStay) await written;
      else void written.catch(() => undefined);
      return came;
    }
    if (!saidMissing && !isToStay) {
      say('missing');
      saidMissing = true;
    }
    throw new Error('The piano could not be fetched');
  };
}
