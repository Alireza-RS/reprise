// Moving the record to another folder.
//
// The learner may keep the record wherever they like, and may change their
// mind. What makes that safe is the order of the steps:
//
//  1. The old folder is read in and brought up to date, so that this device
//     holds everything the folder holds.
//  2. The same is done with the new folder. If that one holds a record too, the
//     two become one, and the whole of it is written there.
//  3. The rest is copied over: the daily copies, what was set aside, backups.
//  4. The new folder is named as the one in use.
//  5. Only now does the old folder lose anything, and it loses a file only after
//     the new one has been read again and found to hold the same.
//
// So at every moment at least one of the two folders holds everything. If the
// computer stops half way, the old folder is still the one in use, or both are
// whole. Files the app did not make are never touched.

import {
  BACKUPS_DIR,
  NOTE_FILE,
  OWN_DIRS,
  RECORDINGS_DIR,
  RECORD_FILE,
  SET_ASIDE_DIR,
  VAULT_NOTE_FILE,
} from './names';
import {
  Vault,
  coveredBy,
  dailyCopies,
  isOurNote,
  listedRecordings,
  type SyncResult,
  type VaultFolder,
} from './vault';
import type { Store } from './store';

/** A folder that can also be looked through and tidied. */
export interface RoomyFolder extends VaultFolder {
  /** Whether a file or a sub-folder is there ("" for the folder itself). */
  has(path: string): Promise<boolean>;
  /** Names of the folders directly inside a sub-folder ("" for the folder itself). Empty when it is not there. */
  folders(dir: string): Promise<string[]>;
  /** Removes a sub-folder ("" for the folder itself) if there is nothing in it. True when it is gone. */
  removeIfEmpty(dir: string): Promise<boolean>;
}

export interface MoveReport {
  /** What was found in the new folder, and what was written there. */
  sync: SyncResult;
  /** How many files left the old folder. */
  moved: number;
  /** Files of the record that are still in the old folder as well, because they could not be shown to be whole in the new one. */
  kept: string[];
  /** Names of other things in the old folder. They were left alone. */
  others: string[];
  /** Whether the old folder was empty at the end and has been removed. */
  gone: boolean;
}

// The names the app gives its files. A number in brackets was added where two
// folders held different files of one name.
const NUMBER = String.raw`(?: \(\d+\))?`;
const DAY = String.raw`\d{4}-\d\d-\d\d`;
const PUT_ASIDE = new RegExp(`^reprise-record-${DAY}-\\d{6}${NUMBER}\\.json$`);
const ASIDE_DIR = new RegExp(`^${DAY}-\\d{6}${NUMBER}$`);
const BACKUP = new RegExp(`^reprise-backup-.*\\.json$`);

/** Every file under a sub-folder, however deep. */
async function everythingIn(folder: RoomyFolder, dir: string): Promise<string[]> {
  const found = (await folder.list(dir)).map((name) => `${dir}/${name}`);
  for (const sub of await folder.folders(dir))
    found.push(...(await everythingIn(folder, `${dir}/${sub}`)));
  return found;
}

/** The files that travel as they are: daily copies, what was set aside, backups. */
async function loose(folder: RoomyFolder): Promise<string[]> {
  const matching = async (dir: string, pattern: RegExp) =>
    (await folder.list(dir)).filter((name) => pattern.test(name)).map((name) => `${dir}/${name}`);
  const out = [
    ...(await dailyCopies(folder)),
    ...(await matching(SET_ASIDE_DIR, PUT_ASIDE)),
    ...(await matching(BACKUPS_DIR, BACKUP)),
  ];
  for (const dir of (await folder.folders(SET_ASIDE_DIR)).filter((name) => ASIDE_DIR.test(name)))
    out.push(...(await everythingIn(folder, `${SET_ASIDE_DIR}/${dir}`)));
  return out;
}

async function sameBytes(a: Blob, b: Blob): Promise<boolean> {
  if (a.size !== b.size) return false;
  const [x, y] = [new Uint8Array(await a.arrayBuffer()), new Uint8Array(await b.arrayBuffer())];
  return x.every((byte, i) => byte === y[i]);
}

function numbered(path: string, n: number): string {
  return path.replace(/(\.[^./]+)?$/, (ending) => ` (${n})${ending}`);
}

/** Copies one file under its own name, or under a numbered one where a different file has that name. Returns where it is now. */
async function carry(from: RoomyFolder, to: RoomyFolder, path: string): Promise<string | null> {
  const mine = await from.readBlob(path);
  if (!mine) return null;
  for (let n = 1; ; n += 1) {
    const target = n === 1 ? path : numbered(path, n);
    const there = await to.readBlob(target);
    if (!there) {
      await to.write(target, mine);
      return target;
    }
    if (await sameBytes(mine, there)) return target;
  }
}

