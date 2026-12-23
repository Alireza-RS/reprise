// Keeping the practice record in a real folder: the part that talks to the browser.
//
// The rules of the saving itself are in store/vault.ts. Here is everything
// that depends on the browser: asking the learner for a folder, keeping the
// folder between visits, asking for permission again when the browser wants
// that, saving a moment after each change, and saying plainly what state the
// saving is in.
//
// Inside Obsidian there is nothing to ask: the program hands the app a folder
// in the learner's own vault (hostFolder), and saving to it is always on.

import { signal } from '@preact/signals';
import {
  Vault,
  VaultNewerError,
  folderFromHandle,
  type DirectoryHandleLike,
  type SyncResult,
} from '../store/vault';
import { plural } from './format';
import { hostFolder } from './host';
import { now, reloadAll, store } from './state';

type Permission = 'granted' | 'denied' | 'prompt';

/** A folder as the browser hands it over: the folder itself, and the two questions about permission. */
interface PickedFolder extends DirectoryHandleLike {
  queryPermission?(descriptor: { mode: 'readwrite' }): Promise<Permission>;
  requestPermission?(descriptor: { mode: 'readwrite' }): Promise<Permission>;
}

type FolderPicker = (options: {
  id?: string;
  mode?: 'read' | 'readwrite';
  startIn?: string;
}) => Promise<PickedFolder>;

export type VaultStatus =
  /** The app has not looked yet. */
  | { kind: 'starting' }
  /** This browser cannot write to a folder by itself. */
  | { kind: 'unsupported' }
  /** It can, and no folder has been chosen. */
  | { kind: 'none' }
  /** A folder is chosen, and the browser wants the learner's permission again before the app may use it. */
  | { kind: 'paused'; name: string }
  /** Saving works. `checkedAt` is when the folder was last found, or made, up to date. */
  | { kind: 'on'; name: string; checkedAt: number }
  /** A folder is chosen and the last save failed. The record is still whole on this device. */
  | { kind: 'trouble'; name: string; reason: string };

export const vaultStatus = signal<VaultStatus>({ kind: 'starting' });
/** True while a save is running. */
export const vaultBusy = signal(false);
/** What the last save that finished found and did, for screens that describe it. */
export const lastSync = signal<SyncResult | null>(null);
/** When a backup file was last saved from this device (ms), or null. For browsers that cannot write to a folder. */
export const lastBackupAt = signal<number | null>(null);

const HANDLE_KEY = 'recordFolder';
const BACKUP_KEY = 'lastBackupAt';
/** A save follows a change after this pause, so that a burst of changes makes one save. */
const SAVE_DELAY_MS = 500;
/** After a save that failed for a passing reason (a file held by another program, say), it is tried again by itself. */
const RETRY_AFTER_MS = [10_000, 30_000, 120_000];
const LOCK_NAME = 'reprise-record-folder';

let handle: PickedFolder | null = null;
let vault: Vault | null = null;
let timer: number | undefined;
let queue: Promise<unknown> = Promise.resolve();
/** The save that has been asked for and has not started yet: a second request joins it. */
let waiting: Promise<SyncResult | null> | null = null;
let failures = 0;
let stopListening: (() => void) | null = null;
let choosing = false;

function picker(): FolderPicker | null {
  const found = (globalThis as { showDirectoryPicker?: FolderPicker }).showDirectoryPicker;
  return typeof found === 'function' ? found.bind(globalThis) : null;
}

/** Whether this browser can write to a folder the learner chooses. */
export function folderSavingSupported(): boolean {
  return picker() !== null;
}

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : '';
}

