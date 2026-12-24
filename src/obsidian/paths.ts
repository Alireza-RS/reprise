// Which folder of the vault the practice record is in: its name, and what
// becomes of it. Nothing here touches a file or wakes the app.

import { OWN_DIRS, RECORD_FILE, SET_ASIDE_DIR } from '../store/names';

/** Where the record is kept until the learner chooses another folder. */
export const FIRST_FOLDER = 'Reprise';

/** Names that Windows keeps for itself, whatever follows a dot. */
const TAKEN_BY_WINDOWS = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;

/** Brings a path typed by the learner into the form Obsidian uses: "/Music\Practice/ " is "Music/Practice". */
export function tidyPath(typed: string): string {
  return typed
    .replace(/[\u00a0\u202f]/g, ' ')
    .normalize('NFC')
    .split(/[\\/]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .join('/');
}

/**
 * Says why a folder cannot hold the record, or null when it can. A vault is
 * often copied between a computer and a phone, so the name of a folder that is
 * still to be made has to work on all of them and not only on this one.
 */
export function whyNot(
  path: string,
  { present, hidden, isThere }: { present: string; hidden: string; isThere: boolean },
): string | null {
  if (!path) return 'Type a name, or pick a folder from the list.';
  const parts = path.split('/');
  if (parts.some((part) => part === '.' || part === '..'))
    return 'Write the folder as it is found from the top of your vault, without dots for a name.';
  if (parts[0] === hidden || parts.some((part) => part.startsWith('.')))
    return 'Obsidian hides folders whose name starts with a dot, and most sync programs leave them behind. Choose another name.';
  if (!isThere) {
    // eslint-disable-next-line no-control-regex
    if (/[*"<>:|?\u0000-\u001f]/.test(path))
      return 'A folder’s name cannot hold any of these: * " < > : | ?';
    if (parts.some((part) => part.endsWith('.')))
      return 'A folder’s name cannot end with a dot: Windows takes it off again.';
    if (parts.some((part) => TAKEN_BY_WINDOWS.test(part)))
      return 'Windows keeps that name for itself. Choose another one.';
    if (path.length > 180) return 'That name is too long for some devices.';
  }
  const [a, b] = [path.toLowerCase(), present.toLowerCase()];
  if (a === b && path !== present)
    return 'Only capital letters differ from the folder it is in now. Rename the folder in Obsidian’s list of files, and the app follows.';
  if (OWN_DIRS.some((dir) => `${a}/`.startsWith(`${b}/${dir}/`)))
    return 'The record uses that folder for its own copies. Choose one outside it.';
  return null;
}

/** Where a folder is after it, or a folder it lies in, was renamed or moved. Null when that does not concern it. */
export function pathAfterRename(folder: string, from: string, to: string): string | null {
  if (folder === from) return to;
  return folder.startsWith(`${from}/`) ? `${to}${folder.slice(from.length)}` : null;
}

/**
 * The path as the vault spells it. Most devices take "music" and "Music" for
 * the same folder, so what was typed is brought into line with what is there.
 */
export function asSpelled(path: string, folders: readonly string[]): string {
  let so = '';
  for (const part of path.split('/')) {
    const next = so ? `${so}/${part}` : part;
    so = folders.includes(next)
      ? next
      : (folders.find((folder) => folder.toLowerCase() === next.toLowerCase()) ?? next);
  }
  return so;
}

/**
 * The folders of a vault that hold a record, the one written last first.
 * Records that were set aside are not in use and do not count.
 */
export function foldersWithRecord(files: readonly { path: string; written: number }[]): string[] {
  return files
    .filter((file) => file.path.endsWith(`/${RECORD_FILE}`))
    .sort((a, b) => b.written - a.written)
    .map((file) => file.path.slice(0, -RECORD_FILE.length - 1))
    .filter((folder) => !folder.split('/').includes(SET_ASIDE_DIR));
}
