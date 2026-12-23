// The practice record inside Obsidian: ordinary files in the owner's vault,
// with a working copy in Obsidian's own storage. What is tested here is that
// the files are enough to bring everything back, and that nothing the app does
// on its owner's behalf throws a record away.

import { rmSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { answerDrill, storedEvents } from '../e2e/helpers';
import { expect, RECORD, test, VAULT_DATABASE, type Obsidian } from './obsidian';

/** Answers one drill of a skill and leaves it. */
async function practise(obsidian: Obsidian, skill: string, wrong = false): Promise<void> {
  const { page } = obsidian;
  await obsidian.show(`practise/${skill}`);
  const host = page.getByTestId('drill');
  await expect(host).toHaveAttribute('data-skill', skill);
  await answerDrill(page, skill, (await host.getAttribute('data-drill'))!, wrong);
  await page.getByTestId('next').click();
  await expect(page.getByTestId('practise-result')).toBeVisible();
}

const attempts = (obsidian: Obsidian) =>
  (obsidian.record()?.events ?? []).filter((e) => e.type === 'attempt').map((e) => e.data.skill);

const count = async (page: Page) => (await storedEvents(page, VAULT_DATABASE)).length;

/** The files of the record, everything Obsidian or another program may add left out. */
const setAside = (obsidian: Obsidian) =>
  obsidian
    .list('Reprise/set-aside')
    .map((stamp) => ({ stamp, files: obsidian.list(`Reprise/set-aside/${stamp}`) }));

test('practice is in the vault a moment later, and comes back from there after Obsidian’s storage is emptied', async ({
  obsidian,
}) => {
  await obsidian.openApp();
  await practise(obsidian, 'reading.treble.60');
  await practise(obsidian, 'keys.treble.62', true);
  await expect.poll(() => attempts(obsidian)).toEqual(['reading.treble.60', 'keys.treble.62']);
  // The daily copy holds the record as it stood before today's second save.
  expect(obsidian.list('Reprise')).toEqual(['READ ME.txt', 'history', 'reprise-record.json']);
  expect(obsidian.read('Reprise/READ ME.txt')).toContain('plugin for Obsidian');
  await obsidian.show('');
  await expect(obsidian.page.getByTestId('folder-home')).toContainText('in the folder “Reprise”');
  const before = await storedEvents(obsidian.page, VAULT_DATABASE);
  expect(obsidian.record()!.events.length).toBe(before.length);

  await obsidian.closeTabs();
  await obsidian.quit();
  rmSync(join(obsidian.settings, 'IndexedDB'), { recursive: true });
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
  expect(attempts(obsidian)).toEqual(['reading.treble.60', 'keys.treble.62']);
});

test('what was done in the last moment before Obsidian closes is saved, and a drill that was open does not start by itself', async ({
  obsidian,
}) => {
  await obsidian.openApp();
  await practise(obsidian, 'reading.treble.60');
  await expect.poll(() => attempts(obsidian).length).toBe(1);
  await obsidian.show('practise/keys.treble.62');
  const host = obsidian.page.getByTestId('drill');
  await expect(host).toHaveAttribute('data-skill', 'keys.treble.62');
  await answerDrill(obsidian.page, 'keys.treble.62', 'find-note', false);
  await obsidian.quit();
  expect(attempts(obsidian)).toEqual(['reading.treble.60', 'keys.treble.62']);

  const page = await obsidian.start();
  await expect(page.getByTestId('home')).toBeVisible();
  await expect(page.getByTestId('drill')).toHaveCount(0);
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
  await practise(obsidian, 'keys.treble.60');
  const switchIt = (to: 'enablePlugin' | 'disablePlugin') =>
    page.evaluate(
      (what) =>
        (
          window as unknown as {
            app: { plugins: Record<string, (id: string) => Promise<unknown>> };
          }
        ).app.plugins[what]!('reprise').then(() => undefined),
      to,
    );
  await switchIt('disablePlugin');
  await expect(obsidian.icon).toHaveCount(0);
  await expect(page.getByTestId('practise-result')).toHaveCount(0);
  await expect.poll(() => attempts(obsidian)).toEqual(['keys.treble.60']);
  const left = await page.evaluate(() => ({
    typefaces: document.getElementById('reprise-typefaces') !== null,
    sound: (window as unknown as { heard: AudioContext[] }).heard.map((c) => c.state),
  }));
  expect(left.typefaces).toBe(false);
  expect(left.sound.length).toBeGreaterThan(0);
  expect(new Set(left.sound)).toEqual(new Set(['closed']));

  obsidian.installPlugin();
  await switchIt('enablePlugin');
  await expect(obsidian.icon).toBeVisible();
  await obsidian.icon.click();
  await expect(page.locator('main[data-testid]')).toBeVisible();
  await practise(obsidian, 'reading.treble.62');
  await expect.poll(() => attempts(obsidian)).toEqual(['keys.treble.60', 'reading.treble.62']);
});

test('what another device wrote is read in while the app is open, and nothing here is lost', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  await practise(obsidian, 'reading.treble.60');
  await expect.poll(() => attempts(obsidian).length).toBe(1);
  const mine = await count(page);

  // The other device has practised too. Its copy lacks what was done here, as after a clash.
  const record = JSON.parse(obsidian.read(RECORD)!) as {
    events: { id: string; deviceId: string; t: number; data: Record<string, unknown> }[];
  };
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
    .poll(() => attempts(obsidian).sort())
    .toEqual(['reading.treble.60', 'reading.treble.64']);
});

