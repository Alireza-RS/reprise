// The practice record inside Obsidian: ordinary files in the owner's vault,
// with a working copy in Obsidian's own storage. What is tested here is that
// the files are enough to bring everything back, and that nothing the app does
// on its owner's behalf throws a record away.

import { rmSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { storedEvents } from '../e2e/helpers';
import { OLD_NOTE } from '../tests/helpers/oldnote';
import { expect, RECORD, test, VAULT_DATABASE, type Obsidian } from './obsidian';

const count = async (page: Page) => (await storedEvents(page, VAULT_DATABASE)).length;

/** The files of the record, everything Obsidian or another program may add left out. */
const setAside = (obsidian: Obsidian) =>
  obsidian
    .list('Reprise/set-aside')
    .map((stamp) => ({ stamp, files: obsidian.list(`Reprise/set-aside/${stamp}`) }));

/** What Obsidian writes the vault's files with. */
interface VaultAdapter {
  write(path: string, ...rest: unknown[]): Promise<void>;
}

/** Kept on the window while a test makes the vault slow: whether the record is being written, and what lets that finish. */
interface SlowDisk {
  writing?: boolean;
  held: Promise<void>;
  letGo: () => void;
}

/** From now on whatever the app writes into the vault is not finished before the test lets it be. */
const holdWriting = (page: Page) =>
  page.evaluate(() => {
    const { adapter } = (window as unknown as { app: { vault: { adapter: VaultAdapter } } }).app
      .vault;
    const write = adapter.write.bind(adapter);
    const slow = window as unknown as SlowDisk;
    slow.held = new Promise((resolve) => (slow.letGo = resolve));
    adapter.write = async (path, ...rest) => {
      if (path.startsWith('Reprise/')) {
        slow.writing = true;
        await slow.held;
      }
      return write(path, ...rest);
    };
  });
const isWriting = (page: Page) =>
  page.waitForFunction(() => (window as unknown as SlowDisk).writing);

test('practice is in the vault a moment later, and comes back from there after Obsidian’s storage is emptied', async ({
  obsidian,
}) => {
  await obsidian.openApp();
  await obsidian.practise('reading.treble.60');
  await obsidian.practise('keys.treble.62', true);
  await expect.poll(() => obsidian.attempts()).toEqual(['reading.treble.60', 'keys.treble.62']);
  // The daily copy holds the record as it stood before today's second save.
  expect(obsidian.list('Reprise')).toEqual(['READ ME.md', 'history', 'reprise-record.json']);
  expect(obsidian.read('Reprise/READ ME.md')).toContain('plugin for Obsidian');
  await obsidian.show('');
  await expect(obsidian.page.getByTestId('folder-home')).toContainText('in the folder “Reprise”');
  const before = await storedEvents(obsidian.page, VAULT_DATABASE);
  expect(obsidian.record()!.events.length).toBe(before.length);

  await obsidian.closeTabs();
  await obsidian.quit();
  rmSync(join(obsidian.settings, 'IndexedDB'), { recursive: true });
  // As the versions up to 1.23.2 left it, with their note as a text file.
  rmSync(join(obsidian.vault, 'Reprise/READ ME.md'));
  obsidian.write('Reprise/READ ME.txt', OLD_NOTE);
  const page = await obsidian.start();
  // Notes every first line the home page shows, frame by frame.
  await page.evaluate(() => {
    const lines = new Set<string>();
    (window as unknown as { lines: Set<string> }).lines = lines;
    const look = () => {
      const box = document.querySelector('.reprise-view > div')?.shadowRoot;
      const line = box?.querySelector('[data-testid=due-line]')?.textContent;
      if (line) lines.add(line);
      requestAnimationFrame(look);
    };
    look();
  });
  await obsidian.openApp();
  await expect(page.getByTestId('folder-home')).toBeVisible();
  // Everything is there before the first screen is: it never greets its owner as somebody new.
  const lines = await page.evaluate(() => [...(window as unknown as { lines: Set<string> }).lines]);
  expect(lines.length).toBeGreaterThan(0);
  for (const line of lines) expect(line).not.toContain('Your first session');
  const after = await storedEvents(page, VAULT_DATABASE);
  expect(after.map((e) => e.id)).toEqual(before.map((e) => e.id));
  expect(obsidian.attempts()).toEqual(['reading.treble.60', 'keys.treble.62']);
  await expect
    .poll(() => obsidian.list('Reprise'))
    .toEqual(['READ ME.md', 'history', 'reprise-record.json']);
});

test('what was done in the last moment before Obsidian closes is saved, and a drill that was open does not start by itself', async ({
  obsidian,
}) => {
  await obsidian.openApp();
  // The first answer is being written into the vault, and that is not over before the window is closed.
  await holdWriting(obsidian.page);
  await obsidian.practise('reading.treble.60');
  await obsidian.show('practise/keys.treble.62');
  const host = obsidian.page.getByTestId('drill');
  await expect(host).toHaveAttribute('data-skill', 'keys.treble.62');
  const tryIt = obsidian.page.getByTestId('try-it');
  if (await tryIt.isVisible()) await tryIt.click();
  await isWriting(obsidian.page);
  expect(obsidian.attempts()).toEqual([]);

  // The second answer comes in the very moment in which the window is closed, on a computer that is slow.
  await obsidian.quit(() =>
    obsidian.page.evaluate(async (database) => {
      const log = await new Promise<IDBObjectStore>((resolve, reject) => {
        const open = indexedDB.open(database);
        open.onerror = () => reject(open.error);
        open.onsuccess = () =>
          resolve(open.result.transaction('events', 'readwrite').objectStore('events'));
      });
      // Its storage is busy, so the answer is on its way there for longer than the first one is into the vault.
      const start = performance.now();
      const hold = () => {
        if (performance.now() < start + 800) log.count().onsuccess = hold;
      };
      hold();
      setTimeout((window as unknown as SlowDisk).letGo, 450);
      document
        .querySelector('.reprise-view > div')!
        .shadowRoot!.querySelector('[data-testid="key-62"]')!
        .dispatchEvent(
          new PointerEvent('pointerdown', { bubbles: true, cancelable: true, view: window }),
        );
      window.close();
      while (performance.now() < start + 250) {
        // Nothing else has its turn: the wish to close is there before the answer has been drawn.
      }
    }, VAULT_DATABASE),
  );
  expect(obsidian.attempts()).toEqual(['reading.treble.60', 'keys.treble.62']);

  const page = await obsidian.start();
  await expect(page.getByTestId('home')).toBeVisible();
  await expect(page.getByTestId('drill')).toHaveCount(0);
});

test('an app with nothing left to save does not hold Obsidian up when it closes, and an answer given that moment is saved', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  /** How many things Obsidian would be asked to wait for if it closed now. It then takes seconds, whatever they are. */
  const asked = () =>
    page.evaluate(() => {
      let n = 0;
      const one = () => void (n += 1);
      (
        window as unknown as { app: { workspace: { trigger(name: string, tasks: object): void } } }
      ).app.workspace.trigger('quit', { add: one, addPromise: one });
      return n;
    });
  await expect.poll(asked).toBe(0);
  await obsidian.openApp();
  // While the record is being written it does have to wait.
  await holdWriting(page);
  await obsidian.practise('reading.treble.60');
  await isWriting(page);
  // (Longer than the pause after which one more change is on its way too.)
  await page.waitForTimeout(1000);
  expect(await asked()).toBe(1);
  await page.evaluate(() => (window as unknown as SlowDisk).letGo());
  await expect.poll(() => obsidian.attempts()).toEqual(['reading.treble.60']);
  await obsidian.show('practise/keys.treble.62');
  await expect(page.getByTestId('drill')).toHaveAttribute('data-skill', 'keys.treble.62');
  const tryIt = page.getByTestId('try-it');
  if (await tryIt.isVisible()) await tryIt.click();
  const key = page.getByTestId('key-62');
  await expect(key).toBeVisible();
  await expect.poll(asked).toBe(0);

  await obsidian.quit(() =>
    key.evaluate((el) => {
      el.dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true, cancelable: true, view: window }),
      );
      window.close();
    }),
  );
  expect(obsidian.attempts()).toEqual(['reading.treble.60', 'keys.treble.62']);
});

