import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { RepriseDb } from '../src/store/db';
import { moveRecord, otherThings } from '../src/store/move';
import { Store, type BackupFile } from '../src/store/store';
import {
  dayStamp,
  HISTORY_DIR,
  MemoryFolder,
  NOTE_FILE,
  NOTE_TEXT,
  RECORD_FILE,
  RECORDINGS_DIR,
  SET_ASIDE_DIR,
  VAULT_NOTE_FILE,
  Vault,
} from '../src/store/vault';

let counter = 0;
const clock = { t: 0 };
const at = (day: number, hour = 10) => new Date(2026, 11, day, hour).getTime();
const options = { now: () => clock.t };

async function install(name: string): Promise<Store> {
  const db = new RepriseDb(`${name}-${++counter}`, { indexedDB: new IDBFactory(), IDBKeyRange });
  const store = new Store(db, { now: () => clock.t, newId: () => `${name}-${++counter}` });
  await store.init();
  return store;
}

const eventsIn = async (folder: MemoryFolder): Promise<number[]> =>
  (JSON.parse((await folder.readText(RECORD_FILE))!) as BackupFile).events
    .map((e) => (e.data as { n: number }).n)
    .sort((a, b) => a - b);

const sound = (text: string) => new Blob([text], { type: 'audio/webm' });

/** Everything a folder holds, as text, so that before and after can be compared. */
async function contents(folder: MemoryFolder): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const path of [...folder.files.keys()].sort()) out[path] = (await folder.readText(path))!;
  return out;
}