test('erasing puts the old record aside in the vault, and it does not come back', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  await practise(obsidian, 'reading.treble.60');
  await expect.poll(() => attempts(obsidian).length).toBe(1);
  const old = obsidian.read(RECORD);
  await obsidian.show('settings');
  await page.getByTestId('wipe').click();
  await expect(page.getByText('moved aside, not deleted')).toBeVisible();
  await page.getByTestId('confirm-wipe').click();
  await expect(page.getByTestId('backup-message')).toContainText('was moved to Reprise/set-aside/');
  await expect(page.getByTestId('log-count')).toContainText(/: 0$/);

  const aside = setAside(obsidian);
  expect(aside.length).toBe(1);
  expect(obsidian.read(`Reprise/set-aside/${aside[0]!.stamp}/reprise-record.json`)).toBe(old);
  // Starting again: the new record holds the new practice only, also after Obsidian is closed and opened.
  await practise(obsidian, 'keys.treble.64');
  await expect.poll(() => attempts(obsidian)).toEqual(['keys.treble.64']);
  await obsidian.quit();
  await obsidian.start();
  await expect(obsidian.page.locator('main[data-testid]')).toBeVisible();
  await expect.poll(() => attempts(obsidian)).toEqual(['keys.treble.64']);
});

test('a backup is saved into the vault, and one from the web page can be merged in or take the record’s place', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  await practise(obsidian, 'reading.treble.60');
  await obsidian.show('settings');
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
    .poll(() => attempts(obsidian).sort())
    .toEqual(['keys.treble.65', 'reading.treble.60']);

  // A damaged file changes nothing, in either mode.
  await page.getByTestId('mode-replace').check();
  await bringIn('{"format":"reprise-backup"');
  await expect(page.getByTestId('backup-message')).toContainText('damaged');
  await bringIn({ format: 'something-else' });
  await expect(page.getByTestId('backup-message')).toHaveClass(/bad/);
  expect(setAside(obsidian)).toEqual([]);
  expect(attempts(obsidian).length).toBe(2);

  await bringIn(web);
  await expect(page.getByTestId('backup-message')).toContainText('The earlier record was moved to');
  await expect.poll(() => attempts(obsidian)).toEqual(['keys.treble.65']);
  expect(setAside(obsidian).length).toBe(1);
  // The backup saved before is the owner's own file and stays where it was.
  expect(obsidian.list('Reprise/backups')).toEqual([name]);
});
