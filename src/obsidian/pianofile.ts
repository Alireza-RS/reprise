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

/** The part of Obsidian's file access that is used here. Paths are counted from the vault. */
export interface Shelf {
  exists(path: string): Promise<boolean>;
  readBinary(path: string): Promise<ArrayBuffer>;
  writeBinary(path: string, data: ArrayBuffer): Promise<void>;
}

/** What the build knows of the file (build/piano.ts). */
export interface PianoFacts {
  bytes: number;
  sha256: string;
  from: readonly string[];
}

export interface PianoPlace {
  files: Shelf;
  /** Where the file lies beside the plugin. */
  path: string;
  facts: PianoFacts;
  /** What comes from an address, whatever the answer calls itself: the fingerprint says whether it is the file. Rejects when nothing comes. */
  ask: (url: string) => Promise<ArrayBuffer>;
  /** Tells the learner that the file was fetched and kept, or that it could not be had. */
  say: (what: 'fetched' | 'missing') => void;
}

async function isTheOne(file: ArrayBuffer, { bytes, sha256 }: PianoFacts): Promise<boolean> {
  if (file.byteLength !== bytes) return false;
  const print = new Uint8Array(await crypto.subtle.digest('SHA-256', file));
  return Array.from(print, (byte) => byte.toString(16).padStart(2, '0')).join('') === sha256;
}

/**
 * Gives the file: from beside the plugin or, where it is not there and other
 * sites may be asked, from where the code is kept. Rejects where it cannot be had.
 */
export function pianoFrom(place: PianoPlace): (mayAsk: boolean) => Promise<ArrayBuffer> {
  const { files, path, facts, ask, say } = place;
  let saidMissing = false;
  /** Places that keep another piano: they will not have this one a minute later, and it is a lot to fetch for nothing. */
  const keepAnother = new Set<string>();
  return async (mayAsk) => {
    // (A file that cannot be read is as good as none: an older one, or one that was cut short.)
    const there = await files
      .exists(path)
      .then((is) => (is ? files.readBinary(path) : null))
      .catch(() => null);
    if (there && (await isTheOne(there, facts))) return there;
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
      // Kept for the next time. Where it cannot be written, it serves this once.
      const isKept = await files.writeBinary(path, came.slice(0)).then(
        () => true,
        () => false,
      );
      if (isKept) say('fetched');
      return came;
    }
    if (!saidMissing) say('missing');
    saidMissing = true;
    throw new Error('The piano could not be fetched');
  };
}