test('an update in place keeps everything: switched off, replaced, switched on', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  // Keeps an eye on every sound system the page starts.
  await page.evaluate(() => {
    const w = window as unknown as { AudioContext: typeof AudioContext; heard: AudioContext[] };
    w.heard = [];
    const Real = w.AudioContext;
    w.AudioContext = class extends Real {
      constructor(options?: AudioContextOptions) {
        super(options);
        w.heard.push(this);
      }
    };
  });
  await obsidian.openApp();
  await obsidian.practise('keys.treble.60');
  await obsidian.switchPlugin('off');
  await expect(page.getByTestId('practise-result')).toHaveCount(0);
  await expect.poll(() => obsidian.attempts()).toEqual(['keys.treble.60']);
  const left = await page.evaluate(() => ({
    typefaces: document.getElementById('reprise-typefaces') !== null,
    sound: (window as unknown as { heard: AudioContext[] }).heard.map((c) => c.state),
  }));
  expect(left.typefaces).toBe(false);
  expect(left.sound.length).toBeGreaterThan(0);
  expect(new Set(left.sound)).toEqual(new Set(['closed']));

  obsidian.installPlugin();
  await obsidian.switchPlugin('on');
  await obsidian.icon.click();
  await expect(page.locator('main[data-testid]')).toBeVisible();
  await obsidian.practise('reading.treble.62');
  await expect.poll(() => obsidian.attempts()).toEqual(['keys.treble.60', 'reading.treble.62']);
});