/** Whether a recording listed in one folder is listed in the other, with the same sound in it. */
async function hasRecording(
  from: RoomyFolder,
  to: RoomyFolder,
  file: string,
  copy: string | undefined,
): Promise<boolean> {
  if (!copy) return false;
  const [mine, theirs] = [
    await from.readBlob(`${RECORDINGS_DIR}/${file}`),
    await to.readBlob(`${RECORDINGS_DIR}/${copy}`),
  ];
  // Listed, but not there: nothing is lost with the entry.
  if (!mine) return true;
  return !!theirs && (await sameBytes(mine, theirs));
}

/** The app's own notes in a folder that say what the record is. A learner may have one of that name as well. */
async function ourNotes(folder: RoomyFolder): Promise<string[]> {
  const out: string[] = [];
  for (const name of [NOTE_FILE, VAULT_NOTE_FILE])
    if (isOurNote(await folder.readText(name).catch(() => null))) out.push(name);
  return out;
}

/** Names of the things directly in a folder that the app has not put there. */
export async function otherThings(folder: RoomyFolder): Promise<string[]> {
  const ours = [RECORD_FILE, ...(await ourNotes(folder))];
  const files = (await folder.list('')).filter((name) => !ours.includes(name));
  const own: readonly string[] = OWN_DIRS;
  return [...files, ...(await folder.folders('')).filter((name) => !own.includes(name))];
}

/**
 * Moves the record from one folder to another. `settle` is called when the new
 * folder holds everything: from then on it is the folder in use. When anything
 * fails before that, the error is passed on and the old folder is as it was.
 */
export async function moveRecord(
  store: Store,
  from: RoomyFolder,
  to: RoomyFolder,
  settle: (vault: Vault) => Promise<void>,
  options: { now?: () => number; historyDays?: () => number } = {},
): Promise<MoveReport> {
  await new Vault(store, from, options).sync();
  const vault = new Vault(store, to, options);
  const sync = await vault.sync();
  const carried = new Map<string, string>();
  for (const path of await loose(from)) {
    const target = await carry(from, to, path);
    if (target) carried.set(path, target);
  }
  await settle(vault);

  // From here on the new folder is the one in use, and nothing below may undo that.
  let moved = 0;
  const kept: string[] = [];
  const drop = async (path: string, safe: () => Promise<boolean>) => {
    try {
      if (await safe()) {
        await from.remove(path);
        moved += 1;
        return true;
      }
    } catch {
      // It could not be read or removed (another program may be holding it): it stays where it is.
    }
    kept.push(path);
    return false;
  };

  if ((await from.readText(RECORD_FILE).catch(() => null)) !== null)
    await drop(RECORD_FILE, async () =>
      coveredBy(await from.readText(RECORD_FILE), await to.readText(RECORD_FILE)),
    );
  for (const [path, target] of carried)
    await drop(path, async () => {
      const [mine, copy] = [await from.readBlob(path), await to.readBlob(target)];
      return !!mine && !!copy && (await sameBytes(mine, copy));
    });

  const index = `${RECORDINGS_DIR}/index.json`;
  const listed = listedRecordings(await from.readText(index).catch(() => null));
  if (listed) {
    const copies = new Map(
      (listedRecordings(await to.readText(index).catch(() => null)) ?? []).map((e) => [
        e.id,
        e.file,
      ]),
    );
    let all = true;
    for (const entry of listed) {
      if (
        !(await drop(`${RECORDINGS_DIR}/${entry.file}`, () =>
          hasRecording(from, to, entry.file, copies.get(entry.id)),
        ))
      )
        all = false;
    }
    // The list goes last, and only when nothing it speaks of is left.
    if (all) await drop(index, async () => true);
  }

  // The note beside the record says that the record is there. It is not any more.
  if (kept.length === 0)
    for (const note of await ourNotes(from)) await drop(note, async () => true);

  let gone = false;
  let others: string[] = [];
  try {
    for (const dir of await from.folders(SET_ASIDE_DIR)) {
      for (const sub of await from.folders(`${SET_ASIDE_DIR}/${dir}`))
        await from.removeIfEmpty(`${SET_ASIDE_DIR}/${dir}/${sub}`);
      await from.removeIfEmpty(`${SET_ASIDE_DIR}/${dir}`);
    }
    for (const dir of OWN_DIRS) await from.removeIfEmpty(dir);
    gone = await from.removeIfEmpty('');
    others = gone ? [] : await otherThings(from);
  } catch {
    // An empty folder that will not go does no harm.
  }
  return { sync, moved, kept, others, gone };
}
