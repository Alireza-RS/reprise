import { RepriseDb, type BlobRecord, type DocRecord, type EventRecord } from './db';

export const BACKUP_FORMAT = 'reprise-backup';
export const BACKUP_VERSION = 1;
/**
 * Doc kind that remembers a recording the learner deleted. Recordings are
 * files of their own and carry no history, so without this note a second
 * device, or the folder copy, would bring a deleted recording back.
 */
export const GONE_KIND = 'recording-gone';
/**
 * The openings of records that somebody has asked the app to keep. They are
 * recordings of other people's music, so they stay on the device they were
 * made on: they go into no backup and into no folder.
 */
export const OPENING = 'opening';
const staysHere = ({ kind }: { kind: string }) => kind === OPENING;

export interface BackupBlob {
  id: string;
  kind: string;
  createdAt: number;
  mime: string;
  meta?: unknown;
  /** The recording itself, base64-encoded. */
  base64: string;
}

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  deviceId: string;
  events: EventRecord[];
  docs: DocRecord[];
  blobs: BackupBlob[];
}

export interface ImportResult {
  eventsAdded: number;
  eventsAlreadyPresent: number;
  docsUpdated: number;
  docsKept: number;
  blobsAdded: number;
}

export class BackupError extends Error {}

export interface StoreOptions {
  /** The app's clock, in milliseconds. Injected so tests can move time. */
  now?: () => number;
  /** Makes unique ids. */
  newId?: () => string;
}

type Listener = (change: { events?: EventRecord[]; docs?: boolean; reset?: boolean }) => void;

function defaultId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Very old browsers: random enough for a personal log.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

