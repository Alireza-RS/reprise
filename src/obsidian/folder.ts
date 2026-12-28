// The practice record's folder, inside the learner's vault.

import type { DataAdapter } from 'obsidian';
import type { RoomyFolder } from '../store/move';
import {
  BACKUPS_DIR,
  HISTORY_DAYS,
  HISTORY_DIR,
  RECORD_FILE,
  RECORDINGS_DIR,
  SET_ASIDE_DIR,
} from '../store/vault';

/**
 * Left beside the record once, for whoever finds these files later. A paragraph
 * is one long line, because Obsidian shows the end of a line as a new line.
 */
const NOTE = `The Reprise plugin for Obsidian keeps your practice record in this folder.

## What is in here

- \`${RECORD_FILE}\`: the whole record, with every attempt and review, your songs and your settings. The app rewrites it a moment after you practise. It is plain text.
- \`${HISTORY_DIR}\`: one copy a day of the record as it stood before that day's first save. The last ${HISTORY_DAYS} are kept, or as many as you chose in Settings.
- \`${RECORDINGS_DIR}\`: your recordings, one file each, and a list (\`index.json\`) that says what each one is.
- \`${SET_ASIDE_DIR}\`: records that were put out of the way and not deleted, such as one that could not be read, or one you erased or replaced yourself. Delete them if you like.
- \`${BACKUPS_DIR}\`: backup files you saved from Settings.

A folder is there only once it has something in it. Please do not edit these files by hand.

## Keeping it in another folder

Choose one in the app, under **Settings**, **Your record**. The files move there. You can also rename or move this folder in Obsidian's list of files, and the app follows.

## Getting the record back

On another device, or after Obsidian's own storage was cleared, open this vault and click the Reprise icon. Whatever is here is read in before anything is written, so an app that has been emptied cannot replace a full record with an empty one.

## Removing the plugin

This folder stays where it is.
`;

/** The parts of Obsidian's file access that are used here. */
export type Files = Pick<
  DataAdapter,
  'exists' | 'read' | 'readBinary' | 'write' | 'writeBinary' | 'list' | 'mkdir' | 'remove' | 'rmdir'
>;

/**
 * Wraps a folder of the vault. Paths are relative to it; folders are made when
 * something is first written into them. `where` is asked every time, because
 * the learner can rename the folder while the app is using it.
 */
export function folderInVault(files: Files, where: () => string): RoomyFolder {
  const full = (path: string) => (path ? `${where()}/${path}` : where());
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
  /** What is directly in a folder, hidden files included. */
  const inside = async (dir: string) => {
    const at = full(dir);
    if (!(await files.exists(at))) return { files: [], folders: [] };
    const found = await files.list(at);
    const names = (paths: string[]) => paths.map((path) => path.split('/').pop()!).sort();
    return { files: names(found.files), folders: names(found.folders) };
  };
  return {
    get name() {
      return where();
    },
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
      return (await inside(dir)).files;
    },
    async remove(path) {
      if (await files.exists(full(path))) await files.remove(full(path));
    },
    has: (path) => files.exists(full(path)),
    async folders(dir) {
      return (await inside(dir)).folders;
    },
    async removeIfEmpty(dir) {
      const at = full(dir);
      if (!(await files.exists(at))) return true;
      const found = await files.list(at);
      if (found.files.length + found.folders.length > 0) return false;
      // Obsidian removes a folder only when told to take what is in it along, and it has just been seen to be empty.
      await files.rmdir(at, true);
      return true;
    },
  };
}
