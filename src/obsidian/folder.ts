// The practice record's folder, inside the learner's vault.

import type { DataAdapter } from 'obsidian';
import {
  HISTORY_DAYS,
  HISTORY_DIR,
  RECORD_FILE,
  RECORDINGS_DIR,
  SET_ASIDE_DIR,
  type VaultFolder,
} from '../store/vault';

/** The folder in the vault that holds the record, the daily copies, the recordings and the backups. */
export const RECORD_FOLDER = 'Reprise';

/** Left beside the record once, for whoever finds these files later. */
const NOTE = `The Reprise plugin for Obsidian keeps your practice record in this folder.

${RECORD_FILE}
    The whole record: every attempt and review, your songs and your settings.
    The app rewrites it a moment after you practise. It is plain text.

${HISTORY_DIR}
    One copy a day of the record as it stood before that day's first save.
    The last ${HISTORY_DAYS} are kept.

${RECORDINGS_DIR}
    Your recordings, one file each, and a list (index.json) that says what each one is.

${SET_ASIDE_DIR}
    Records that were put out of the way and not deleted: one that could not be
    read, or one you erased or replaced yourself. Delete them if you like.

backups
    Backup files you saved from Settings.

To get the record back on another device, or after Obsidian's own storage was
cleared, open this vault and click the Reprise icon. Whatever is here is read
in before anything is written, so an app that has been emptied cannot replace a
full record with an empty one.

Removing the plugin leaves this folder where it is. Please do not edit the
files by hand.
`;

/** The parts of Obsidian's file access that are used here. */
export type Files = Pick<
  DataAdapter,
  'exists' | 'read' | 'readBinary' | 'write' | 'writeBinary' | 'list' | 'mkdir' | 'remove'
>;

/** Wraps a folder of the vault. Paths are relative to it; folders are made when something is first written into them. */
export function folderInVault(files: Files, base: string): VaultFolder {
  const full = (path: string) => (path ? `${base}/${path}` : base);
  const makeRoomFor = async (path: string) => {
    const parts = full(path).split('/').slice(0, -1);
    for (let i = 1; i <= parts.length; i += 1) {
      const dir = parts.slice(0, i).join('/');
      if (await files.exists(dir)) continue;
      try {
        await files.mkdir(dir);
      } catch (error) {
        // Something else (a sync program, another window) made it in the meantime.
        if (!(await files.exists(dir))) throw error;
      }
    }
  };
  return {
    name: base,
    note: NOTE,
    async readText(path) {
      return (await files.exists(full(path))) ? files.read(full(path)) : null;
    },
    async readBlob(path) {
      return (await files.exists(full(path)))
        ? new Blob([await files.readBinary(full(path))])
        : null;
    },
    async write(path, data) {
      await makeRoomFor(path);
      if (typeof data === 'string') await files.write(full(path), data);
      else await files.writeBinary(full(path), await data.arrayBuffer());
    },
    async list(dir) {
      if (!(await files.exists(full(dir)))) return [];
      const found = await files.list(full(dir));
      return found.files.map((path) => path.split('/').pop()!).sort();
    },
    async remove(path) {
      if (await files.exists(full(path))) await files.remove(full(path));
    },
  };
}