describe('moving the record to another folder', () => {
  let store: Store;
  let from: MemoryFolder;
  let to: MemoryFolder;
  /** The name the sound was saved under. */
  let take: string;
  /** Names the folder in use, as the app would know it. */
  let used: string;
  const settle = async () => void (used = to.name);

  beforeEach(async () => {
    clock.t = at(18);
    store = await install('a');
    from = new MemoryFolder('Reprise');
    to = new MemoryFolder('Music/Practice');
    used = from.name;
    // Two days of practice with a recording: a record, a daily copy, a list and a sound.
    await store.append('attempt', { n: 1 });
    take = (await store.putBlob('voice', sound('la la'), { note: 'first' })).id;
    await new Vault(store, from, options).sync();
    clock.t = at(19);
    await store.append('attempt', { n: 2 });
    await new Vault(store, from, options).sync();
    await from.write('backups/reprise-backup-2026-12-19.json', '{"kept":"by hand"}');
    await from.write(`${SET_ASIDE_DIR}/2026-12-17-101500/${RECORD_FILE}`, '{"an":"erased one"}');
  });

  it('takes everything along and leaves nothing behind', async () => {
    const before = await contents(from);
    const report = await moveRecord(store, from, to, settle, options);
    expect(used).toBe('Music/Practice');
    expect(report).toMatchObject({ kept: [], others: [], gone: true });
    expect([...from.files.keys()]).toEqual([]);
    expect(await eventsIn(to)).toEqual([1, 2]);
    // Every file is there under the same name. All but the record and the list are the same to the letter.
    const after = await contents(to);
    expect(Object.keys(after)).toEqual(Object.keys(before));
    expect(report.moved).toBe(Object.keys(before).length);
    for (const path of Object.keys(before))
      if (path !== RECORD_FILE && !path.endsWith('index.json'))
        expect([path, after[path]]).toEqual([path, before[path]]);
    // The new place works by itself: an emptied app gets everything back from it.
    const emptied = await install('emptied');
    const back = await new Vault(emptied, to, options).sync();
    expect(back).toMatchObject({ eventsBroughtIn: 2, recordingsBroughtIn: 1, wrote: false });
    expect(await (await emptied.getBlob(take))!.blob.text()).toBe('la la');
  });

  it('joins the record that the new folder holds already, and loses nothing of either', async () => {
    const other = await install('b');
    clock.t = at(18, 12);
    await other.append('attempt', { n: 7 });
    await other.putBlob('hum', sound('mm'), {});
    await new Vault(other, to, options).sync();
    clock.t = at(19, 9);
    await other.append('attempt', { n: 8 });
    await new Vault(other, to, options).sync();
    // A backup of the same name and the same length, and still not the same.
    await to.write('backups/reprise-backup-2026-12-19.json', '{"kept":"by foot"}');
    clock.t = at(20);

    const report = await moveRecord(store, from, to, settle, options);
    expect(report.sync).toMatchObject({ eventsBroughtIn: 2, recordingsBroughtIn: 1 });
    expect(await eventsIn(to)).toEqual([1, 2, 7, 8]);
    expect((await store.events()).length).toBe(4);
    expect([...from.files.keys()]).toEqual([]);
    // Both had a copy for the 19th, and they differ: both are kept, the second under a number.
    const day = `reprise-record-${dayStamp(at(19))}`;
    const copies = await to.list(HISTORY_DIR);
    expect(copies).toContain(`${day}.json`);
    expect(copies).toContain(`${day} (2).json`);
    expect(await to.readText('backups/reprise-backup-2026-12-19.json')).toBe('{"kept":"by foot"}');
    expect(await to.readText('backups/reprise-backup-2026-12-19 (2).json')).toBe(
      '{"kept":"by hand"}',
    );
    const recordings = await to.list(RECORDINGS_DIR);
    expect(recordings).toHaveLength(3);
  });

  it('leaves the learner’s own files alone, in both folders', async () => {
    await from.write('My plan.md', 'practise more');
    await from.write(`${HISTORY_DIR}/thoughts.txt`, 'mine');
    await from.write(`${RECORDINGS_DIR}/holiday.mp3`, 'mine too');
    await from.write(`${SET_ASIDE_DIR}/old sheets/waltz.pdf`, 'scan');
    await from.write('backups/reprise-backup.txt', 'where I put the other ones');
    await to.write('Scales.md', 'C D E');
    await to.write(NOTE_FILE, 'a note of my own that happens to have this name');
    const report = await moveRecord(store, from, to, settle, options);
    expect(await contents(from)).toEqual({
      'My plan.md': 'practise more',
      [`${HISTORY_DIR}/thoughts.txt`]: 'mine',
      [`${RECORDINGS_DIR}/holiday.mp3`]: 'mine too',
      [`${SET_ASIDE_DIR}/old sheets/waltz.pdf`]: 'scan',
      'backups/reprise-backup.txt': 'where I put the other ones',
    });
    expect(report).toMatchObject({ gone: false, kept: [] });
    expect(report.others).toEqual(['My plan.md']);
    expect(await to.readText('Scales.md')).toBe('C D E');
    expect(await to.readText(NOTE_FILE)).toBe('a note of my own that happens to have this name');
    expect(await eventsIn(to)).toEqual([1, 2]);
  });

  it('changes nothing in the old folder when the new one cannot be written to', async () => {
    const before = await contents(from);
    for (const failing of [RECORD_FILE, `${RECORDINGS_DIR}/index.json`, 'backups/']) {
      const full = new MemoryFolder('Full');
      const write = full.write.bind(full);
      full.write = async (path, data) => {
        if (path.startsWith(failing)) throw new Error('No room left');
        await write(path, data);
      };
      await expect(
        moveRecord(store, from, full, async () => void (used = 'Full'), options),
      ).rejects.toThrow('No room left');
      expect(used).toBe('Reprise');
      expect(await contents(from)).toEqual(before);
    }
  });

  it('changes nothing in the old folder when the new one cannot be named as the one in use', async () => {
    const before = await contents(from);
    await expect(
      moveRecord(
        store,
        from,
        to,
        async () => {
          throw new Error('The settings file is locked');
        },
        options,
      ),
    ).rejects.toThrow('locked');
    expect(await contents(from)).toEqual(before);
  });

  it('keeps every old file that is not whole in the new folder', async () => {
    // The new folder's disk loses what it was given: the names are there and the contents are not.
    const broken = new MemoryFolder('Broken');
    const readBlob = broken.readBlob.bind(broken);
    let settled = false;
    broken.readBlob = async (path) => {
      const blob = await readBlob(path);
      return settled && blob ? new Blob([(await blob.text()).slice(1)]) : blob;
    };
    const readText = broken.readText.bind(broken);
    broken.readText = async (path) => {
      const text = await readText(path);
      return settled && text ? text.slice(1) : text;
    };
    const before = await contents(from);
    const report = await moveRecord(
      store,
      from,
      broken,
      async () => void (settled = true),
      options,
    );
    expect(await contents(from)).toEqual(before);
    expect(report.moved).toBe(0);
    expect(report.gone).toBe(false);
    expect(report.kept).toContain(RECORD_FILE);
    expect(report.kept.length).toBeGreaterThan(4);
  });

  it('says which files another program would not let go, and takes them at the next move', async () => {
    const remove = from.remove.bind(from);
    let held = true;
    from.remove = async (path) => {
      if (held && path === RECORD_FILE) throw new Error('EBUSY');
      await remove(path);
    };
    const report = await moveRecord(store, from, to, settle, options);
    expect(used).toBe('Music/Practice');
    expect(report.kept).toEqual([RECORD_FILE]);
    // The note that explains the record stays as long as the record does.
    expect((await contents(from))[NOTE_FILE]).toBeDefined();

    held = false;
    const again = await moveRecord(store, from, to, async () => undefined, options);
    expect(again).toMatchObject({ kept: [], gone: true });
    expect(await eventsIn(to)).toEqual([1, 2]);
  });

  it('brings over what another device wrote in the old folder afterwards', async () => {
    const other = await install('late');
    await new Vault(other, from, options).sync();
    await moveRecord(store, from, to, settle, options);
    // That device has not heard of the move, and goes on where it was.
    clock.t = at(20);
    await other.append('attempt', { n: 3 });
    await new Vault(other, from, options).sync();
    expect(await eventsIn(from)).toEqual([1, 2, 3]);

    const report = await moveRecord(store, from, to, async () => undefined, options);
    expect(report.gone).toBe(true);
    expect(await eventsIn(to)).toEqual([1, 2, 3]);
    expect((await store.events()).length).toBe(3);
  });

  it('puts aside a record file in the new folder that it cannot read', async () => {
    await to.write(RECORD_FILE, '{"format":"reprise-backup","ver');
    const report = await moveRecord(store, from, to, settle, options);
    expect(report.sync.setAside).not.toBeNull();
    expect(await to.readText(`${SET_ASIDE_DIR}/${report.sync.setAside}`)).toBe(
      '{"format":"reprise-backup","ver',
    );
    expect(await eventsIn(to)).toEqual([1, 2]);
  });

  it('knows its own things from the learner’s', async () => {
    expect(await otherThings(from)).toEqual([]);
    await from.write('a.md', '');
    await from.write('scans/b.png', '');
    expect(await otherThings(from)).toEqual(['a.md', 'scans']);
    await from.write(NOTE_FILE, 'not the app’s words');
    expect(await otherThings(from)).toEqual([NOTE_FILE, 'a.md', 'scans'].sort());
    await from.write(NOTE_FILE, NOTE_TEXT);
    await from.write(VAULT_NOTE_FILE, NOTE_TEXT);
    expect(await otherThings(from)).toEqual(['a.md', 'scans']);
    await from.write(VAULT_NOTE_FILE, 'not the app’s words');
    expect(await otherThings(from)).toEqual([VAULT_NOTE_FILE, 'a.md', 'scans'].sort());
  });
});

describe('erasing the record on purpose', () => {
  it('puts aside only what the app itself has written', async () => {
    clock.t = at(18);
    const store = await install('wipe');
    const folder = new MemoryFolder('Music');
    const vault = new Vault(store, folder, options);
    await store.append('attempt', { n: 1 });
    await store.putBlob('voice', sound('la'), {});
    await vault.sync();
    clock.t = at(19);
    await store.append('attempt', { n: 2 });
    await vault.sync();
    await folder.write(`${HISTORY_DIR}/of jazz.md`, 'mine');
    await folder.write(`${RECORDINGS_DIR}/concert.mp3`, 'mine');
    const aside = await vault.putAside();
    const left = [...folder.files.keys()].filter((path) => !path.startsWith(`${aside}/`)).sort();
    expect(left).toEqual([NOTE_FILE, `${HISTORY_DIR}/of jazz.md`, `${RECORDINGS_DIR}/concert.mp3`]);
    expect(
      [...folder.files.keys()].filter((path) => path.startsWith(`${aside}/`)).length,
    ).toBeGreaterThan(3);
  });
});
