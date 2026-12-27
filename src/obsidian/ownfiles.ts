// How the plugin reads the files that are its own: its settings, and the
// recordings that lie beside it.
//
// Obsidian reads and writes a vault's files one after the other, in one queue
// for everybody. When it has just started, another plugin may have put every
// note of the vault into that queue, and a file of a few hundred bytes then
// comes half a minute later. The learner's record belongs into that queue,
// for it is written there too. These files do not: nobody else writes them.

import { FileSystemAdapter, type DataAdapter } from 'obsidian';

/** Reads a file past the queue, where Obsidian offers that: on a computer. Rejects when there is none. */
export function readOwn(adapter: DataAdapter, path: string): Promise<ArrayBuffer> {
  return adapter instanceof FileSystemAdapter
    ? FileSystemAdapter.readLocalFile(adapter.getFullPath(path))
    : adapter.readBinary(path);
}

/** The text of such a file, or null when there is none. */
export async function readOwnText(adapter: DataAdapter, path: string): Promise<string | null> {
  try {
    return new TextDecoder().decode(await readOwn(adapter, path));
  } catch (error) {
    if ((error as { code?: string }).code === 'ENOENT') return null;
    throw error;
  }
}
