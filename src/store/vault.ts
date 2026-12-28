// The vault: a copy of the whole practice record in a real folder on disk.
//
// A web page keeps its data in a storage box that belongs to the browser.
// The browser can empty that box: when the learner clears "site data", when
// a cleaner tool runs, when the browser is reset or reinstalled. A file in
// Documents is outside the browser's reach, so the record is also written
// there, automatically, and can be read back from there.
//
// The rules that make this safe:
//
//  1. Read before writing. Whatever the folder already holds is merged into
//     this device first, and only then is the file rewritten. So an app that
//     has just been emptied can never replace a full record with an empty
//     one, and two devices that share one folder (through OneDrive, say)
//     each end up with everything the other did.
//  2. Merging loses nothing. The log is a list of events with unique ids, so
//     merging is pooling. Songs and settings keep whichever copy changed last.
//  3. A file that cannot be read is never overwritten. It is copied aside
//     first, under its own name.
//  4. Once a day, before the first save, the record as it stood is copied
//     into "history". Two weeks of those are kept.
//
// This file knows nothing about browsers. It works on a `VaultFolder`: a
// real folder handle fits (see folderFromHandle), so does a pretend one in
// tests, and so will the desktop program's own files.

import type { BlobRecord } from './db';
import { seedFrom } from '../engine/random';
import {
  HISTORY_DIR,
  NOTE_FILE,
  RECORDINGS_DIR,
  RECORD_FILE,
  SET_ASIDE_DIR,
  VAULT_NOTE_FILE,
} from './names';
import {
  BACKUP_FORMAT,
  BACKUP_VERSION,
  GONE_KIND,
  validateBackup,
  type BackupFile,
  type Store,
} from './store';

export * from './names';
/** How many daily copies are kept, unless the learner has chosen another number. */
export const HISTORY_DAYS = 14;

/** Left in the folder once, so that whoever finds these files later knows what they are. */
export const NOTE_TEXT = `Reprise keeps your practice record in this folder.

${RECORD_FILE}
    The whole record: every attempt and review, your songs and your settings.
    The app rewrites it after you practise. It is plain text.

${HISTORY_DIR}
    One copy a day of the record as it stood before that day's first save.
    The last ${HISTORY_DAYS} are kept, or as many as you chose in Settings.

${RECORDINGS_DIR}
    Your recordings, one file each, and a list (index.json) that says what each one is.

${SET_ASIDE_DIR}
    Only appears if a record file could not be read. The file is copied here,
    untouched, before a new one is written.

To get the record back after a browser has cleared its storage, or on another
computer: open Reprise, choose "Bring your record back from its folder" on the
first page (or "Choose a folder" in Settings) and pick this folder. Whatever
is here is merged in before anything is written, so an app that has been
emptied cannot replace a full record with an empty one.

You can copy this whole folder somewhere else as a spare. Please do not edit
the files by hand.
`;

// Up to 1.23.2 the note was a text file in a vault as well. The four wordings
// it ever had: how many letters, and a number made from all of them.
const TEXT_NOTES = [
  [1031, 723_532_828],
  [1263, 1_283_035_287],
  [1016, 719_074_582],
  [1053, 120_405_513],
] as const;

/** Whether such a text file still says word for word what the app wrote. Line ends do not count: programs that copy files change them. */
function isUntouched(text: string | null): boolean {
  const words = (text ?? '').replaceAll('\r\n', '\n');
  return TEXT_NOTES.some(([length, sum]) => words.length === length && seedFrom(words) === sum);
}

/** Whether a note found beside a record is one the app left, whichever version and shell of it that was. */
export function isOurNote(text: string | null): boolean {
  return /^(?:The Reprise plugin for Obsidian|Reprise) keeps your practice record in this folder\./.test(
    text ?? '',
  );
}

/** The record in the folder was written by a newer version of the app than this one. Nothing is touched. */
export class VaultNewerError extends Error {
  constructor() {
    super(
      'The record in this folder was written by a newer version of the app. Nothing was changed. Reload the app to get the newer version, then save again.',
    );
    this.name = 'VaultNewerError';
  }
}