/** Turns a failed save into the state to show, in words that say what to do. */
async function explain(error: unknown, name: string): Promise<VaultStatus> {
  if (error instanceof VaultNewerError) return { kind: 'trouble', name, reason: error.message };
  const kind = errorName(error);
  if (kind === 'NotAllowedError' || kind === 'SecurityError') {
    // The browser took its permission back, as it does after a while or on a new visit.
    return { kind: 'paused', name };
  }
  if (kind === 'NotFoundError')
    return {
      kind: 'trouble',
      name,
      reason: `The folder “${name}” cannot be found any more. It may have been moved, renamed or deleted, or its drive is not connected. Choose the folder again.`,
    };
  if (kind === 'QuotaExceededError')
    return {
      kind: 'trouble',
      name,
      reason: `There is no room left on the disk that holds “${name}”. Free some space; the next save will try again.`,
    };
  if (kind === 'NoModificationAllowedError' || kind === 'InvalidStateError')
    return {
      kind: 'trouble',
      name,
      reason: `Another program is holding the record file in “${name}”. The next save will try again.`,
    };
  return {
    kind: 'trouble',
    name,
    reason: `Saving to “${name}” failed: ${error instanceof Error ? error.message : String(error)}`,
  };
}

function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = queue.then(work, work);
  queue = next.catch(() => undefined);
  return next;
}

/** One save at a time across every open tab of the app, where the browser can arrange that. */
function acrossTabs<T>(work: () => Promise<T>): Promise<T> {
  const locks = (
    navigator as { locks?: { request(name: string, work: () => Promise<T>): Promise<T> } }
  ).locks;
  return locks ? locks.request(LOCK_NAME, work) : work();
}

function use(folder: PickedFolder): void {
  handle = folder;
  vault = new Vault(store, folderFromHandle(folder), () => now().getTime());
}

/**
 * Saves now: reads what the folder holds, brings in anything this device
 * lacks, and writes the record back if this device holds anything the folder
 * lacks. Returns what happened, or null when it could not be done (the
 * reason is then in `vaultStatus`).
 */
export function saveToFolder(): Promise<SyncResult | null> {
  window.clearTimeout(timer);
  timer = undefined;
  if (waiting) return waiting;
  const asked = inTurn(async () => {
    // From here on a new change needs a save of its own.
    waiting = null;
    const current = vault;
    if (!current) return null;
    const name = current.folder.name;
    vaultBusy.value = true;
    // Whether the save brought anything into this device, even if it failed later on:
    // the screens then have to read the record afresh.
    let broughtIn = false;
    const stopWatching = store.subscribe((change) => {
      if (change.reset) broughtIn = true;
    });
    try {
      const result = await acrossTabs(() => current.sync());
      stopWatching();
      if (broughtIn || result.recordingsBroughtIn > 0) await reloadAll();
      if (vault !== current) return null; // disconnected meanwhile
      failures = 0;
      lastSync.value = result;
      vaultStatus.value = { kind: 'on', name, checkedAt: result.savedAt };
      return result;
    } catch (error) {
      stopWatching();
      if (broughtIn) await reloadAll().catch(() => undefined);
      if (vault !== current) return null;
      const state = await explain(error, name);
      vaultStatus.value = state;
      if (state.kind === 'paused') vault = null;
      const wait = RETRY_AFTER_MS[failures];
      failures += 1;
      if (state.kind === 'trouble' && !(error instanceof VaultNewerError) && wait !== undefined) {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => void saveToFolder(), wait);
      }
      return null;
    } finally {
      vaultBusy.value = false;
    }
  });
  waiting = asked;
  return asked;
}

/** Saves in a moment: after a change here, or after something else has written to the folder. */
export function saveSoon(): void {
  // There is a vault exactly when a folder is chosen and the browser allows its use.
  if (!vault) return;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void saveToFolder(), SAVE_DELAY_MS);
}

/** Leaving: do not sit on a change that is waiting for its pause to end. Resolves when it is in the folder. */
export async function flushFolder(): Promise<void> {
  if (timer !== undefined) void saveToFolder();
  await queue;
}

function listen(): void {
  if (stopListening) return;
  const unsubscribe = store.subscribe(() => saveSoon());
  const onHidden = () => {
    if (document.visibilityState === 'hidden') void flushFolder();
  };
  const onLeave = () => void flushFolder();
  document.addEventListener('visibilitychange', onHidden);
  window.addEventListener('pagehide', onLeave);
  stopListening = () => {
    unsubscribe();
    document.removeEventListener('visibilitychange', onHidden);
    window.removeEventListener('pagehide', onLeave);
    stopListening = null;
  };
}

