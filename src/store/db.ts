// The app's one database, kept in the browser's own storage (IndexedDB).
//
// The practice record is an append-only log of events: every attempt, every
// review, every verdict. Card schedules and skill estimates are never stored;
// they are rebuilt by replaying the log, so two devices' records can be
// merged by simply pooling their events.
//
// Things that are edited rather than appended (songs, lists, settings) are
// "docs": one record per item with the time it last changed, merged by
// keeping the newer copy. Recordings are stored as blobs.

import Dexie, { type Table } from 'dexie';

export interface EventRecord {
  /** Random unique id, so logs from two devices merge without clashes. */
  id: string;
  /** Which installation recorded it. */
  deviceId: string;
  /** Milliseconds since 1970, from the app's clock. */
  t: number;
  type: string;
  data: unknown;
}

export interface DocRecord {
  /** `${kind}:${id}` */
  key: string;
  kind: string;
  id: string;
  updatedAt: number;
  deviceId: string;
  /** A deleted doc stays as a tombstone so the deletion survives a merge. */
  deleted?: boolean;
  data: unknown;
}

export interface BlobRecord {
  id: string;
  kind: string;
  createdAt: number;
  mime: string;
  blob: Blob;
  meta?: unknown;
}

export interface MetaRecord {
  key: string;
  value: unknown;
}

/**
 * Storage belongs to the web origin, and every GitHub Pages site of one
 * account shares an origin, so the database carries a distinctive name.
 */
export const DB_NAME = 'reprise-practice-v1';

export class RepriseDb extends Dexie {
  events!: Table<EventRecord, string>;
  docs!: Table<DocRecord, string>;
  blobs!: Table<BlobRecord, string>;
  meta!: Table<MetaRecord, string>;

  constructor(name: string = DB_NAME, options?: ConstructorParameters<typeof Dexie>[1]) {
    super(name, options);
    this.version(1).stores({
      events: 'id, t, type',
      docs: 'key, kind, updatedAt',
      blobs: 'id, kind, createdAt',
      meta: 'key',
    });
  }
}