/** The few things the vault needs from a folder. Paths use "/" and are relative to the folder. */
export interface VaultFolder {
  /** The folder's own name, to show the learner. */
  readonly name: string;
  /** The text of a file, or null when it is not there. */
  readText(path: string): Promise<string | null>;
  readBlob(path: string): Promise<Blob | null>;
  /** Writes a whole file. The old content stays until the new one is complete. */
  write(path: string, data: string | Blob): Promise<void>;
  /** Names of the files directly inside a sub-folder ("" for the folder itself). Empty when it is not there. */
  list(dir: string): Promise<string[]>;
  /** Deletes a file. Deleting one that is not there is not an error. */
  remove(path: string): Promise<void>;
  /** The Markdown note to leave beside the record, where the folder is in an Obsidian vault. */
  readonly note?: string;
}

export interface SyncResult {
  /** Log entries the folder held that this device did not have. */
  eventsBroughtIn: number;
  /** Songs, settings and other stored items the folder held in a newer copy. */
  docsBroughtIn: number;
  recordingsBroughtIn: number;
  /** Recordings that the folder holds and this device still lacks, because only so many were asked for. */
  recordingsLeft: number;
  /** Log entries in the record after this save. */
  events: number;
  /** True when the record file was rewritten. */
  wrote: boolean;
  recordingsWritten: number;
  /** Name of the copy made of a record file that could not be read, or null. */
  setAside: string | null;
  /** Name of the daily copy that stood in for a record file that was missing or unreadable, or null. */
  fromHistory: string | null;
  savedAt: number;
}

export interface RecordingEntry {
  id: string;
  kind: string;
  createdAt: number;
  mime: string;
  meta?: unknown;
  file: string;
}

const EXTENSIONS: Record<string, string> = {
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/flac': 'flac',
  'audio/x-flac': 'flac',
  'audio/opus': 'opus',
  'audio/aiff': 'aif',
  'audio/x-aiff': 'aif',
};

/** A file name that every system accepts, made from a recording's id. */
export function recordingFileName(id: string, mime: string): string {
  const safe = id.replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 120) || 'recording';
  const ext = EXTENSIONS[mime.split(';')[0]!.trim().toLowerCase()] ?? 'bin';
  return `${safe}.${ext}`;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** The calendar day of a moment, in the device's own time zone: "2026-12-19". */
