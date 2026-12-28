// Keeping the practice record safe from the browser's own storage being
// emptied: the record is also written to a folder, and read back from it.
//
// The folder here is a pretend one (see folder.ts): the same handles and
// file calls as a folder on disk, without the system's folder window, which
// a test cannot click through. What a real folder window and a real disk add
// (the browser's own permission prompts, a folder on OneDrive, a disk that
// fills up) is therefore not proven here.

import { expect, test, type Page } from '@playwright/test';
import {
  emptyBrowserStorage,
  folderList,
  folderRecord,
  folderText,
  folderVanish,
  folderWrite,
  installFolder,
  removeFolderSupport,
} from './folder';
import { answerDrill, choose, openFresh, storedEvents } from './helpers';

/** One try at a skill on its own practice page, answered right. */
async function practise(page: Page, skill: string): Promise<void> {
  await page.goto(`./#/practise/${skill}`);
  const host = page.getByTestId('drill');
  await expect(host).toBeVisible();
  await answerDrill(page, skill, (await host.getAttribute('data-drill'))!, false);
  await page.getByTestId('next').click();
  await expect(page.getByTestId('practise-result')).toBeVisible();
}

async function home(page: Page): Promise<void> {
  await page.goto('./#/');
  await expect(page.getByTestId('home')).toBeVisible();
}

/** Practises a little and connects the pretend folder from the home page. */
async function practiseAndConnect(page: Page): Promise<void> {
  await openFresh(page);
  await practise(page, 'reading.treble.60');
  await practise(page, 'keys.treble.60');
  await home(page);
  await page.getByTestId('folder-choose').click();
  await expect(page.getByTestId('folder-home')).toHaveAttribute('data-state', 'on');
}

const eventIds = (list: { id: string }[]) => list.map((e) => e.id).sort();

test("practice is saved to a folder, and comes back after the browser's storage is emptied", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await installFolder(page);
  await openFresh(page);

  // A new learner has nothing to lose yet: only a quiet offer to bring a record back.
  await expect(page.getByTestId('folder-home')).toHaveAttribute('data-state', 'none');
  await expect(page.getByTestId('folder-restore')).toBeVisible();
  await expect(page.getByTestId('folder-choose')).toHaveCount(0);

  await practise(page, 'reading.treble.60');
  await practise(page, 'keys.treble.60');
  await home(page);
  // Now there is something to lose, and the home page says where it lives.
  await expect(page.getByTestId('folder-home')).toContainText('lives only inside this browser');
  await page.getByTestId('folder-choose').click();
  await expect(page.getByTestId('folder-message')).toContainText(
    'is now saved in the folder “Reprise”',
  );
  await expect(page.getByTestId('folder-home')).toHaveAttribute('data-state', 'on');
  await expect(page.getByTestId('folder-home')).toContainText(
    'Your record is kept in the folder “Reprise”',
  );

  const inBrowser = await storedEvents(page);
  expect(inBrowser.filter((e) => e.type === 'attempt')).toHaveLength(2);
  const first = (await folderRecord(page))!;
  expect(eventIds(first.events)).toEqual(eventIds(inBrowser));
  expect(await folderText(page, 'READ ME.txt')).toContain('Reprise keeps your practice record');
  expect(await folderList(page, 'history')).toEqual([]);

  // More practice is saved by itself, a moment later, and the record as it stood is kept as today's copy.
  await practise(page, 'reading.treble.62');
  await expect
    .poll(async () => (await folderRecord(page))!.events.length, { timeout: 10_000 })
    .toBe(inBrowser.length + 1);
  const history = await folderList(page, 'history');
  expect(history).toHaveLength(1);
  expect(history[0]).toMatch(/^reprise-record-\d{4}-\d\d-\d\d\.json$/);
  expect(
    (JSON.parse((await folderText(page, `history/${history[0]}`))!) as { events: unknown[] })
      .events,
  ).toHaveLength(inBrowser.length);

  // A setting is part of the record too.
  await page.goto('./#/settings/record');
  await page.getByTestId('minutes').fill('9');
  await expect
    .poll(
      async () => (await folderRecord(page))!.docs.find((d) => d.key === 'settings:prefs')?.data,
    )
    .toMatchObject({ minutes: 9 });
  const before = await storedEvents(page);
  const fileBefore = await folderText(page, 'reprise-record.json');

  // The browser's storage is emptied.
  await emptyBrowserStorage(page);
  await page.reload();
  await home(page);
  await expect(page.getByTestId('due-line')).toContainText('Your first session');
  expect(await storedEvents(page)).toEqual([]);
  await expect(page.getByTestId('folder-home')).toHaveAttribute('data-state', 'none');
  await expect(page.getByTestId('door-stuck').locator('.door-now')).toHaveCount(0);
  // The empty app has written nothing over the record in the folder.
  expect(await folderText(page, 'reprise-record.json')).toBe(fileBefore);

  // One tap, the same folder, and everything is back.
  await page.getByTestId('folder-restore').click();
  await expect(page.getByTestId('folder-message')).toContainText(
    `Your record is back from the folder “Reprise”: ${before.length} log entries`,
  );
  await expect(page.getByTestId('due-line')).not.toContainText('Your first session');
  await expect(page.getByTestId('door-stuck').locator('.door-now')).toBeVisible();
  expect(eventIds(await storedEvents(page))).toEqual(eventIds(before));
  await page.goto('./#/settings/record');
  await expect(page.getByTestId('minutes-value')).toHaveText('9 minutes');
  await expect(page.getByTestId('folder-status')).toContainText('Kept in the folder “Reprise”');
  await expect(page.getByTestId('folder-status')).toContainText(
    `with ${before.length} log entries`,
  );
  // Bringing it back changed nothing in the folder: there was nothing new to write.
  expect(await folderText(page, 'reprise-record.json')).toBe(fileBefore);

  // On the next visit the folder is still connected, and practice goes on being saved.
  await page.reload();
  await home(page);
  await expect(page.getByTestId('folder-home')).toHaveAttribute('data-state', 'on');
  await practise(page, 'keys.treble.62');
  await expect
    .poll(async () => (await folderRecord(page))!.events.length, { timeout: 10_000 })
    .toBe(before.length + 1);
  expect(errors).toEqual([]);
});