test('what another device wrote is read in while the app is open, and nothing here is lost', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  await obsidian.practise('reading.treble.60');
  await expect.poll(() => obsidian.attempts().length).toBe(1);
  const mine = await count(page);

  // The other device has practised too. Its copy lacks what was done here, as after a clash.
  const record = obsidian.record()!;
  const example = record.events.find((e) => e.data.skill === 'reading.treble.60')!;
  const theirs = {
    ...example,
    id: 'from-the-phone-1',
    deviceId: 'phone',
    t: example.t + 1000,
    data: { ...example.data, skill: 'reading.treble.64' },
  };
  obsidian.write(RECORD, JSON.stringify({ ...record, events: [theirs] }));
  await expect.poll(() => count(page)).toBe(mine + 1);
  await expect
    .poll(() => obsidian.attempts().sort())
    .toEqual(['reading.treble.60', 'reading.treble.64']);
});

test('erasing puts the old record aside in the vault, and it does not come back', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  await obsidian.practise('reading.treble.60');
  await expect.poll(() => obsidian.attempts().length).toBe(1);
  const old = obsidian.read(RECORD);
  await obsidian.show('settings/record');
  await page.getByTestId('wipe').click();
  await expect(page.getByText('moved aside, not deleted')).toBeVisible();
  await page.getByTestId('confirm-wipe').click();
  await expect(page.getByTestId('backup-message')).toContainText('was moved to Reprise/set-aside/');
  await expect(page.getByTestId('log-count')).toContainText(/: 0$/);

  const aside = setAside(obsidian);
  expect(aside.length).toBe(1);
  expect(obsidian.read(`Reprise/set-aside/${aside[0]!.stamp}/reprise-record.json`)).toBe(old);
  // Starting again: the new record holds the new practice only, also after Obsidian is closed and opened.
  await obsidian.practise('keys.treble.64');
  await expect.poll(() => obsidian.attempts()).toEqual(['keys.treble.64']);
  await obsidian.quit();
  await obsidian.start();
  await expect(obsidian.page.locator('main[data-testid]')).toBeVisible();
  await expect.poll(() => obsidian.attempts()).toEqual(['keys.treble.64']);
});

test('a backup is saved into the vault, and one from the web page can be merged in or take the record’s place', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  await obsidian.practise('reading.treble.60');
  await obsidian.show('settings/record');
  await page.getByTestId('export').click();
  await expect(page.getByTestId('backup-message')).toContainText('Reprise/backups/reprise-backup-');
  const [name] = obsidian.list('Reprise/backups');
  const backup = JSON.parse(obsidian.read(`Reprise/backups/${name}`)!) as {
    format: string;
    events: { id: string; deviceId: string; type: string; t: number; data: { skill: string } }[];
  };
  expect(backup.format).toBe('reprise-backup');
  const mine = backup.events.find((e) => e.type === 'attempt')!;

  // A backup as the web page makes it, with practice this vault has not seen.
  const web = {
    ...backup,
    events: [
      { ...mine, id: 'web-1', deviceId: 'web', data: { ...mine.data, skill: 'keys.treble.65' } },
    ],
  };
  const bringIn = (what: unknown) =>
    page.getByTestId('backup-file').setInputFiles({
      name: 'reprise-backup-web.json',
      mimeType: 'application/json',
      buffer: Buffer.from(typeof what === 'string' ? what : JSON.stringify(what)),
    });
  await bringIn(web);
  await expect(page.getByTestId('backup-message')).toContainText('Merged: 1 new log entries added');
  await expect
    .poll(() => obsidian.attempts().sort())
    .toEqual(['keys.treble.65', 'reading.treble.60']);

  // A damaged file changes nothing, in either mode.
  await page.getByTestId('mode-replace').check();
  await bringIn('{"format":"reprise-backup"');
  await expect(page.getByTestId('backup-message')).toContainText('damaged');
  await bringIn({ format: 'something-else' });
  await expect(page.getByTestId('backup-message')).toHaveClass(/bad/);
  expect(setAside(obsidian)).toEqual([]);
  expect(obsidian.attempts().length).toBe(2);

  await bringIn(web);
  await expect(page.getByTestId('backup-message')).toContainText('The earlier record was moved to');
  await expect.poll(() => obsidian.attempts()).toEqual(['keys.treble.65']);
  expect(setAside(obsidian).length).toBe(1);
  // The backup saved before is the owner's own file and stays where it was.
  expect(obsidian.list('Reprise/backups')).toEqual([name]);
});
