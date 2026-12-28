// Adding and changing songs inside Obsidian: the search through a door that no
// web page has, links that belong in the browser, files, and the editor in a
// tab beside notes that have keys of their own.

import { readFileSync } from 'node:fs';
import type { Locator, Page } from '@playwright/test';
import { storedDocs } from '../e2e/helpers';
import { butTheList, EASY, isFolk, isPrinted, mxl, plenty } from '../e2e/web';
import { readAbc } from '../src/engine/score/abc';
import { sounding } from '../src/engine/score/sheet';
import type { SongRecord } from '../src/engine/songs/library';
import { midiOf } from '../tests/helpers/midi';
import { expect, test, VAULT_DATABASE, type Obsidian } from './obsidian';

const pitches = (abc: string) => sounding(readAbc(abc)).map((note) => note.midi);
/** The songs in the record that lies in the vault. */
const songsIn = (obsidian: Obsidian) =>
  (obsidian.record()?.docs ?? [])
    .filter((doc) => doc.kind === 'song')
    .map((doc) => doc.data as unknown as SongRecord);
const drafts = async (page: Page) =>
  (await storedDocs(page, 'draft', VAULT_DATABASE)).map((row) => row.data as { abc: string });

test('a song is looked up, seen and added from inside Obsidian, which reads what a web page may not, and nobody is asked before that', async ({
  obsidian,
}) => {
  const { page, web } = obsidian;
  // The pieces that come with the web page are fetched from where the code of the app is kept.
  web.answer = (url) => {
    const slice = /borrowed\/mutopia(-share-alike)?\/\d\d\.bin$/.exec(url)?.[0];
    return slice ? new Uint8Array(readFileSync(slice)) : plenty(url);
  };
  await obsidian.openApp();
  await page.getByTestId('door-songs').click();
  await page.getByTestId('add-song').click();
  // The cursor is in the box already: what is typed now is what is looked for.
  const where = page.getByTestId('which-song');
  await expect(where).toBeFocused();
  // So far the app has asked no other site for anything, but for the place its code is kept at: whether a newer list has come.
  await page.waitForTimeout(500);
  expect(butTheList(web.asked)).toEqual([]);

  await page.keyboard.type('clair de lune');
  await expect(where).toHaveValue('clair de lune');
  const first = page.getByTestId('free-pieces').locator('.find').first();
  await expect(first).toContainText('C. Debussy');
  await expect(first.locator('.abcjs-note').first()).toBeVisible();
  await expect(first.getByTestId('find-about')).toContainText('D♭ major, 9/8, 72 bars');
  expect(web.asked.filter((url) => isFolk(url) || isPrinted(url))).toEqual([]);
  expect(web.asked).toContainEqual(
    expect.stringMatching(
      /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/([0-9a-f]{40}|main)\/borrowed\/mutopia\/18\.bin$/,
    ),
  );
  expect(web.asked.filter((url) => /mutopiaproject\S+clair/i.test(url))).toEqual([]);
  // It is a piano that plays it.
  await first.getByTestId('find-hear').click();
  await expect(first.getByTestId('find-hear')).toHaveAccessibleName('Stop');
  // What plays is held at the bottom of the pane, in sight, where it can be paused and ended.
  const bar = page.getByTestId('now-playing');
  await expect(bar).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId('now-title')).toContainText('Clair de Lune');
  await expect(page.getByTestId('now-clock')).toHaveText(/^0:0\d \/ \d:\d\d$/);
  await page.getByTestId('now-pause').click();
  await expect(page.getByTestId('now-pause')).toHaveAccessibleName('Go on');
  await expect(first.getByTestId('find-hear')).toHaveAccessibleName('Go on');
  // The space bar is the music's in here, too.
  for (const says of ['Pause', 'Go on', 'Pause']) {
    await page.keyboard.press(' ');
    await expect(page.getByTestId('now-pause')).toHaveAccessibleName(says);
  }
  await page.getByTestId('now-stop').click();
  await expect(bar).toHaveCount(0);
  await expect(first.getByTestId('find-hear')).toHaveAccessibleName('Hear it');
  // Each find says who plays in it, and the way to a newer song stands above them.
  await expect(first.getByTestId('find-plays')).toHaveText('For Piano');
  await expect(page.getByTestId('newer-song').locator('ol > li')).toHaveCount(3);
  await first.getByTestId('find-add').click();
  await expect(page.getByTestId('song')).toBeVisible();
  await expect.poll(() => songsIn(obsidian).map((song) => song.title)).toHaveLength(1);
  const [kept] = songsIn(obsidian);
  expect(kept!.terms!.library).toBe('Mutopia');
  expect(pitches(kept!.abc).length).toBeGreaterThan(1300);

  // One step back is what was found. One that the app could not make itself is not among them. Its library gives it to the plugin, though not to a web page.
  await page.getByTestId('page-back').click();
  await where.fill('here halewijn');
  await expect(first.getByTestId('look')).toContainText('Here Halewijn sanc');
  await expect(first.getByTestId('find-about')).toContainText('G major, 3/4, 8 bars');
  expect(web.asked).toContainEqual(
    expect.stringMatching(/^https:\/\/www\.mutopiaproject\.org\/ftp\/\S+\.mid$/),
  );

  // Search asks the other two as well.
  await where.fill('pretend reel qqq');
  await where.press('Enter');
  await expect(page.getByTestId('find-tune-77')).toContainText('The Pretend Reel');
  await expect(page.getByTestId('elsewhere')).toContainText('Pretend Pieces');
  expect(web.asked.filter(isFolk)).toHaveLength(1);
  expect(web.asked.filter(isPrinted)).toHaveLength(1);

  // A site that does not answer is told apart from one that has lost the file, and either may be asked again.
  const trouble = first.getByTestId('find-trouble');
  web.answer = () => 'silence';
  await where.fill('aloha oe');
  await expect(trouble).toContainText('did not give the file to the app');
  web.answer = () => 404;
  await where.fill('after the ball');
  await expect(trouble).toContainText('this file is not there any more');
  web.answer = plenty;
  await first.getByRole('button', { name: 'Show its notes' }).click();
  await expect(first.getByTestId('find-about')).toContainText('8 bars');
});

