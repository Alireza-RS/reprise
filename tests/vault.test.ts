import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { RepriseDb } from '../src/store/db';
import { BACKUP_VERSION, GONE_KIND, Store, type BackupFile } from '../src/store/store';
import {
  HISTORY_DAYS,
  HISTORY_DIR,
  MemoryFolder,
  NOTE_FILE,
  NOTE_TEXT,
  RECORD_FILE,
  RECORDINGS_DIR,
  SET_ASIDE_DIR,
  VAULT_NOTE_FILE,
  Vault,
  VaultNewerError,
  dayStamp,
  folderFromHandle,
  listedRecordings,
  peekRecord,
  recordingFileName,
  type DirectoryHandleLike,
  type FileHandleLike,
} from '../src/store/vault';
import { OLD_NOTE } from './helpers/oldnote';

let counter = 0;

/** A fresh installation: its own empty browser storage and its own device id. */
async function install(name: string, clock: { t: number }): Promise<Store> {
  const db = new RepriseDb(`${name}-${++counter}`, { indexedDB: new IDBFactory(), IDBKeyRange });
  const store = new Store(db, { now: () => clock.t, newId: () => `${name}-${++counter}` });
  await store.init();
  return store;
}

/** A moment on a day of December 2026, in the machine's own time zone (days past 31 run into January). */
const at = (day: number, hour = 10, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();

async function recordIn(folder: MemoryFolder, path = RECORD_FILE): Promise<BackupFile> {
  return JSON.parse((await folder.readText(path))!) as BackupFile;
}

const ids = (file: BackupFile) => file.events.map((e) => e.id).sort();

describe('the record kept in a folder', () => {
  const clock = { t: 0 };
  let store: Store;
  let folder: MemoryFolder;
  let vault: Vault;

  beforeEach(async () => {
    clock.t = at(19);
    store = await install('a', clock);
    folder = new MemoryFolder('Reprise');
    vault = new Vault(store, folder, { now: () => clock.t });
  });

  it('writes the whole record on the first save, with a note that says what the files are', async () => {
    await store.append('attempt', { skill: 'reading.c4', correct: true });
    await store.putDoc('song', 's1', { title: 'One' });
    const result = await vault.sync();
    expect(result).toMatchObject({ wrote: true, events: 1, eventsBroughtIn: 0, setAside: null });
    const file = await recordIn(folder);
    expect(file.format).toBe('reprise-backup');
    expect(file.events.map((e) => e.data)).toEqual([{ skill: 'reading.c4', correct: true }]);
    expect(file.docs.map((d) => d.key)).toEqual(['song:s1']);
    expect(await folder.readText(NOTE_FILE)).toContain('Reprise keeps your practice record');
    // Nothing to copy on the very first save: there was no earlier record.
    expect(await folder.list(HISTORY_DIR)).toEqual([]);
  });

  it('does not touch the folder when nothing has changed', async () => {
    await store.append('attempt', { n: 1 });
    await vault.sync();
    const again = await vault.sync();
    expect(again.wrote).toBe(false);
    expect(folder.writes.get(RECORD_FILE)).toBe(1);
    // A second vault on the same folder (the app opened again) finds it up to date as well.
    const reopened = await new Vault(store, folder, { now: () => clock.t }).sync();
    expect(reopened.wrote).toBe(false);
    expect(folder.writes.get(RECORD_FILE)).toBe(1);
  });

  it('saves new practice, and keeps one copy a day of the record as it stood before', async () => {
    await store.append('attempt', { n: 1 });
    await vault.sync();

    clock.t = at(19, 11);
    await store.append('attempt', { n: 2 });
    expect((await vault.sync()).wrote).toBe(true);
    expect((await recordIn(folder)).events).toHaveLength(2);
    const today = `reprise-record-${dayStamp(at(19))}.json`;
    expect(await folder.list(HISTORY_DIR)).toEqual([today]);
    // The copy holds the record from before today's later saves: one attempt.
    expect((await recordIn(folder, `${HISTORY_DIR}/${today}`)).events).toHaveLength(1);

    clock.t = at(19, 12);
    await store.append('attempt', { n: 3 });
    await vault.sync();
    expect(await folder.list(HISTORY_DIR)).toEqual([today]);
    expect((await recordIn(folder, `${HISTORY_DIR}/${today}`)).events).toHaveLength(1);

    clock.t = at(20, 9);
    await store.append('attempt', { n: 4 });
    await vault.sync();
    const tomorrow = `reprise-record-${dayStamp(at(20))}.json`;
    expect(await folder.list(HISTORY_DIR)).toEqual([today, tomorrow]);
    expect((await recordIn(folder, `${HISTORY_DIR}/${tomorrow}`)).events).toHaveLength(3);
  });

  it(`keeps ${HISTORY_DAYS} daily copies and drops the oldest`, async () => {
    for (let day = 1; day <= 20; day++) {
      clock.t = at(day);
      await store.append('attempt', { day });
      await vault.sync();
    }
    const kept = await folder.list(HISTORY_DIR);
    expect(kept).toHaveLength(HISTORY_DAYS);
    // Day 1 had no earlier record to copy, so copies exist for days 2 to 20: the newest fourteen are 7 to 20.
    expect(kept[0]).toBe(`reprise-record-${dayStamp(at(7))}.json`);
    expect(kept.at(-1)).toBe(`reprise-record-${dayStamp(at(20))}.json`);
    // A learner who wants more or fewer of them gets that from the next copy on.
    let wanted = 16;
    const more = new Vault(store, folder, { now: () => clock.t, historyDays: () => wanted });
    for (let day = 21; day <= 23; day++) {
      clock.t = at(day);
      await store.append('attempt', { day });
      await more.sync();
    }
    expect(await folder.list(HISTORY_DIR)).toHaveLength(16);
    wanted = 5;
    clock.t = at(24);
    await store.append('attempt', { day: 24 });
    await more.sync();
    expect(await folder.list(HISTORY_DIR)).toEqual(
      [20, 21, 22, 23, 24].map((day) => `reprise-record-${dayStamp(at(day))}.json`),
    );
    // A file of the learner's own in that folder is left alone.
    folder.files.set(`${HISTORY_DIR}/my notes.txt`, 'mine');
    clock.t = at(21);
    await store.append('attempt', { day: 21 });
    await vault.sync();
    expect(await folder.readText(`${HISTORY_DIR}/my notes.txt`)).toBe('mine');
  });

  it('brings everything back into an app whose storage was emptied, and never writes the empty record over the full one', async () => {
    for (let n = 1; n <= 30; n++) await store.append('attempt', { n }, at(19, 10, n));
    await store.putDoc('song', 'mine', { title: 'My song', abc: 'X:1' });
    await store.putDoc('settings', 'prefs', { minutes: 7 });
    const take = await store.putBlob('voice', new Blob(['la la la'], { type: 'audio/webm' }), {
      song: 'mine',
    });
    await vault.sync();
    const before = await folder.readText(RECORD_FILE);

    // The browser clears the site's storage: a new, empty installation with a new id.
    clock.t = at(22);
    const emptied = await install('emptied', clock);
    expect(await emptied.eventCount()).toBe(0);
    const result = await new Vault(emptied, folder, { now: () => clock.t }).sync();

    expect(result).toMatchObject({
      eventsBroughtIn: 30,
      docsBroughtIn: 2,
      recordingsBroughtIn: 1,
      wrote: false,
    });
    expect(await emptied.eventCount()).toBe(30);
    expect(await emptied.getDoc('song', 'mine')).toEqual({ title: 'My song', abc: 'X:1' });
    expect(await emptied.getDoc('settings', 'prefs')).toEqual({ minutes: 7 });
    const back = await emptied.getBlob(take.id);
    expect(back).toMatchObject({ kind: 'voice', mime: 'audio/webm', meta: { song: 'mine' } });
    expect(back!.createdAt).toBe(take.createdAt);
    expect(await back!.blob.text()).toBe('la la la');
    // The file in the folder is byte for byte what it was.
    expect(await folder.readText(RECORD_FILE)).toBe(before);
    expect(folder.writes.get(RECORD_FILE)).toBe(1);
  });

  it('joins what was practised after the storage was emptied with what the folder held', async () => {
    await store.append('attempt', { n: 'old-1' }, at(19, 10));
    await store.append('attempt', { n: 'old-2' }, at(19, 11));
    await vault.sync();

    clock.t = at(22);
    const emptied = await install('emptied', clock);
    await emptied.append('attempt', { n: 'new-1' }, at(22, 9));
    const result = await new Vault(emptied, folder, { now: () => clock.t }).sync();
    expect(result).toMatchObject({ eventsBroughtIn: 2, events: 3, wrote: true });
    expect((await recordIn(folder)).events.map((e) => (e.data as { n: string }).n)).toEqual([
      'old-1',
      'old-2',
      'new-1',
    ]);
    // And the record from before this save is in today's daily copy.
    const copy = await recordIn(folder, `${HISTORY_DIR}/reprise-record-${dayStamp(at(22))}.json`);
    expect(copy.events).toHaveLength(2);
  });

  it('lets two devices share one folder: each ends up with everything the other did', async () => {
    const clockB = { t: at(19) };
    const other = await install('b', clockB);
    const vaultB = new Vault(other, folder, { now: () => clockB.t });

    await store.append('attempt', { from: 'a1' }, at(19, 10));
    await store.putDoc('song', 's', { title: 'From A' }, at(19, 10));
    await vault.sync();
    await other.append('attempt', { from: 'b1' }, at(19, 11));
    await other.putDoc('song', 's', { title: 'From B, later' }, at(19, 12));
    await vaultB.sync();
    await store.append('attempt', { from: 'a2' }, at(19, 13));
    await vault.sync();
    await vaultB.sync();

    const a = await store.exportBackup();
    const b = await other.exportBackup();
    expect(ids(a)).toEqual(ids(b));
    expect(ids(a)).toHaveLength(3);
    expect(await store.getDoc('song', 's')).toEqual({ title: 'From B, later' });
    expect(await other.getDoc('song', 's')).toEqual({ title: 'From B, later' });
    expect(ids(await recordIn(folder))).toEqual(ids(a));
    // Settled: neither device has anything left to write.
    expect((await vault.sync()).wrote).toBe(false);
    expect((await vaultB.sync()).wrote).toBe(false);
  });

  it('always ends with every entry everywhere, whatever the order of practice and saves', async () => {
    // A small repeatable random number maker, so a failure can be replayed.
    let seed = 20261219;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
    for (let round = 0; round < 12; round++) {
      const shared = new MemoryFolder();
      const clocks = [{ t: at(1) }, { t: at(1) }, { t: at(1) }];
      const stores = await Promise.all(clocks.map((c, i) => install(`r${round}d${i}`, c)));
      const vaults = stores.map((s, i) => new Vault(s, shared, { now: () => clocks[i]!.t }));
      const made: string[] = [];
      for (let step = 0; step < 40; step++) {
        const i = Math.floor(random() * 3);
        clocks[i]!.t += Math.floor(random() * 86_400_000);
        const roll = random();
        if (roll < 0.55) {
          made.push((await stores[i]!.append('attempt', { step }, clocks[i]!.t)).id);
        } else if (roll < 0.7) {
          await stores[i]!.putDoc('song', `s${Math.floor(random() * 3)}`, { step }, clocks[i]!.t);
        } else {
          await vaults[i]!.sync();
        }
      }
      // Everyone saves, then everyone saves once more to pick up what the others wrote.
      for (const v of vaults) await v.sync();
      for (const v of vaults) await v.sync();
      const want = [...made].sort();
      for (const s of stores) expect(ids(await s.exportBackup())).toEqual(want);
      expect(ids(await recordIn(shared))).toEqual(want);
      const docs = await Promise.all(stores.map(async (s) => (await s.exportBackup()).docs));
      expect(docs[1]).toEqual(docs[0]);
      expect(docs[2]).toEqual(docs[0]);
      for (const v of vaults) expect((await v.sync()).wrote).toBe(false);
    }
  });

  it('sets a record file it cannot read aside, untouched, and falls back on the newest daily copy', async () => {
    await store.append('attempt', { n: 1 }, at(19, 10));
    await vault.sync();
    clock.t = at(20);
    await store.append('attempt', { n: 2 }, at(20, 10));
    await vault.sync(); // history now holds the record of the 19th
    const damaged = (await folder.readText(RECORD_FILE))!.slice(0, 40); // cut short, as by a failed copy
    folder.files.set(RECORD_FILE, damaged);

    clock.t = at(21, 8, 30);
    const emptied = await install('emptied', clock);
    const result = await new Vault(emptied, folder, { now: () => clock.t }).sync();

    expect(result.setAside).toMatch(/^reprise-record-\d{4}-\d\d-\d\d-\d{6}\.json$/);
    expect(await folder.readText(`${SET_ASIDE_DIR}/${result.setAside}`)).toBe(damaged);
    expect(result.fromHistory).toBe(`reprise-record-${dayStamp(at(20))}.json`);
    // The daily copy held the record up to the 19th: that much is back, and is written out as the new record.
    expect(result).toMatchObject({ eventsBroughtIn: 1, wrote: true });
    expect((await recordIn(folder)).events.map((e) => e.data)).toEqual([{ n: 1 }]);
  });

  it('uses the newest daily copy that can be read when the record file has gone missing', async () => {
    for (let day = 10; day <= 13; day++) {
      clock.t = at(day);
      await store.append('attempt', { day }, clock.t);
      await vault.sync();
    }
    folder.files.delete(RECORD_FILE);
    // The newest copy is damaged too; the one before it is whole.
    const copies = await folder.list(HISTORY_DIR);
    folder.files.set(`${HISTORY_DIR}/${copies.at(-1)}`, '{"format":"reprise-backup","vers');

    clock.t = at(14);
    const emptied = await install('emptied', clock);
    const result = await new Vault(emptied, folder, { now: () => clock.t }).sync();
    expect(result.fromHistory).toBe(copies.at(-2));
    expect(result.setAside).toBeNull();
    expect((await emptied.events()).map((e) => (e.data as { day: number }).day)).toEqual([10, 11]);
    expect(result.wrote).toBe(true);
  });

  it('writes a fresh record when the file is empty and there is nothing to fall back on', async () => {
    folder.files.set(RECORD_FILE, '   \n');
    await store.append('attempt', { n: 1 });
    const result = await vault.sync();
    expect(result).toMatchObject({ wrote: true, setAside: null, fromHistory: null, events: 1 });
    expect((await recordIn(folder)).events).toHaveLength(1);
  });

  it('changes nothing when the folder holds a record from a newer version of the app', async () => {
    const newer = JSON.stringify({
      format: 'reprise-backup',
      version: BACKUP_VERSION + 1,
      events: [{ id: 'x', deviceId: 'd', t: 1, type: 'attempt', data: {}, extra: 'new field' }],
      docs: [],
      somethingNew: true,
    });
    folder.files.set(RECORD_FILE, newer);
    await store.append('attempt', { n: 1 });
    await expect(vault.sync()).rejects.toBeInstanceOf(VaultNewerError);
    expect(await folder.readText(RECORD_FILE)).toBe(newer);
    expect([...folder.writes.keys()]).toEqual([]);
    expect(await store.eventCount()).toBe(1);
  });

  it('carries on after a save that failed half way', async () => {
    await store.append('attempt', { n: 1 });
    await vault.sync();
    await store.append('attempt', { n: 2 });
    const real = folder.write.bind(folder);
    let fail = true;
    folder.write = async (path, data) => {
      if (fail && path === RECORD_FILE) throw new Error('The disk is full');
      return real(path, data);
    };
    await expect(vault.sync()).rejects.toThrow('The disk is full');
    // The old record is still whole, and nothing was lost on the device.
    expect((await recordIn(folder)).events).toHaveLength(1);
    expect(await store.eventCount()).toBe(2);
    fail = false;
    expect((await vault.sync()).wrote).toBe(true);
    expect((await recordIn(folder)).events).toHaveLength(2);
  });

  describe('recordings', () => {
    it('are written as files of their own with a list, once', async () => {
      const first = await store.putBlob('voice', new Blob(['one'], { type: 'audio/webm' }), {
        chunk: '1-4',
      });
      clock.t += 1000;
      const second = await store.putBlob('voice', new Blob(['two'], { type: 'audio/ogg' }));
      const result = await vault.sync();
      expect(result.recordingsWritten).toBe(2);
      const index = JSON.parse((await folder.readText(`${RECORDINGS_DIR}/index.json`))!) as {
        id: string;
        file: string;
        mime: string;
        meta?: unknown;
      }[];
      expect(index.map((e) => e.id)).toEqual([first.id, second.id]);
      expect(index[0]).toMatchObject({ mime: 'audio/webm', meta: { chunk: '1-4' } });
      expect(index[0]!.file).toMatch(/\.webm$/);
      expect(index[1]!.file).toMatch(/\.ogg$/);
      expect(await (await folder.readBlob(`${RECORDINGS_DIR}/${index[0]!.file}`))!.text()).toBe(
        'one',
      );
      // The record file itself stays small: the sound is not inside it.
      expect((await recordIn(folder)).blobs).toEqual([]);
      const again = await vault.sync();
      expect(again.recordingsWritten).toBe(0);
      expect(folder.writes.get(`${RECORDINGS_DIR}/index.json`)).toBe(1);
    });

    it('stay deleted: the file leaves the folder and a second device drops its copy', async () => {
      const clockB = { t: at(19) };
      const other = await install('b', clockB);
      const vaultB = new Vault(other, folder, { now: () => clockB.t });
      const keep = await store.putBlob('voice', new Blob(['keep'], { type: 'audio/webm' }));
      const drop = await store.putBlob('voice', new Blob(['drop'], { type: 'audio/webm' }));
      await vault.sync();
      expect((await vaultB.sync()).recordingsBroughtIn).toBe(2);
      expect(await other.getBlob(drop.id)).toBeDefined();

      clock.t = at(19, 12);
      await store.deleteBlob(drop.id);
      await vault.sync();
      expect(await folder.list(RECORDINGS_DIR)).toEqual(
        ['index.json', recordingFileName(keep.id, 'audio/webm')].sort(),
      );
      expect((await store.listDocs(GONE_KIND)).map((d) => d.id)).toEqual([drop.id]);

      await vaultB.sync();
      expect(await other.getBlob(drop.id)).toBeUndefined();
      expect(await other.getBlob(keep.id)).toBeDefined();
      // It does not creep back in from either side.
      await vault.sync();
      await vaultB.sync();
      expect(await store.getBlob(drop.id)).toBeUndefined();
      expect(await folder.list(RECORDINGS_DIR)).toHaveLength(2);
      expect((await vault.sync()).wrote).toBe(false);
      expect((await vaultB.sync()).wrote).toBe(false);
    });

    it('are brought in a few at a time while somebody waits, and the list keeps the others', async () => {
      for (let i = 0; i < 7; i += 1)
        await store.putBlob('voice', new Blob([`take ${i}`], { type: 'audio/webm' }));
      await vault.sync();
      const list = await folder.readText(`${RECORDINGS_DIR}/index.json`);

      const fresh = await install('b', { t: at(19) });
      const vaultB = new Vault(fresh, folder, { now: () => at(19) });
      const own = await fresh.putBlob('voice', new Blob(['mine'], { type: 'audio/webm' }));
      expect(await vaultB.sync({ mostRecordings: 3 })).toMatchObject({
        ...{ recordingsBroughtIn: 3, recordingsLeft: 4, recordingsWritten: 1 },
      });
      expect(await fresh.allBlobs()).toHaveLength(4);
      // What is still to come stays on the list, and its files stay where they are.
      const ids = (text: string | null) => listedRecordings(text)!.map(({ id }) => id);
      const now = ids(await folder.readText(`${RECORDINGS_DIR}/index.json`));
      expect(now.sort()).toEqual([...ids(list), own.id].sort());
      expect(await folder.list(RECORDINGS_DIR)).toHaveLength(9);

      expect(await vaultB.sync({ mostRecordings: 4 })).toMatchObject({
        ...{ recordingsBroughtIn: 4, recordingsLeft: 0, recordingsWritten: 0 },
      });
      expect(await fresh.allBlobs()).toHaveLength(8);
      expect(await vaultB.sync()).toMatchObject({ recordingsBroughtIn: 0, recordingsLeft: 0 });
      expect((await vault.sync()).recordingsBroughtIn).toBe(1);
    });

    it('forgets a listed recording whose file has gone, without stopping the save', async () => {
      const take = await store.putBlob('voice', new Blob(['one'], { type: 'audio/webm' }));
      await vault.sync();
      folder.files.delete(`${RECORDINGS_DIR}/${recordingFileName(take.id, 'audio/webm')}`);
      const emptied = await install('emptied', clock);
      const result = await new Vault(emptied, folder, { now: () => clock.t }).sync();
      expect(result.recordingsBroughtIn).toBe(0);
      expect(JSON.parse((await folder.readText(`${RECORDINGS_DIR}/index.json`))!)).toEqual([]);
    });

    it('survives a list that cannot be read', async () => {
      const take = await store.putBlob('voice', new Blob(['one'], { type: 'audio/webm' }));
      folder.files.set(`${RECORDINGS_DIR}/index.json`, 'not a list');
      const result = await vault.sync();
      expect(result.recordingsWritten).toBe(1);
      const index = JSON.parse((await folder.readText(`${RECORDINGS_DIR}/index.json`))!) as {
        id: string;
      }[];
      expect(index.map((e) => e.id)).toEqual([take.id]);
    });
  });

  it('puts the whole record aside when asked, deletes nothing, and starts the folder afresh', async () => {
    await store.append('attempt', { n: 1 });
    await store.putBlob('voice', new Blob(['la la'], { type: 'audio/webm' }));
    await vault.sync();
    clock.t = at(20);
    await store.append('attempt', { n: 2 });
    await vault.sync();
    // Not the app's: a sound of the learner's own in the same folder, and a backup.
    folder.files.set(`${RECORDINGS_DIR}/concert.mp3`, new Blob(['bravo']));
    folder.files.set('backups/mine.json', 'a backup');
    const before = new Map(folder.files);
    expect(before.size).toBe(7);

    clock.t = at(20, 15, 30);
    const dir = (await vault.putAside())!;
    expect(dir.startsWith(`${SET_ASIDE_DIR}/`)).toBe(true);
    for (const [path, content] of before) {
      const moved =
        path === RECORD_FILE || (/^(history|recordings)\//.test(path) && !path.endsWith('.mp3'));
      const now = folder.files.get(moved ? `${dir}/${path}` : path);
      const text = async (value: unknown) => (value instanceof Blob ? value.text() : value);
      expect([path, await text(now)]).toEqual([path, await text(content)]);
      if (moved) expect(folder.files.has(path)).toBe(false);
    }

    // An emptied app then finds nothing to bring back, and its next save is a record of its own.
    const fresh = await install('fresh', clock);
    const next = new Vault(fresh, folder, { now: () => clock.t });
    expect((await next.sync()).eventsBroughtIn).toBe(0);
    await fresh.append('attempt', { n: 3 });
    await next.sync();
    expect((await recordIn(folder)).events.map((e) => e.data)).toEqual([{ n: 3 }]);
    expect(folder.files.has(`${dir}/${RECORD_FILE}`)).toBe(true);
  });

  it('puts nothing aside when the folder holds no record', async () => {
    expect(await vault.putAside()).toBeNull();
    expect(folder.files.size).toBe(0);
  });

  it('loses nothing when putting aside stops half way', async () => {
    await store.append('attempt', { n: 1 });
    await vault.sync();
    clock.t = at(20);
    await store.append('attempt', { n: 2 });
    await vault.sync();
    const originals = [...folder.files.keys()];
    let writes = 0;
    const write = folder.write.bind(folder);
    folder.write = async (path, data) => {
      writes += 1;
      if (writes === 2) throw new Error('The disk is full');
      await write(path, data);
    };
    await expect(vault.putAside()).rejects.toThrow('The disk is full');
    for (const path of originals) expect(folder.files.has(path)).toBe(true);
  });

  describe('the note beside the record in an Obsidian vault', () => {
    const NOTE =
      'The Reprise plugin for Obsidian keeps your practice record in this folder.\n\n## …';
    const open = () => new Vault(store, folder, { now: () => clock.t }).sync();
    beforeEach(async () => {
      Object.assign(folder, { note: NOTE });
      await store.append('attempt', { n: 1 });
    });
    const notes = async () =>
      Object.fromEntries(
        await Promise.all(
          (await folder.list(''))
            .filter((name) => name !== RECORD_FILE)
            .map(async (name) => [name, await folder.readText(name)] as const),
        ),
      );

    it('is a Markdown file, and what is written into it stays', async () => {
      await open();
      expect(await notes()).toEqual({ [VAULT_NOTE_FILE]: NOTE });
      await folder.write(VAULT_NOTE_FILE, `${NOTE}\nMy own line.`);
      await store.append('attempt', { n: 2 });
      await open();
      expect(await notes()).toEqual({ [VAULT_NOTE_FILE]: `${NOTE}\nMy own line.` });
    });

    it.each([
      ['the plugin', OLD_NOTE],
      ['the web app', NOTE_TEXT],
      [
        'the plugin, copied by a program that writes line ends anew',
        OLD_NOTE.replaceAll('\n', '\r\n'),
      ],
    ])(
      'takes the place of the text file left by %s, without waiting for practice',
      async (_, text) => {
        await vault.sync();
        await folder.remove(VAULT_NOTE_FILE);
        await folder.write(NOTE_FILE, text);
        expect((await open()).wrote).toBe(false);
        expect(await notes()).toEqual({ [VAULT_NOTE_FILE]: NOTE });
      },
    );

    it('leaves a text file in which one letter is another', async () => {
      const mine = OLD_NOTE.replace('Removing', 'removing');
      await folder.write(NOTE_FILE, mine);
      await open();
      expect(await notes()).toEqual({ [NOTE_FILE]: mine, [VAULT_NOTE_FILE]: NOTE });
    });

    it('leaves the text file as well where the other name is taken by a note of one’s own', async () => {
      await folder.write(NOTE_FILE, OLD_NOTE);
      await folder.write(VAULT_NOTE_FILE, 'My songs');
      await open();
      expect(await notes()).toEqual({ [NOTE_FILE]: OLD_NOTE, [VAULT_NOTE_FILE]: 'My songs' });
    });

    it('is enough for the web app, when that keeps its record in the same folder', async () => {
      await open();
      Object.assign(folder, { note: undefined });
      await store.append('attempt', { n: 2 });
      await open();
      expect(await notes()).toEqual({ [VAULT_NOTE_FILE]: NOTE });
    });

    it('does not hold up the record when the text file cannot be removed', async () => {
      await folder.write(NOTE_FILE, OLD_NOTE);
      folder.remove = async () => {
        throw new Error('Another program is using this file');
      };
      expect((await open()).wrote).toBe(true);
    });
  });

  it('can say what a folder holds without changing it', async () => {
    expect(await peekRecord(folder)).toBeNull();
    await store.append('attempt', { n: 1 }, at(19, 10));
    await store.append('attempt', { n: 2 }, at(19, 11));
    await vault.sync();
    const writes = folder.writes.get(RECORD_FILE);
    expect(await peekRecord(folder)).toEqual({ events: 2, lastAt: at(19, 11) });
    expect(folder.writes.get(RECORD_FILE)).toBe(writes);
    folder.files.set(RECORD_FILE, 'scribble');
    expect(await peekRecord(folder)).toBe('unreadable');
    folder.files.set(
      RECORD_FILE,
      JSON.stringify({ format: 'reprise-backup', version: BACKUP_VERSION + 3, events: [] }),
    );
    expect(await peekRecord(folder)).toBe('newer');
  });

  it('names recording files so that every system accepts them', () => {
    expect(recordingFileName('abc-123', 'audio/webm;codecs=opus')).toBe('abc-123.webm');
    expect(recordingFileName('a/b\\c:d*e?"<>|', 'audio/mp4')).toBe('a_b_c_d_e_.m4a');
    expect(recordingFileName('', 'application/x-unknown')).toBe('recording.bin');
    expect(recordingFileName('x'.repeat(300), 'audio/wav')).toHaveLength(124);
  });
});

// ---- the adapter for a folder handed over by the browser --------------------

class NotFound extends Error {
  override name = 'NotFoundError';
}

class FakeFile implements FileHandleLike {
  content: string | Blob = '';
  async getFile(): Promise<Blob> {
    return typeof this.content === 'string' ? new Blob([this.content]) : this.content;
  }
  async createWritable() {
    // As in the browser: the new content replaces the old only when the stream is closed.
    let pending: string | Blob = '';
    return {
      write: async (data: string | Blob) => {
        pending = data;
      },
      close: async () => {
        this.content = pending;
      },
    };
  }
}

class FakeDir implements DirectoryHandleLike {
  readonly dirs = new Map<string, FakeDir>();
  readonly fileMap = new Map<string, FakeFile>();
  constructor(readonly name: string) {}
  async getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<FakeDir> {
    let found = this.dirs.get(name);
    if (!found) {
      if (!options?.create) throw new NotFound(name);
      found = new FakeDir(name);
      this.dirs.set(name, found);
    }
    return found;
  }
  async getFileHandle(name: string, options?: { create?: boolean }): Promise<FakeFile> {
    let found = this.fileMap.get(name);
    if (!found) {
      if (!options?.create) throw new NotFound(name);
      found = new FakeFile();
      this.fileMap.set(name, found);
    }
    return found;
  }
  async removeEntry(name: string): Promise<void> {
    if (!this.fileMap.delete(name) && !this.dirs.delete(name)) throw new NotFound(name);
  }
  async *keys(): AsyncGenerator<string> {
    yield* this.dirs.keys();
    yield* this.fileMap.keys();
  }
}

describe('a folder handed over by the browser', () => {
  it('reads, writes, lists and removes through the handle, making sub-folders as needed', async () => {
    const root = new FakeDir('Picked');
    const folder = folderFromHandle(root);
    expect(folder.name).toBe('Picked');
    expect(await folder.readText('a.txt')).toBeNull();
    expect(await folder.readText('deep/er/a.txt')).toBeNull();
    expect(await folder.list('deep')).toEqual([]);

    await folder.write('a.txt', 'hello');
    await folder.write('deep/er/b.bin', new Blob(['bytes']));
    expect(await folder.readText('a.txt')).toBe('hello');
    expect(await (await folder.readBlob('deep/er/b.bin'))!.text()).toBe('bytes');
    expect(await folder.list('')).toEqual(['a.txt', 'deep']);
    expect(await folder.list('deep/er')).toEqual(['b.bin']);

    await folder.remove('deep/er/b.bin');
    await folder.remove('deep/er/b.bin'); // gone already: not an error
    await folder.remove('nowhere/at/all.txt');
    expect(await folder.list('deep/er')).toEqual([]);
  });

  it('carries a whole save and a whole restore', async () => {
    const clock = { t: at(19) };
    const store = await install('h', clock);
    const root = new FakeDir('Picked');
    await store.append('attempt', { n: 1 });
    await store.putBlob('voice', new Blob(['sound'], { type: 'audio/webm' }));
    await new Vault(store, folderFromHandle(root), { now: () => clock.t }).sync();
    expect([...root.fileMap.keys()].sort()).toEqual([NOTE_FILE, RECORD_FILE].sort());
    expect([...root.dirs.keys()]).toEqual([RECORDINGS_DIR]);

    const emptied = await install('h2', clock);
    const result = await new Vault(emptied, folderFromHandle(root), { now: () => clock.t }).sync();
    expect(result).toMatchObject({ eventsBroughtIn: 1, recordingsBroughtIn: 1, wrote: false });
  });

  it('passes on a failure that is not "not there"', async () => {
    const root = new FakeDir('Picked');
    root.getFileHandle = async () => {
      const error = new Error('The browser took the permission back');
      error.name = 'NotAllowedError';
      throw error;
    };
    await expect(folderFromHandle(root).readText('a.txt')).rejects.toThrow('permission');
  });
});
