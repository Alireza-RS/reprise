import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { RepriseDb } from '../src/store/db';
import { BackupError, GONE_KIND, OPENING, Store, validateBackup } from '../src/store/store';

let counter = 0;
function makeStore(name: string, clock: { t: number }) {
  const db = new RepriseDb(name, { indexedDB: new IDBFactory(), IDBKeyRange });
  const prefix = name;
  return new Store(db, { now: () => clock.t, newId: () => `${prefix}-${++counter}` });
}

describe('Store', () => {
  const clock = { t: 1_000 };
  let store: Store;

  beforeEach(async () => {
    clock.t = 1_000;
    store = makeStore('a', clock);
    await store.init();
  });

  it('gives the installation a lasting id', async () => {
    const id = store.deviceId;
    expect(id).toMatch(/^a-/);
    const again = new Store(store.db, { now: () => clock.t });
    await again.init();
    expect(again.deviceId).toBe(id);
  });

  it('appends events and returns them in time order', async () => {
    clock.t = 3_000;
    await store.append('attempt', { n: 3 });
    clock.t = 2_000;
    await store.append('attempt', { n: 2 });
    await store.append('review', { n: 1 }, 1_500);
    const events = await store.events();
    expect(events.map((e) => (e.data as { n: number }).n)).toEqual([1, 2, 3]);
    expect(events.every((e) => e.deviceId === store.deviceId)).toBe(true);
    expect(await store.eventCount()).toBe(3);
  });

  it('tells subscribers what changed', async () => {
    const seen: string[] = [];
    const stop = store.subscribe((c) =>
      seen.push(c.events ? `event:${c.events[0]!.type}` : c.reset ? 'reset' : 'docs'),
    );
    await store.append('attempt', {});
    await store.putDoc('song', 's1', { title: 'One' });
    await store.wipe();
    stop();
    await store.append('attempt', {});
    expect(seen).toEqual(['event:attempt', 'docs', 'reset']);
  });

  it('can wait for what is still on its way into storage', async () => {
    let told = 0;
    store.subscribe(() => (told += 1));
    // Nothing here is waited for by whoever asked for it.
    void store.append('attempt', { n: 1 });
    void store.putDoc('settings', 'prefs', { a: 1 });
    expect(told).toBe(0);
    await store.settled();
    expect(told).toBe(2);
    expect(await store.eventCount()).toBe(1);
    expect(await store.getDoc('settings', 'prefs')).toEqual({ a: 1 });

    void store.deleteDoc('settings', 'prefs');
    void store.putBlob('voice', new Blob(['la']), undefined, 'one');
    await store.settled();
    expect(await store.getDoc('settings', 'prefs')).toBeUndefined();
    expect((await store.listBlobs('voice')).map((blob) => blob.id)).toEqual(['one']);
    void store.deleteBlob('one');
    await store.settled();
    expect(await store.listBlobs('voice')).toEqual([]);

    // A change that fails is over too, and is still reported to whoever made it.
    const same = new Store(store.db, { now: () => clock.t, newId: () => 'same' });
    await same.init();
    await same.append('attempt', { n: 2 });
    const failed = same.append('attempt', { n: 3 });
    failed.catch(() => undefined);
    await same.settled();
    await expect(failed).rejects.toThrow();
  });

  it('keeps, lists and deletes docs', async () => {
    await store.putDoc('song', 'b', { title: 'B' });
    await store.putDoc('song', 'a', { title: 'A' });
    await store.putDoc('setting', 'theme', 'dark');
    expect(await store.getDoc('song', 'a')).toEqual({ title: 'A' });
    expect((await store.listDocs<{ title: string }>('song')).map((d) => d.data.title)).toEqual([
      'A',
      'B',
    ]);
    expect(await store.getDoc('setting', 'theme')).toBe('dark');
    await store.deleteDoc('song', 'a');
    expect(await store.getDoc('song', 'a')).toBeUndefined();
    expect((await store.listDocs('song')).length).toBe(1);
    await store.deleteDoc('song', 'never-existed');
  });

  it('keeps recordings', async () => {
    const record = await store.putBlob('voice', new Blob(['abc'], { type: 'audio/webm' }), {
      note: 60,
    });
    const back = await store.getBlob(record.id);
    expect(back!.mime).toBe('audio/webm');
    expect(await back!.blob.text()).toBe('abc');
    expect((await store.listBlobs('voice')).map((b) => b.meta)).toEqual([{ note: 60 }]);
    await store.deleteBlob(record.id);
    expect(await store.getBlob(record.id)).toBeUndefined();
  });

  it('exports, wipes and restores everything', async () => {
    await store.append('attempt', { skill: 'x' });
    await store.putDoc('song', 's1', { title: 'One' });
    await store.putBlob('voice', new Blob(['hello'], { type: 'audio/webm' }));
    const backup = await store.exportBackup({ includeRecordings: true });
    expect(backup.format).toBe('reprise-backup');
    const text = JSON.stringify(backup);
    await store.wipe();
    expect(await store.eventCount()).toBe(0);
    expect(await store.listDocs('song')).toEqual([]);
    const result = await store.importBackup(JSON.parse(text), 'replace');
    expect(result).toMatchObject({ eventsAdded: 1, docsUpdated: 1, blobsAdded: 1 });
    expect((await store.events()).map((e) => e.data)).toEqual([{ skill: 'x' }]);
    expect(await store.getDoc('song', 's1')).toEqual({ title: 'One' });
    const blobs = await store.listBlobs('voice');
    expect(await (await store.getBlob(blobs[0]!.id))!.blob.text()).toBe('hello');
  });

  it('leaves recordings out of a backup unless asked', async () => {
    await store.putBlob('voice', new Blob(['hello']));
    expect((await store.exportBackup()).blobs).toEqual([]);
  });

  it('keeps the openings of records on this device: in no backup, and not touched by one', async () => {
    const opening = await store.putBlob(OPENING, new Blob(['la']), { key: '1A1' });
    await store.putBlob('voice', new Blob(['hello']));
    const backup = await store.exportBackup({ includeRecordings: true });
    expect(backup.blobs.map((b) => b.kind)).toEqual(['voice']);
    expect((await store.allBlobs()).map((b) => b.kind)).toEqual(['voice']);

    // The record is replaced as a whole, but no file could bring the opening back.
    const result = await store.importBackup(JSON.parse(JSON.stringify(backup)), 'replace');
    expect(result.blobsAdded).toBe(1);
    expect((await store.listBlobs(OPENING)).map((b) => b.id)).toEqual([opening.id]);

    // Nobody else ever knew of it, so nobody has to be told that it is gone.
    await store.deleteBlob(opening.id);
    expect(await store.listBlobs(OPENING)).toEqual([]);
    expect(await store.listDocs(GONE_KIND)).toEqual([]);

    await store.putBlob(OPENING, new Blob(['la']));
    await store.wipe();
    expect(await store.listBlobs(OPENING)).toEqual([]);
  });

  it('merges a second device without duplicates, and twice is the same as once', async () => {
    const clockB = { t: 5_000 };
    const other = makeStore('b', clockB);
    await other.init();
    await store.append('attempt', { from: 'a1' }, 1_000);
    await store.append('attempt', { from: 'a2' }, 3_000);
    await other.append('attempt', { from: 'b1' }, 2_000);
    await other.append('attempt', { from: 'b2' }, 4_000);
    const fileB = JSON.parse(JSON.stringify(await other.exportBackup()));

    const first = await store.importBackup(fileB, 'merge');
    expect(first.eventsAdded).toBe(2);
    expect((await store.events()).map((e) => (e.data as { from: string }).from)).toEqual([
      'a1',
      'b1',
      'a2',
      'b2',
    ]);

    const second = await store.importBackup(fileB, 'merge');
    expect(second.eventsAdded).toBe(0);
    expect(second.eventsAlreadyPresent).toBe(2);
    expect(await store.eventCount()).toBe(4);

    // And the other way round, both devices end up with the same log.
    await other.importBackup(JSON.parse(JSON.stringify(await store.exportBackup())), 'merge');
    expect((await other.events()).map((e) => e.id)).toEqual(
      (await store.events()).map((e) => e.id),
    );
  });

  it('keeps the newer copy of a doc when merging, deletions included', async () => {
    const clockB = { t: 0 };
    const other = makeStore('b', clockB);
    await other.init();
    clock.t = 100;
    await store.putDoc('song', 's', { title: 'old title' });
    await store.putDoc('song', 'gone', { title: 'to be deleted' });
    await store.putDoc('song', 'mine', { title: 'local and newer' });
    clockB.t = 200;
    await other.putDoc('song', 's', { title: 'new title' });
    await other.putDoc('song', 'gone', { title: 'x' });
    await other.deleteDoc('song', 'gone');
    clockB.t = 50;
    await other.putDoc('song', 'mine', { title: 'stale copy' });
    const result = await store.importBackup(
      JSON.parse(JSON.stringify(await other.exportBackup())),
      'merge',
    );
    expect(result.docsUpdated).toBe(2);
    expect(result.docsKept).toBe(1);
    expect(await store.getDoc('song', 's')).toEqual({ title: 'new title' });
    expect(await store.getDoc('song', 'gone')).toBeUndefined();
    expect(await store.getDoc('song', 'mine')).toEqual({ title: 'local and newer' });
  });

  it('refuses files that are not backups', async () => {
    await expect(store.importBackup({ hello: 'world' })).rejects.toThrow(BackupError);
    await expect(store.importBackup(null)).rejects.toThrow(BackupError);
    expect(() =>
      validateBackup({ format: 'reprise-backup', version: 99, events: [], docs: [] }),
    ).toThrow(/newer version/);
    expect(() =>
      validateBackup({ format: 'reprise-backup', version: 1, events: [{ id: 1 }], docs: [] }),
    ).toThrow(/damaged/);
    expect(() => validateBackup({ format: 'reprise-backup', version: 1, events: [] })).toThrow(
      /incomplete/,
    );
    // A failed import changes nothing.
    await store.append('attempt', {});
    await expect(
      store.importBackup(
        { format: 'reprise-backup', version: 1, events: [{}], docs: [] },
        'replace',
      ),
    ).rejects.toThrow();
    expect(await store.eventCount()).toBe(1);
  });
});