test('what belongs to another site opens in the browser, and the tab stays where it is', async ({
  obsidian,
}) => {
  const { page, web } = obsidian;
  web.answer = plenty;
  await obsidian.openApp();
  await obsidian.show('add');
  await page.getByTestId('which-song').fill('clair de lune');
  await page.getByTestId('which-song').press('Enter');
  const expected: string[] = [];
  const follow = async (link: Locator) => {
    const address = (await link.getAttribute('href'))!;
    expect(address).toMatch(/^https:\/\//);
    expected.push(address);
    await link.click();
    await expect.poll(() => obsidian.opened()).toEqual(expected);
  };
  await follow(page.getByTestId('at-musescore'));
  expect(expected[0]).toBe('https://musescore.com/sheetmusic?text=clair%20de%20lune');
  await follow(page.getByTestId('elsewhere').getByRole('link', { name: 'Pretend Pieces' }));
  // And the page of the library a piece is from.
  await page.getByTestId('free-pieces').getByTestId('look').first().click();
  const offer = page.getByTestId('sheet-offer');
  const other = offer.getByTestId('to-other');
  if (await other.isVisible()) await other.click();
  await offer.getByText('where it is from').click();
  await follow(offer.getByTestId('terms').getByRole('link'));
  await expect(offer).toBeVisible();
  expect(page.context().pages()).toHaveLength(1);
});

test('a file dropped on the page is read as a song and leaves the vault alone, and so is one that is chosen', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  await obsidian.show('add');
  await expect(page.getByTestId('add')).toBeVisible();
  // (The app makes its own folder a moment after it is first opened.)
  await expect.poll(() => obsidian.list('.')).toContain('Reprise');
  const before = obsidian.list('.');
  // Dropped the way a hand does it: Obsidian, which takes files as well, hears of it too.
  const dropped = await page.evaluateHandle((abc) => {
    const data = new DataTransfer();
    data.items.add(new File([abc], 'dropped.abc'));
    return data;
  }, EASY);
  const where = page.getByTestId('which-song');
  const { x, y } = (await where.boundingBox())!;
  for (const kind of ['dragenter', 'dragover', 'drop'])
    await where.evaluate(
      (el, [type, data, clientX, clientY]) =>
        el.dispatchEvent(
          new DragEvent(type as string, {
            dataTransfer: data as DataTransfer,
            ...{ clientX: clientX as number, clientY: clientY as number },
            ...{ bubbles: true, cancelable: true, composed: true },
          }),
        ),
      [kind, dropped, x + 5, y + 5] as const,
    );
  await expect(page.getByTestId('offer-about')).toContainText('G major, 3/4, 8 bars');
  await page.waitForTimeout(500);
  expect(obsidian.list('.')).toEqual(before);
  await expect(page.locator('.modal, .notice')).toHaveCount(0);
  await expect(obsidian.tabs).toHaveCount(1);
  await page.getByTestId('sheet-close').click();

  const sheet = readAbc(EASY);
  for (const [name, buffer] of [
    ['one.mxl', mxl(EASY)],
    ['two.mid', midiOf(sheet)],
  ] as const) {
    await page
      .getByTestId('song-file')
      .setInputFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(buffer) });
    await expect(page.getByTestId('offer-about'), name).toContainText('3/4, 8 bars');
    await page.getByTestId('sheet-close').click();
    await expect(page.getByTestId('sheet-offer')).toHaveCount(0);
  }
});