/** Finishes the saving that is under way and ends it for good: the app is being taken away. */
export async function endVault(): Promise<void> {
  stopListening?.();
  await flushFolder();
  window.clearTimeout(timer);
  timer = undefined;
  vault = null;
}

/** Called once when the app starts: picks up the folder chosen on an earlier visit. */
export async function initVault(): Promise<void> {
  listen();
  try {
    const saved = await store.db.meta.get(BACKUP_KEY);
    lastBackupAt.value = typeof saved?.value === 'number' ? saved.value : null;
  } catch {
    lastBackupAt.value = null;
  }
  const given = hostFolder();
  if (given) {
    vault = new Vault(store, given, () => now().getTime());
    await saveToFolder();
    return;
  }
  if (!folderSavingSupported()) {
    vaultStatus.value = { kind: 'unsupported' };
    return;
  }
  let kept: PickedFolder | null = null;
  try {
    const row = await store.db.meta.get(HANDLE_KEY);
    const value = row?.value as PickedFolder | undefined;
    if (value && typeof value.getFileHandle === 'function') kept = value;
  } catch {
    kept = null;
  }
  if (!kept) {
    vaultStatus.value = { kind: 'none' };
    return;
  }
  handle = kept;
  let state: Permission = 'granted';
  try {
    state = (await kept.queryPermission?.({ mode: 'readwrite' })) ?? 'granted';
  } catch {
    state = 'prompt';
  }
  if (state !== 'granted') {
    vaultStatus.value = { kind: 'paused', name: kept.name };
    return;
  }
  // The state turns to "on" when this first save has succeeded, not before.
  use(kept);
  await saveToFolder();
}

export type ConnectOutcome =
  | { ok: true; result: SyncResult; name: string }
  /** The learner closed the folder window without choosing. */
  | { ok: false; why: 'cancelled' }
  | { ok: false; why: 'failed'; message: string };

/**
 * Asks the learner for a folder and starts saving there. What the folder
 * already holds is merged in first, so this is also how a record is brought
 * back. Must be called from a click or a key press: browsers only open the
 * folder window then.
 */
export async function chooseFolder(): Promise<ConnectOutcome> {
  const pick = picker();
  if (!pick)
    return {
      ok: false,
      why: 'failed',
      message: 'This browser cannot write to a folder by itself.',
    };
  // A second tap while the folder window is open changes nothing.
  if (choosing) return { ok: false, why: 'cancelled' };
  choosing = true;
  let chosen: PickedFolder;
  try {
    chosen = await pick({ id: 'reprise-record', mode: 'readwrite', startIn: 'documents' });
  } catch (error) {
    if (errorName(error) === 'AbortError') return { ok: false, why: 'cancelled' };
    return {
      ok: false,
      why: 'failed',
      message: error instanceof Error ? error.message : String(error),
    };
  } finally {
    choosing = false;
  }
  const before = { handle, vault, status: vaultStatus.value };
  use(chosen);
  const result = await saveToFolder();
  if (!result) {
    const state = vaultStatus.peek();
    const message =
      state.kind === 'trouble'
        ? state.reason
        : `The browser did not allow the app to write to “${chosen.name}”.`;
    // Nothing was saved there, so things stay as they were before this folder was chosen.
    window.clearTimeout(timer);
    timer = undefined;
    failures = 0;
    handle = before.handle;
    vault = before.vault;
    vaultStatus.value = before.status;
    return { ok: false, why: 'failed', message };
  }
  try {
    await store.db.meta.put({ key: HANDLE_KEY, value: chosen });
  } catch {
    // The browser would not keep the folder between visits: saving works until the app is closed.
  }
  return { ok: true, result, name: chosen.name };
}

/**
 * Asks the browser for permission to use the chosen folder again, then
 * saves. Must be called from a click or a key press. Returns true when
 * saving is running again.
 */