export function dayStamp(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function timeStamp(ms: number): string {
  const d = new Date(ms);
  return `${dayStamp(ms)}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

const DAILY_NAME = /^reprise-record-\d{4}-\d\d-\d\d\.json$/;
/** The same, or with a number in brackets: added where two folders that became one each had a copy for that day. */
const DAILY_NAME_NUMBERED = /^reprise-record-\d{4}-\d\d-\d\d(?: \(\d+\))?\.json$/;

/** Reads a record file's text. A file from a newer version of the app is told apart from a damaged one. */
function parseRecord(text: string): BackupFile | 'newer' | 'damaged' {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return 'damaged';
  }
  if (
    typeof raw === 'object' &&
    raw !== null &&
    (raw as { format?: unknown }).format === BACKUP_FORMAT &&
    typeof (raw as { version?: unknown }).version === 'number' &&
    (raw as { version: number }).version > BACKUP_VERSION
  )
    return 'newer';
  try {
    return validateBackup(raw);
  } catch {
    return 'damaged';
  }
}

/** What one copy of the record has that another lacks. */
function newerIn(a: BackupFile, b: BackupFile): { events: number; docs: number } {
  const ids = new Set(b.events.map((e) => e.id));
  const changed = new Map(b.docs.map((d) => [d.key, d.updatedAt]));
  return {
    events: a.events.reduce((n, e) => n + (ids.has(e.id) ? 0 : 1), 0),
    docs: a.docs.reduce((n, d) => n + ((changed.get(d.key) ?? -Infinity) < d.updatedAt ? 1 : 0), 0),
  };
}

/** True when a record file holds everything that another one does. Two files that cannot both be read are never taken for equal. */
export function coveredBy(text: string | null, other: string | null): boolean {
  if (text === null || other === null) return false;
  const [a, b] = [parseRecord(text), parseRecord(other)];
  if (typeof a === 'string' || typeof b === 'string') return false;
  const more = newerIn(a, b);
  return more.events + more.docs === 0;
}

/** What the list beside the recordings says is there. Null when there is no list, or none that can be read. */
export function listedRecordings(text: string | null): RecordingEntry[] | null {
  if (!text) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter(
      (e): e is RecordingEntry =>
        typeof e === 'object' &&
        e !== null &&
        typeof (e as RecordingEntry).id === 'string' &&
        typeof (e as RecordingEntry).file === 'string',
    );
  } catch {
    return null;
  }
}

/** The daily copies in a folder. The learner may have a folder "history" of their own there: anything else in it is not ours. */
export async function dailyCopies(folder: VaultFolder): Promise<string[]> {
  return (await folder.list(HISTORY_DIR))
    .filter((name) => DAILY_NAME_NUMBERED.test(name))
    .map((name) => `${HISTORY_DIR}/${name}`);
}

export class Vault {
  /** The record file as this vault last read or wrote it, so that an unchanged file is not parsed again. */
  private last: { text: string; record: BackupFile } | null = null;
  private noteLeft = false;
  private readonly now: () => number;
  /** How many daily copies to keep. Asked each time, because the learner can change it. */
  private readonly historyDays: () => number;

  constructor(
    private readonly store: Store,
    readonly folder: VaultFolder,
    options: { now?: () => number; historyDays?: () => number } = {},
  ) {
    this.now = options.now ?? (() => Date.now());
    this.historyDays = options.historyDays ?? (() => HISTORY_DAYS);
  }

  /**
   * Brings in whatever the folder holds that this device lacks, then writes
   * the record back if this device holds anything the folder lacks.
   */
  async sync({ mostRecordings = Infinity } = {}): Promise<SyncResult> {
    const at = this.now();
    const result: SyncResult = {
      eventsBroughtIn: 0,
      docsBroughtIn: 0,
      recordingsBroughtIn: 0,
      recordingsLeft: 0,
      events: 0,
      wrote: false,
      recordingsWritten: 0,
      setAside: null,
      fromHistory: null,
      savedAt: at,
    };

    const onDisk = await this.folder.readText(RECORD_FILE);
    /** The folder's record, when its file is there, whole and readable. */
    let inFile: { text: string; record: BackupFile } | null = null;
    if (onDisk !== null && onDisk.trim() !== '') {
      if (this.last && this.last.text === onDisk) {
        inFile = this.last;
      } else {
        const parsed = parseRecord(onDisk);
        if (parsed === 'newer') throw new VaultNewerError();
        if (parsed === 'damaged') {
          // Rule 3: it cannot be read, so it is copied aside under its own name before anything is written.
          const name = `reprise-record-${timeStamp(at)}.json`;
          await this.folder.write(`${SET_ASIDE_DIR}/${name}`, onDisk);
          result.setAside = name;
        } else {
          inFile = { text: onDisk, record: parsed };
        }
      }
    }

    // What the folder has to give: its record or, when that is missing or
    // unreadable, the newest daily copy that can still be read.
    let theirs = inFile?.record ?? null;
    if (!theirs) {
      const rescue = await this.newestDailyCopy();
      if (rescue) {
        theirs = rescue.record;
        result.fromHistory = rescue.name;
      }
    }

    // Rule 1: read before writing.
    let mine = await this.store.exportBackup();
    if (theirs) {
      const fresh = newerIn(theirs, mine);
      if (fresh.events + fresh.docs > 0) {
        const merged = await this.store.importBackup(theirs, 'merge');
        result.eventsBroughtIn = merged.eventsAdded;
        result.docsBroughtIn = merged.docsUpdated;
        mine = await this.store.exportBackup();
      }
    }

    const recordings = await this.syncRecordings(mostRecordings);
    result.recordingsBroughtIn = recordings.broughtIn;
    result.recordingsLeft = recordings.left;
    result.recordingsWritten = recordings.written;
    result.events = mine.events.length;

    // The file is rewritten only when this device holds something it lacks.
    const ahead = inFile ? newerIn(mine, inFile.record) : null;
    if (!ahead || ahead.events + ahead.docs > 0) {
      if (inFile) await this.keepDailyCopy(inFile.text, at);
      const text = JSON.stringify(mine);
      await this.folder.write(RECORD_FILE, text);
      this.last = { text, record: mine };
      result.wrote = true;
      await this.leaveNote();
    } else {
      this.last = inFile;
      // The text file of an earlier version gives way at once, and not only after the next practice.
      if (this.folder.note !== undefined) await this.leaveNote();
    }
    return result;
  }

  /** Whether another folder's record holds everything this device does. */
  async isWholeIn(folder: VaultFolder): Promise<boolean> {
    const text = await folder.readText(RECORD_FILE);
    const theirs = text === null ? 'damaged' : parseRecord(text);
    if (typeof theirs === 'string') return false;
    const ahead = newerIn(await this.store.exportBackup(), theirs);
    return ahead.events + ahead.docs === 0;
  }

  /**
   * Moves the whole record (its file, the daily copies, the recordings) into
   * one folder under "set-aside". For a record that is being erased or
   * replaced on purpose: left where it was, the next save would read it
   * straight back in. Nothing is deleted. Returns that folder's path, or null
   * when there was nothing to move.
   */
  async putAside(): Promise<string | null> {
    const dir = `${SET_ASIDE_DIR}/${timeStamp(this.now())}`;
    const index = `${RECORDINGS_DIR}/index.json`;
    const listed = listedRecordings(await this.folder.readText(index));
    const paths = [
      RECORD_FILE,
      ...(await dailyCopies(this.folder)),
      ...(listed ?? []).map((entry) => `${RECORDINGS_DIR}/${entry.file}`),
      ...(listed ? [index] : []),
    ];
    const held: string[] = [];
    // Every copy is made before the first original goes, so that stopping half way loses nothing.
    for (const path of paths) {
      const blob = await this.folder.readBlob(path);
      if (!blob) continue;
      await this.folder.write(`${dir}/${path}`, blob);
      held.push(path);
    }
    for (const path of held) await this.folder.remove(path);
    this.last = null;
    return held.length > 0 ? dir : null;
  }

  /** Rule 4: one copy per day of the record as it stood before that day's first save. */
  private async keepDailyCopy(previous: string, at: number): Promise<void> {
    const names = await this.folder.list(HISTORY_DIR);
    const today = `reprise-record-${dayStamp(at)}.json`;
    if (!names.includes(today)) {
      await this.folder.write(`${HISTORY_DIR}/${today}`, previous);
      names.push(today);
    }
    const dated = names.filter((n) => DAILY_NAME.test(n)).sort();
    for (const old of dated.slice(0, Math.max(0, dated.length - Math.max(1, this.historyDays()))))
      await this.folder.remove(`${HISTORY_DIR}/${old}`);
  }

  /** The newest daily copy that this version of the app can read. */
  private async newestDailyCopy(): Promise<{ name: string; record: BackupFile } | null> {
    const names = (await this.folder.list(HISTORY_DIR)).filter((n) => DAILY_NAME.test(n));
    for (const name of names.sort().reverse()) {
      const text = await this.folder.readText(`${HISTORY_DIR}/${name}`);
      if (!text) continue;
      const parsed = parseRecord(text);
      if (typeof parsed !== 'string') return { name, record: parsed };
    }
    return null;
  }

  private async leaveNote(): Promise<void> {
    if (this.noteLeft) return;
    const [plain, markdown] = [
      await this.folder.readText(NOTE_FILE),
      await this.folder.readText(VAULT_NOTE_FILE),
    ];
    const { note } = this.folder;
    if (note === undefined) {
      if (plain === null && !isOurNote(markdown)) await this.folder.write(NOTE_FILE, NOTE_TEXT);
    } else {
      if (markdown === null) await this.folder.write(VAULT_NOTE_FILE, note);
      if (isUntouched(plain) && isOurNote(markdown ?? note))
        // Where another program is holding it, it stays until the next start.
        await this.folder.remove(NOTE_FILE).catch(() => {});
    }
    this.noteLeft = true;
  }

  /** Recordings travel as files of their own, with a list beside them that says what each one is. At most so many are brought in. */
  private async syncRecordings(
    most: number,
  ): Promise<{ broughtIn: number; left: number; written: number }> {
    const indexPath = `${RECORDINGS_DIR}/index.json`;
    const listed = listedRecordings(await this.folder.readText(indexPath)) ?? [];
    const gone = new Set((await this.store.listDocs(GONE_KIND)).map((d) => d.id));
    const local: BlobRecord[] = [];
    for (const record of await this.store.allBlobs()) {
      // Deleted on another device: this device's copy goes too.
      if (gone.has(record.id)) await this.store.dropBlob(record.id);
      else local.push(record);
    }
    const have = new Set(local.map((b) => b.id));
    let changed = false;
    let broughtIn = 0;
    let left = 0;
    let written = 0;

    const kept: RecordingEntry[] = [];
    for (const entry of listed) {
      if (gone.has(entry.id)) {
        await this.folder.remove(`${RECORDINGS_DIR}/${entry.file}`);
        changed = true;
        continue;
      }
      if (!have.has(entry.id) && broughtIn >= most) left += 1;
      else if (!have.has(entry.id)) {
        const blob = await this.folder.readBlob(`${RECORDINGS_DIR}/${entry.file}`);
        if (!blob) {
          changed = true; // listed, but the file is not there: drop the entry
          continue;
        }
        await this.store.restoreBlob({
          id: entry.id,
          kind: entry.kind ?? 'recording',
          createdAt: entry.createdAt ?? 0,
          mime: entry.mime ?? blob.type ?? 'application/octet-stream',
          meta: entry.meta,
          blob: new Blob([blob], { type: entry.mime ?? blob.type }),
        });
        broughtIn += 1;
      }
      kept.push(entry);
    }
    const inFolder = new Set(kept.map((e) => e.id));
    for (const record of local) {
      if (inFolder.has(record.id)) continue;
      const file = recordingFileName(record.id, record.mime);
      await this.folder.write(`${RECORDINGS_DIR}/${file}`, record.blob);
      kept.push({
        id: record.id,
        kind: record.kind,
        createdAt: record.createdAt,
        mime: record.mime,
        meta: record.meta,
        file,
      });
      written += 1;
      changed = true;
    }
    if (changed) {
      kept.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
      await this.folder.write(indexPath, JSON.stringify(kept, null, 2));
    }
    return { broughtIn, left, written };
  }
}

/**
 * What the folder's record file holds, without changing anything: for "is
 * there a record here?". Null when there is no record file.
 */
export async function peekRecord(
  folder: VaultFolder,
): Promise<{ events: number; lastAt: number | null } | 'unreadable' | 'newer' | null> {
  const text = await folder.readText(RECORD_FILE);
  if (text === null || text.trim() === '') return null;
  const parsed = parseRecord(text);
  if (parsed === 'newer') return 'newer';
  if (parsed === 'damaged') return 'unreadable';
  return {
    events: parsed.events.length,
    lastAt: parsed.events.reduce<number | null>(
      (max, e) => (max === null || e.t > max ? e.t : max),
      null,
    ),
  };
}

// ---- a real folder, as the browser hands it over ---------------------------

/** The parts of the browser's folder handle that are used here. */
export interface DirectoryHandleLike {
  readonly name: string;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirectoryHandleLike>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileHandleLike>;
  removeEntry(name: string): Promise<void>;
  keys(): AsyncIterable<string>;
}

export interface FileHandleLike {
  getFile(): Promise<Blob>;
  createWritable(): Promise<{
    write(data: string | Blob): Promise<void>;
    close(): Promise<void>;
    abort?(): Promise<void>;
  }>;
}

function notThere(error: unknown): boolean {
  return (
    error instanceof Error && (error.name === 'NotFoundError' || error.name === 'TypeMismatchError')
  );
}

/** Wraps a folder handle from the browser (or its private file system) as a VaultFolder. */
export function folderFromHandle(root: DirectoryHandleLike): VaultFolder {
  const locate = async (path: string, create: boolean) => {
    const parts = path.split('/').filter(Boolean);
    const name = parts.pop() ?? '';
    let dir = root;
    for (const part of parts) dir = await dir.getDirectoryHandle(part, { create });
    return { dir, name };
  };
  const file = async (path: string): Promise<Blob | null> => {
    try {
      const { dir, name } = await locate(path, false);
      return await (await dir.getFileHandle(name)).getFile();
    } catch (error) {
      if (notThere(error)) return null;
      throw error;
    }
  };
  return {
    name: root.name,
    async readText(path) {
      const found = await file(path);
      return found ? found.text() : null;
    },
    readBlob: file,
    async write(path, data) {
      const { dir, name } = await locate(path, true);
      const handle = await dir.getFileHandle(name, { create: true });
      // The browser writes to a hidden copy and swaps it in on close, so a write that is cut short leaves the old file whole.
      const out = await handle.createWritable();
      try {
        await out.write(data);
        await out.close();
      } catch (error) {
        await out.abort?.().catch(() => undefined);
        throw error;
      }
    },
    async list(dirPath) {
      try {
        let dir = root;
        for (const part of dirPath.split('/').filter(Boolean))
          dir = await dir.getDirectoryHandle(part);
        const names: string[] = [];
        for await (const name of dir.keys()) names.push(name);
        return names.sort();
      } catch (error) {
        if (notThere(error)) return [];
        throw error;
      }
    },
    async remove(path) {
      try {
        const { dir, name } = await locate(path, false);
        await dir.removeEntry(name);
      } catch (error) {
        if (!notThere(error)) throw error;
      }
    },
  };
}

/** A folder that lives in memory: for tests, and as the plainest statement of what a VaultFolder is. */
export class MemoryFolder implements VaultFolder {
  readonly files = new Map<string, string | Blob>();
  /** How many times each path was written, for tests that check what was and was not touched. */
  readonly writes = new Map<string, number>();

  constructor(readonly name = 'Pretend folder') {}

  async readText(path: string): Promise<string | null> {
    const found = this.files.get(path);
    if (found === undefined) return null;
    return typeof found === 'string' ? found : found.text();
  }

  async readBlob(path: string): Promise<Blob | null> {
    const found = this.files.get(path);
    if (found === undefined) return null;
    return typeof found === 'string' ? new Blob([found]) : found;
  }

  async write(path: string, data: string | Blob): Promise<void> {
    this.files.set(path, data);
    this.writes.set(path, (this.writes.get(path) ?? 0) + 1);
  }

  async list(dir: string): Promise<string[]> {
    const prefix = dir ? `${dir.replace(/\/+$/, '')}/` : '';
    const names: string[] = [];
    for (const path of this.files.keys()) {
      if (!path.startsWith(prefix)) continue;
      const rest = path.slice(prefix.length);
      if (!rest.includes('/')) names.push(rest);
    }
    return names.sort();
  }

  async remove(path: string): Promise<void> {
    this.files.delete(path);
  }

  async has(path: string): Promise<boolean> {
    if (path === '') return this.files.size > 0;
    return [...this.files.keys()].some((name) => name === path || name.startsWith(`${path}/`));
  }

  async folders(dir: string): Promise<string[]> {
    const prefix = dir ? `${dir.replace(/\/+$/, '')}/` : '';
    const names = new Set<string>();
    for (const path of this.files.keys()) {
      const rest = path.startsWith(prefix) ? path.slice(prefix.length) : '';
      if (rest.includes('/')) names.add(rest.split('/')[0]!);
    }
    return [...names].sort();
  }

  /** A folder that lives in memory is there as long as something is in it. */
  async removeIfEmpty(dir: string): Promise<boolean> {
    return (await this.list(dir)).length + (await this.folders(dir)).length === 0;
  }
}