test('on a new visit saving waits for the browser’s permission, and one tap gives it', async ({
  page,
}) => {
  await installFolder(page);
  await practiseAndConnect(page);
  const saved = (await folderRecord(page))!.events.length;

  // A new visit: the browser remembers the folder and wants to be asked again.
  await page.evaluate(() => localStorage.setItem('test.folderPermission', 'prompt'));
  await page.reload();
  await expect(page.getByTestId('folder-home')).toHaveAttribute('data-state', 'paused');
  await expect(page.getByTestId('folder-home')).toContainText('waiting for your OK');
  await practise(page, 'reading.treble.62');
  await page.waitForTimeout(2500);
  // Nothing was written without permission, and nothing was lost: the try is in the browser.
  expect((await folderRecord(page))!.events.length).toBe(saved);
  expect((await storedEvents(page)).length).toBe(saved + 1);

  // The learner says no: the app says what that means and keeps waiting.
  await home(page);
  await page.evaluate(() => localStorage.setItem('test.folderAnswer', 'denied'));
  await page.getByTestId('folder-resume').click();
  await expect(page.getByTestId('folder-message')).toContainText('did not give its permission');
  await expect(page.getByTestId('folder-home')).toHaveAttribute('data-state', 'paused');

  // The learner says yes: saving runs again and catches up.
  await page.evaluate(() => localStorage.setItem('test.folderAnswer', 'granted'));
  await page.getByTestId('folder-resume').click();
  await expect(page.getByTestId('folder-home')).toHaveAttribute('data-state', 'on');
  await expect.poll(async () => (await folderRecord(page))!.events.length).toBe(saved + 1);

  // The Start button is the learner's own tap too, so it asks and then starts.
  await page.evaluate(() => localStorage.setItem('test.folderPermission', 'prompt'));
  await page.reload();
  await expect(page.getByTestId('folder-home')).toHaveAttribute('data-state', 'paused');
  await page.getByTestId('start-session').click();
  await expect(page.getByTestId('drill')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('test.folderPermission'))).toBe('granted');
  await home(page);
  await expect(page.getByTestId('folder-home')).toHaveAttribute('data-state', 'on');
});

test('closing the folder window without choosing changes nothing', async ({ page }) => {
  await installFolder(page);
  await openFresh(page);
  await practise(page, 'reading.treble.60');
  await home(page);
  await page.evaluate(() => localStorage.setItem('test.picker', 'cancel'));
  await page.getByTestId('folder-choose').click();
  await expect(page.getByTestId('folder-home')).toHaveAttribute('data-state', 'none');
  await expect(page.getByTestId('folder-message')).toHaveCount(0);
  await expect(page.getByTestId('folder-choose')).toBeEnabled();
});