function base64ToBlob(base64: string, mime: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/** Everything the app remembers, behind one small interface. */
export class Store {
  readonly db: RepriseDb;
  private readonly now: () => number;
  private readonly newId: () => string;
  private listeners = new Set<Listener>();
  /** The changes that are on their way into storage. */
  private underWay = new Set<Promise<unknown>>();
  private device = '';

  constructor(db: RepriseDb, options: StoreOptions = {}) {
    this.db = db;
    this.now = options.now ?? (() => Date.now());
    this.newId = options.newId ?? defaultId;
  }

  /** Opens the database and makes sure this installation has an id. */
  async init(): Promise<void> {
    await this.db.open();
    const existing = await this.db.meta.get('deviceId');
    if (existing && typeof existing.value === 'string') {
      this.device = existing.value;
    } else {
      this.device = this.newId();
      await this.db.meta.put({ key: 'deviceId', value: this.device });
    }
  }

  get deviceId(): string {
    return this.device;
  }

  /** Subscribes to changes. Returns the function that unsubscribes. */
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(change: Parameters<Listener>[0]): void {
    for (const listener of this.listeners) listener(change);
  }

  /** Makes a change, and keeps it in mind until it is stored and whoever listens has been told. */
  private change<T>(work: () => Promise<T>): Promise<T> {
    const change = work();
    this.underWay.add(change);
    const over = () => void this.underWay.delete(change);
    change.then(over, over);
    return change;
  }

  /** Whether a change is still on its way into this device's storage. */
  get isBusy(): boolean {
    return this.underWay.size > 0;
  }

  /** Resolves when every change made until now is stored, or has failed. */
  async settled(): Promise<void> {
    await Promise.allSettled(this.underWay);
  }

  // ---- the event log -------------------------------------------------------

  /** Appends one event to the log. */
  append(type: string, data: unknown, at?: number): Promise<EventRecord> {
    const record: EventRecord = {
      id: this.newId(),
      deviceId: this.device,
      t: at ?? this.now(),
      type,
      data,
    };
    return this.change(async () => {
      await this.db.events.add(record);
      this.emit({ events: [record] });
      return record;
    });
  }

  /** The whole log in time order (ties broken by id, so the order is the same everywhere). */
  async events(): Promise<EventRecord[]> {
    const all = await this.db.events.toArray();
    return all.sort(compareEvents);
  }

  /** Whether this device holds nothing at all yet. */
  async isEmpty(): Promise<boolean> {
    return (await this.db.events.count()) + (await this.db.docs.count()) === 0;
  }

  async eventCount(): Promise<number> {
    return this.db.events.count();
  }

  // ---- docs ----------------------------------------------------------------

  putDoc<T>(kind: string, id: string, data: T, updatedAt?: number): Promise<DocRecord> {
    const record: DocRecord = {
      key: `${kind}:${id}`,
      kind,
      id,
      updatedAt: updatedAt ?? this.now(),
      deviceId: this.device,
      data,
    };
    return this.change(async () => {
      await this.db.docs.put(record);
      this.emit({ docs: true });
      return record;
    });
  }

  async getDoc<T>(kind: string, id: string): Promise<T | undefined> {
    const record = await this.db.docs.get(`${kind}:${id}`);
    return record && !record.deleted ? (record.data as T) : undefined;
  }

  /** All live docs of a kind, as `{ id, data, updatedAt }`. */
  async listDocs<T>(kind: string): Promise<{ id: string; data: T; updatedAt: number }[]> {
    const records = await this.db.docs.where('kind').equals(kind).toArray();
    return records
      .filter((r) => !r.deleted)
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((r) => ({ id: r.id, data: r.data as T, updatedAt: r.updatedAt }));
  }

  deleteDoc(kind: string, id: string): Promise<void> {
    const key = `${kind}:${id}`;
    return this.change(async () => {
      const existing = await this.db.docs.get(key);
      if (!existing) return;
      await this.db.docs.put({
        ...existing,
        deleted: true,
        data: null,
        updatedAt: this.now(),
        deviceId: this.device,
      });
      this.emit({ docs: true });
    });
  }

  // ---- recordings ----------------------------------------------------------

  putBlob(kind: string, blob: Blob, meta?: unknown, id?: string): Promise<BlobRecord> {
    const record: BlobRecord = {
      id: id ?? this.newId(),
      kind,
      createdAt: this.now(),
      mime: blob.type || 'application/octet-stream',
      blob,
      meta,
    };
    return this.change(async () => {
      await this.db.blobs.put(record);
      this.emit({ docs: true });
      return record;
    });
  }

  /** Keeps some files that belong together: all of them, or none. Gives back what each is kept under. */
  putBlobs(kind: string, blobs: readonly Blob[]): Promise<string[]> {
    const createdAt = this.now();
    const records = blobs.map((blob): BlobRecord => ({
      id: this.newId(),
      kind,
      createdAt,
      mime: blob.type || 'application/octet-stream',
      blob,
      meta: undefined,
    }));
    return this.change(async () => {
      await this.db.transaction('rw', this.db.blobs, () => this.db.blobs.bulkAdd(records));
      this.emit({ docs: true });
      return records.map(({ id }) => id);
    });
  }

  async getBlob(id: string): Promise<BlobRecord | undefined> {
    return this.db.blobs.get(id);
  }

  async hasBlob(id: string): Promise<boolean> {
    return (await this.db.blobs.where('id').equals(id).count()) > 0;
  }

  async listBlobs(kind: string): Promise<Omit<BlobRecord, 'blob'>[]> {
    const records = await this.db.blobs.where('kind').equals(kind).toArray();
    return records
      .sort((a, b) => a.createdAt - b.createdAt)
      .map(({ blob: _blob, ...rest }) => rest);
  }

  /** Every recording that travels with the record, with its sound, oldest first. */
  async allBlobs(): Promise<BlobRecord[]> {
    return (await this.db.blobs.toArray())
      .filter((record) => !staysHere(record))
      .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  }

  /** Puts back a recording exactly as it was stored elsewhere: same id, same date. */
  async restoreBlob(record: BlobRecord): Promise<void> {
    await this.db.blobs.put(record);
    this.emit({ docs: true });
  }

  /** Removes this device's copy of a recording that is already marked as deleted elsewhere. */
  async dropBlob(id: string): Promise<void> {
    await this.db.blobs.delete(id);
    this.emit({ docs: true });
  }

  deleteBlob(id: string): Promise<void> {
    return this.change(async () => {
      const record = await this.db.blobs.get(id);
      await this.db.blobs.delete(id);
      if (record && staysHere(record)) {
        this.emit({ docs: true });
        return;
      }
      // The note stays in the record, so that neither a backup nor another device brings the recording back.
      await this.db.docs.put({
        key: `${GONE_KIND}:${id}`,
        kind: GONE_KIND,
        id,
        updatedAt: this.now(),
        deviceId: this.device,
        data: { at: this.now() },
      });
      this.emit({ docs: true });
    });
  }

  // ---- backup --------------------------------------------------------------

  /** Everything in one object, ready to be saved as a JSON file. */
  async exportBackup(options: { includeRecordings?: boolean } = {}): Promise<BackupFile> {
    const events = await this.events();
    const docs = (await this.db.docs.toArray()).sort((a, b) => a.key.localeCompare(b.key));
    const blobs: BackupBlob[] = [];
    if (options.includeRecordings) {
      for (const record of await this.allBlobs()) {
        blobs.push({
          id: record.id,
          kind: record.kind,
          createdAt: record.createdAt,
          mime: record.mime,
          meta: record.meta,
          base64: await blobToBase64(record.blob),
        });
      }
    }
    return {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: new Date(this.now()).toISOString(),
      deviceId: this.device,
      events,
      docs,
      blobs,
    };
  }

  /**
   * Reads a backup back in.
   *  - "merge" adds the events this device does not have yet and keeps the
   *    newer copy of each doc. Importing the same file twice changes nothing.
   *  - "replace" empties this device first.
   */
  async importBackup(file: unknown, mode: 'merge' | 'replace' = 'merge'): Promise<ImportResult> {
    const backup = validateBackup(file);
    const result: ImportResult = {
      eventsAdded: 0,
      eventsAlreadyPresent: 0,
      docsUpdated: 0,
      docsKept: 0,
      blobsAdded: 0,
    };
    await this.db.transaction('rw', this.db.events, this.db.docs, this.db.blobs, async () => {
      if (mode === 'replace') {
        await Promise.all([
          this.db.events.clear(),
          this.db.docs.clear(),
          // What stays on this device is in no backup, so no backup can bring it back.
          this.db.blobs.filter((record) => !staysHere(record)).delete(),
        ]);
      }
      const present = new Set(await this.db.events.toCollection().primaryKeys());
      const fresh = backup.events.filter((e) => !present.has(e.id));
      result.eventsAdded = fresh.length;
      result.eventsAlreadyPresent = backup.events.length - fresh.length;
      if (fresh.length > 0) await this.db.events.bulkAdd(fresh);

      for (const doc of backup.docs) {
        const local = await this.db.docs.get(doc.key);
        if (!local || doc.updatedAt > local.updatedAt) {
          await this.db.docs.put(doc);
          result.docsUpdated += 1;
        } else {
          result.docsKept += 1;
        }
      }
      for (const b of backup.blobs) {
        if (await this.db.blobs.get(b.id)) continue;
        await this.db.blobs.put({
          id: b.id,
          kind: b.kind,
          createdAt: b.createdAt,
          mime: b.mime,
          meta: b.meta,
          blob: base64ToBlob(b.base64, b.mime),
        });
        result.blobsAdded += 1;
      }
    });
    this.emit({ reset: true });
    return result;
  }

  /** Erases the practice record, the library and the recordings on this device. */
  async wipe(): Promise<void> {
    await this.db.transaction('rw', this.db.events, this.db.docs, this.db.blobs, async () => {
      await Promise.all([this.db.events.clear(), this.db.docs.clear(), this.db.blobs.clear()]);
    });
    this.emit({ reset: true });
  }
}

export function compareEvents(a: EventRecord, b: EventRecord): number {
  return a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Checks that an object really is a backup this version can read. */
export function validateBackup(file: unknown): BackupFile {
  if (!isRecord(file) || file.format !== BACKUP_FORMAT) {
    throw new BackupError('This file is not a Reprise backup.');
  }
  if (typeof file.version !== 'number' || file.version > BACKUP_VERSION) {
    throw new BackupError('This backup was made by a newer version of the app.');
  }
  if (!Array.isArray(file.events) || !Array.isArray(file.docs)) {
    throw new BackupError('This backup is incomplete.');
  }
  const events: EventRecord[] = [];
  for (const e of file.events) {
    if (
      !isRecord(e) ||
      typeof e.id !== 'string' ||
      typeof e.t !== 'number' ||
      typeof e.type !== 'string' ||
      typeof e.deviceId !== 'string'
    ) {
      throw new BackupError('This backup holds a damaged practice record.');
    }
    events.push({ id: e.id, deviceId: e.deviceId, t: e.t, type: e.type, data: e.data });
  }
  const docs: DocRecord[] = [];
  for (const d of file.docs) {
    if (
      !isRecord(d) ||
      typeof d.key !== 'string' ||
      typeof d.kind !== 'string' ||
      typeof d.id !== 'string' ||
      typeof d.updatedAt !== 'number'
    ) {
      throw new BackupError('This backup holds a damaged library entry.');
    }
    docs.push({
      key: d.key,
      kind: d.kind,
      id: d.id,
      updatedAt: d.updatedAt,
      deviceId: typeof d.deviceId === 'string' ? d.deviceId : '',
      deleted: d.deleted === true ? true : undefined,
      data: d.data,
    });
  }
  const blobs: BackupBlob[] = [];
  for (const b of Array.isArray(file.blobs) ? file.blobs : []) {
    if (!isRecord(b) || typeof b.id !== 'string' || typeof b.base64 !== 'string') continue;
    blobs.push({
      id: b.id,
      kind: typeof b.kind === 'string' ? b.kind : 'recording',
      createdAt: typeof b.createdAt === 'number' ? b.createdAt : 0,
      mime: typeof b.mime === 'string' ? b.mime : 'application/octet-stream',
      meta: b.meta,
      base64: b.base64,
    });
  }
  return {
    format: BACKUP_FORMAT,
    version: file.version,
    exportedAt: typeof file.exportedAt === 'string' ? file.exportedAt : '',
    deviceId: typeof file.deviceId === 'string' ? file.deviceId : '',
    events,
    docs,
    blobs,
  };
}