test('notes are changed in the tab with the mouse and the computer’s keys, a note beside it keeps its own, and nothing is lost when Obsidian closes at once', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  await obsidian.show('edit/small-waltz');
  await expect(page.getByTestId('editor')).toBeVisible();
  const text = async () => {
    await page.getByTestId('fold-text').evaluate((el) => ((el as HTMLDetailsElement).open = true));
    return pitches(await page.getByTestId('abc-text').inputValue());
  };
  const plain = await text();

  // Picked with the mouse, moved by its handle, and by the arrow keys.
  const handle = page.getByTestId('handle');
  await expect(handle).toBeVisible();
  const step = await page
    .getByTestId('page')
    .locator('.abcjs-staff')
    .first()
    .evaluate((el) => el.getBoundingClientRect().height / 8);
  const from = (await handle.boundingBox())!;
  const [x, y] = [from.x + from.width / 2, from.y + from.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - 2 * step, { steps: 5 });
  await page.mouse.up();
  // (Two steps up from D in G major is F sharp.)
  expect(await text()).toEqual([66, ...plain.slice(1)]);
  await page.keyboard.press('ArrowUp');
  expect(await text()).toEqual([67, ...plain.slice(1)]);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  expect(await text()).toEqual(plain);
  await page.keyboard.press('Control+Shift+z');
  expect(await text()).toEqual([66, ...plain.slice(1)]);

  // A note of the vault beside it: what is typed there, steps back included, is the note's alone.
  await obsidian.openNote('A note.md', 'beside');
  await expect(page.getByTestId('editor')).toBeVisible();
  const note = page.locator('.cm-content:visible').last();
  await note.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type('4 bars. 8 more');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('ArrowUp');
  expect(await text()).toEqual([66, ...plain.slice(1)]);
  await expect(note).not.toContainText('8 more');

  // A last key, and Obsidian is closed in the same moment, before anything had time to be put away.
  await page.getByTestId('page').click();
  await page.getByTestId('tab-keys').click();
  const before = await text();
  await page.getByTestId('key-71').click();
  const changed = await text();
  const place = changed.findIndex((midi, i) => midi !== before[i]);
  expect(changed[place]).toBe(71);
  await obsidian.quit(() =>
    page.getByTestId('key-72').evaluate((key) => {
      key.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      window.close();
    }),
  );
  changed[place] = 72;
  const again = await obsidian.start();
  // Obsidian puts its tabs back, and the page is as it was left.
  await expect(again.getByTestId('unfinished')).toBeVisible();
  await expect(again.getByTestId('editor')).toBeVisible();
  const [draft] = await drafts(again);
  expect(pitches(draft!.abc)).toEqual(changed);
});