test('erasing this device leaves the folder alone and stops saving to it', async ({ page }) => {
  await installFolder(page);
  await practiseAndConnect(page);
  const file = await folderText(page, 'reprise-record.json');

  await page.goto('./#/settings/record');
  await expect(page.getByTestId('folder-card')).toHaveAttribute('data-state', 'on');
  await page.getByTestId('wipe').click();
  await page.getByTestId('confirm-wipe').click();
  await expect(page.getByTestId('backup-message')).toContainText(
    'The folder “Reprise” is no longer connected, and its files were left as they are',
  );
  await expect(page.getByTestId('folder-card')).toHaveAttribute('data-state', 'none');
  await expect(page.getByTestId('log-count')).toContainText('Log entries on this device: 0');
  expect(await folderText(page, 'reprise-record.json')).toBe(file);

  // It does not creep back in on the next visit, and the empty app does not write over the folder.
  await page.reload();
  await expect(page.getByTestId('folder-card')).toHaveAttribute('data-state', 'none');
  await expect(page.getByTestId('log-count')).toContainText('Log entries on this device: 0');
  await page.waitForTimeout(2000);
  expect(await folderText(page, 'reprise-record.json')).toBe(file);
});

test('stopping and choosing a different folder work from Settings', async ({ page }) => {
  await installFolder(page);
  await practiseAndConnect(page);
  const saved = (await folderRecord(page))!.events.length;
  await page.goto('./#/settings/record');
  await page.getByTestId('folder-save-now').click();
  await expect(page.getByTestId('folder-message')).toContainText(
    'The folder “Reprise” is up to date',
  );

  await page.getByTestId('folder-stop').click();
  await page.getByTestId('folder-stop-confirm').click();
  await expect(page.getByTestId('folder-card')).toHaveAttribute('data-state', 'none');
  await expect(page.getByTestId('folder-message')).toContainText(
    'The files in it were left exactly as they are',
  );
  await practise(page, 'reading.treble.62');
  await page.waitForTimeout(2500);
  expect((await folderRecord(page))!.events.length).toBe(saved);

  // Connecting again catches the folder up.
  await page.goto('./#/settings/record');
  await page.getByTestId('folder-choose').click();
  await expect(page.getByTestId('folder-card')).toHaveAttribute('data-state', 'on');
  expect((await folderRecord(page))!.events.length).toBe(saved + 1);
});

test('a record written by a newer version of the app is left untouched', async ({ page }) => {
  await installFolder(page);
  await openFresh(page);
  const newer = JSON.stringify({
    format: 'reprise-backup',
    version: 99,
    events: [],
    docs: [],
    somethingThisVersionDoesNotKnow: true,
  });
  await folderWrite(page, 'reprise-record.json', newer);
  await practise(page, 'reading.treble.60');
  await home(page);
  await page.getByTestId('folder-choose').click();
  await expect(page.getByTestId('folder-message')).toContainText(
    'written by a newer version of the app. Nothing was changed',
  );
  await expect(page.getByTestId('folder-home')).toHaveAttribute('data-state', 'none');
  expect(await folderText(page, 'reprise-record.json')).toBe(newer);
  expect(await folderList(page)).toEqual(['reprise-record.json']);
  expect((await storedEvents(page)).length).toBeGreaterThan(0);
});

test('a record file that cannot be read is kept aside, and the newest daily copy is used', async ({
  page,
}) => {
  await installFolder(page);
  await practiseAndConnect(page);
  await practise(page, 'reading.treble.62'); // this save makes today's daily copy (two tries in it)
  await expect.poll(async () => (await folderList(page, 'history')).length).toBe(1);
  const whole = (await folderRecord(page))!.events.length;
  const torn = (await folderText(page, 'reprise-record.json'))!.slice(0, 60);

  await emptyBrowserStorage(page);
  await page.reload();
  await home(page);
  await folderWrite(page, 'reprise-record.json', torn);
  await page.getByTestId('folder-restore').click();
  const message = page.getByTestId('folder-message');
  await expect(message).toContainText('could not be read. It was kept, untouched, in “set-aside”');
  await expect(message).toContainText('The newest daily copy that could be read');
  const aside = await folderList(page, 'set-aside');
  expect(aside).toHaveLength(1);
  expect(await folderText(page, `set-aside/${aside[0]}`)).toBe(torn);
  // The daily copy was one try behind the torn file, and the app says that some practice may be missing.
  expect((await storedEvents(page)).length).toBe(whole - 1);
  expect((await folderRecord(page))!.events.length).toBe(whole - 1);
});

test('when the folder disappears the app says so, keeps the practice, and saves again to a folder chosen anew', async ({
  page,
}) => {
  await installFolder(page);
  await practiseAndConnect(page);
  const saved = (await storedEvents(page)).length;
  await folderVanish(page);
  await practise(page, 'reading.treble.62');
  await home(page);
  await expect(page.getByTestId('folder-home')).toHaveAttribute('data-state', 'trouble', {
    timeout: 10_000,
  });
  await expect(page.getByTestId('folder-trouble')).toContainText('cannot be found any more');
  // It is said before anything else on the page, and not at the foot of it.
  const at = (id: string) => page.getByTestId(id).evaluate((el) => el.getBoundingClientRect().top);
  expect(await at('folder-trouble')).toBeLessThan(await at('today-card'));
  await expect(page.getByTestId('folder-home')).toContainText(
    'Your practice is still kept in the browser itself',
  );
  expect((await storedEvents(page)).length).toBe(saved + 1);

  await page.goto('./#/settings/record');
  await expect(page.getByTestId('folder-card')).toHaveAttribute('data-state', 'trouble');
  await page.getByTestId('folder-change').click();
  await expect(page.getByTestId('folder-card')).toHaveAttribute('data-state', 'on');
  expect((await folderRecord(page))!.events.length).toBe(saved + 1);
});