export async function resumeFolder(): Promise<boolean> {
  if (!handle) return false;
  let state: Permission = 'denied';
  try {
    state = (await handle.requestPermission?.({ mode: 'readwrite' })) ?? 'granted';
  } catch {
    state = 'denied';
  }
  if (state !== 'granted') {
    vaultStatus.value = { kind: 'paused', name: handle.name };
    return false;
  }
  use(handle);
  return (await saveToFolder()) !== null;
}

async function forget(): Promise<void> {
  window.clearTimeout(timer);
  timer = undefined;
  failures = 0;
  handle = null;
  vault = null;
  lastSync.value = null;
  try {
    await store.db.meta.delete(HANDLE_KEY);
  } catch {
    // Nothing was kept.
  }
  vaultStatus.value = folderSavingSupported() ? { kind: 'none' } : { kind: 'unsupported' };
}

/** Stops saving to the folder. The files in it are left exactly as they are. */
export async function stopSavingToFolder(): Promise<void> {
  // Let a save that is under way finish, so that no file is left half written.
  await inTurn(async () => undefined);
  await forget();
}

/**
 * Erases or replaces the record in one step with the folder's own copy being
 * put aside, for a folder that is always in use: no save can come in between
 * and write the old record back. Returns where the old copy is now, or null
 * when the folder held none.
 */
export function withFolderPutAside(work: () => Promise<void>): Promise<string | null> {
  return inTurn(() =>
    acrossTabs(async () => {
      window.clearTimeout(timer);
      timer = undefined;
      const current = vault;
      const aside = current ? await current.putAside() : null;
      await work();
      return aside && current ? `${current.folder.name}/${aside}` : null;
    }),
  );
}

/** Notes that a backup file was saved just now. */
export async function noteBackupSaved(): Promise<void> {
  const at = now().getTime();
  lastBackupAt.value = at;
  try {
    await store.db.meta.put({ key: BACKUP_KEY, value: at });
  } catch {
    // Only the reminder depends on this.
  }
}

/**
 * In words, what a save found and did. `first` is true for the save made
 * when a folder is chosen; `wasEmpty` when this device held no record before it.
 */
export function describeSync(
  result: SyncResult,
  name: string,
  how: { first: boolean; wasEmpty: boolean },
): string {
  const parts: string[] = [];
  const back: string[] = [];
  if (result.eventsBroughtIn > 0)
    back.push(plural(result.eventsBroughtIn, 'log entry', 'log entries'));
  if (result.docsBroughtIn > 0) back.push(plural(result.docsBroughtIn, 'stored item'));
  if (result.recordingsBroughtIn > 0) back.push(plural(result.recordingsBroughtIn, 'recording'));
  if (back.length > 0) {
    parts.push(
      how.wasEmpty
        ? `Your record is back from the folder “${name}”: ${back.join(', ')}.`
        : `Brought in from the folder “${name}”: ${back.join(', ')}.`,
    );
  } else if (how.first) {
    parts.push(
      result.wrote
        ? `Your record (${plural(result.events, 'log entry', 'log entries')}) is now saved in the folder “${name}”.`
        : how.wasEmpty
          ? `The folder “${name}” holds no record yet. Your practice will be saved there.`
          : `The folder “${name}” already held your record, up to date.`,
    );
  } else {
    parts.push(
      result.wrote
        ? `Saved ${plural(result.events, 'log entry', 'log entries')} to the folder “${name}”.`
        : `The folder “${name}” is up to date.`,
    );
  }
  if (result.setAside)
    parts.push(
      `The record file that was there could not be read. It was kept, untouched, in “set-aside” as ${result.setAside}.`,
    );
  if (result.fromHistory)
    parts.push(
      `The newest daily copy that could be read (${result.fromHistory}) was used in its place, so practice done after that copy was made may be missing.`,
    );
  if (how.first && !(how.wasEmpty && back.length === 0 && !result.wrote))
    parts.push('From now on it is saved there a moment after every piece of practice.');
  return parts.join(' ');
}