test('where the browser cannot write to a folder, the app says so and reminds about the backup file', async ({
  page,
}) => {
  await removeFolderSupport(page);
  await openFresh(page);
  await expect(page.getByTestId('folder-home')).toHaveAttribute('data-state', 'unsupported');
  await expect(page.getByTestId('folder-home')).toContainText('Bring in a backup file');
  await practise(page, 'reading.treble.60');
  await home(page);
  await expect(page.getByTestId('folder-home')).toContainText(
    'This browser cannot save to a folder by itself',
  );
  await expect(page.getByTestId('folder-home')).toContainText('None has been saved yet');

  await page.goto('./#/settings/record');
  await expect(page.getByTestId('folder-unsupported')).toContainText('Chrome and Edge can');
  await expect(page.getByTestId('folder-choose')).toHaveCount(0);
  const download = page.waitForEvent('download');
  await page.getByTestId('export').click();
  await download;
  // Whoever has sung more than fits into one file is told what to do. (Such a file is over 500 MB, so it is only pretended here.)
  await page.evaluate(() => {
    const real = JSON.stringify;
    JSON.stringify = (value: unknown) => {
      if (typeof value === 'object' && value !== null && 'blobs' in value)
        throw new RangeError('Invalid string length');
      return real(value);
    };
  });
  await page.getByTestId('export').click();
  await expect(page.getByTestId('backup-message')).toContainText('Save it without them.');
  await page.getByLabel('include my recordings').uncheck();
  await page.getByTestId('export').click();
  await expect(page.getByTestId('backup-message')).toContainText('could not be saved');
  // With a backup file saved today there is nothing to remind about.
  await home(page);
  await expect(page.getByTestId('door-stuck').locator('.door-now')).toBeVisible();
  await expect(page.getByTestId('folder-home')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('door-stuck').locator('.door-now')).toBeVisible();
  await expect(page.getByTestId('folder-home')).toHaveCount(0);
});

test('after a record is brought back, the settings that belong to the computer are offered once', async ({
  page,
}) => {
  await installFolder(page);
  await openFresh(page);
  await practise(page, 'reading.treble.60');
  // A setting of the computer and not of the learner: the channel its cable uses.
  await choose(page, { midiChannel: 3 });
  await page.goto('./#/settings/record');
  await page.getByTestId('folder-choose').click();
  await expect(page.getByTestId('folder-card')).toHaveAttribute('data-state', 'on');
  await expect
    .poll(async () => (await folderRecord(page))!.docs.filter((d) => d.kind === 'device').length)
    .toBe(1);
  await expect(page.getByTestId('device-offer')).toHaveCount(0);

  // Emptied, and brought back on the same computer: the app cannot know that, so it asks.
  await emptyBrowserStorage(page);
  await page.reload();
  await home(page);
  await expect(page.getByTestId('device-offer')).toHaveCount(0);
  await page.getByTestId('folder-restore').click();
  await expect(page.getByTestId('device-offer')).toContainText('one computer’s own settings');
  await page.getByTestId('device-offer-use').click();
  await expect(page.getByTestId('device-offer')).toHaveCount(0);
  await page.goto('./#/settings/keys');
  await expect(page.getByTestId('midiChannel')).toHaveValue('3');
  await expect
    .poll(async () => (await folderRecord(page))!.docs.filter((d) => d.kind === 'device').length)
    .toBe(2);

  // Brought back on what the learner says is a different computer: nothing is taken over, and it does not ask again.
  await emptyBrowserStorage(page);
  await page.reload();
  await home(page);
  await page.getByTestId('folder-restore').click();
  await expect(page.getByTestId('device-offer')).toBeVisible();
  await page.getByTestId('device-offer-decline').click();
  await expect(page.getByTestId('device-offer')).toHaveCount(0);
  await page.reload();
  await home(page);
  await expect(page.getByTestId('folder-home')).toHaveAttribute('data-state', 'on');
  await expect(page.getByTestId('device-offer')).toHaveCount(0);
  await page.goto('./#/settings/keys');
  await expect(page.getByTestId('midiChannel')).toHaveValue('1');
});
