// How a song gets in: looked up by its name in the free libraries, or brought
// as a file. Before it is added its notes can be seen and heard. Then what a
// song can be: worked on now, a goal for later, or taken out again.

import { readFileSync, writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { readAbc } from '../src/engine/score/abc';
import { TICKS_PER_QUARTER } from '../src/engine/score/score';
import { sounding } from '../src/engine/score/sheet';
import type { SongRecord } from '../src/engine/songs/library';
import { sliceOf } from '../src/engine/songs/pack';
import { find, readCatalogue, searchedPiece } from '../src/engine/songs/pieces';
import { midiOf, type Take } from '../tests/helpers/midi';
import { museScoreOf } from '../tests/helpers/musescore';
import { musicXmlOf } from '../tests/helpers/musicxml';
import { zipOf } from '../tests/helpers/zip';
import { hz, openFresh, storedDocs, storedEvents } from './helpers';
import { installRoom, recordedSound, recordStart } from './room';
import {
  butTheList,
  EASY,
  FOLK,
  inKind,
  installWeb,
  isFolk,
  isPrinted,
  mxl,
  nothing,
  plenty,
} from './web';

// Every tune here is made up. A real title is only used to look for it: what
// comes back under it is one of these.

/** Quick, wide, and with five flats: nothing to begin with. */
const HARD = `X:1
T:Made to be Hard
M:4/4
L:1/16
Q:1/4=132
K:Db
${Array.from({ length: 6 }, (_, i) => (i % 2 ? 'DAda fdAF DAda fdAF' : 'GBdg bgdB GBdg bgdB')).join(' | ')} |]
`;

const midi = (abc: string, take: Take = {}) => midiOf(readAbc(abc), take);

/** The notes of a page as text: which key, and for how many quarter notes. */
const heard = (abc: string) =>
  sounding(readAbc(abc)).map((note) => [note.midi, note.dur / TICKS_PER_QUARTER]);
const songsKept = async (page: Page) =>
  (await storedDocs(page, 'song')).map((row) => row.data as SongRecord);

/** What the app knows by heart, looked up without the app's page. */
const CATALOGUE = readCatalogue(readFileSync('src/content/catalogue.txt', 'utf8')).map(
  searchedPiece,
);
const known = (words: string) => find(CATALOGUE, words).items;
/** Those whose notes come with the app. Nobody is asked for them. */
const PACKED = new Set(readFileSync('borrowed/mutopia/list.txt', 'utf8').trim().split(' '));
const nameOf = (piece: { sites: string[][] }) => `find-piece-${piece.sites[0]![0]}`;

// ---- looking for it -------------------------------------------------------------------

test("the plan's example: Clair de lune is found, seen, heard and kept as a goal, in one search", async ({
  page,
}) => {
  await installRoom(page);
  const [debussy, ...others] = known('clair de lune');
  expect(debussy!.terms.library).toBe('Mutopia');
  const asked = await installWeb(page, (url) =>
    /mutopia/.test(url) ? 'not for web pages' : inKind(url, EASY),
  );
  await openFresh(page);
  await page.goto('./#/add');
  await expect(page.getByTestId('add')).toBeVisible();
  // (Nobody but the place the app's code is kept at, which is asked once a day whether a newer list has come.)
  expect(butTheList(asked)).toEqual([]);

  // While it is typed the list follows, from this device alone. Then the notes of the first three come.
  await page.getByTestId('which-song').fill('clair de lune');
  const finds = page.getByTestId('free-pieces').locator('.find');
  await expect(finds.first()).toContainText('Clair de Lune');
  await expect(finds.first()).toContainText('C. Debussy');
  await expect(finds.first()).toContainText('Mutopia');
  await expect(finds).toHaveCount(Math.min(6, 1 + others.length));
  await expect(finds.nth(2).locator('.abcjs-note').first()).toBeVisible();
  const fetched = [debussy!, ...others]
    .slice(0, 3)
    .filter(({ id }) => !id || !PACKED.has(id))
    .map((piece) => decodeURIComponent(piece.sites[0]![0]!));
  expect(fetched).toHaveLength(1);
  expect(butTheList(asked)).toEqual(fetched);

  const first = page.getByTestId(nameOf(debussy!));
  await expect(first.locator('.abcjs-note').first()).toBeVisible();
  await expect(first.getByTestId('find-about')).toContainText('D♭ major, 9/8, 72 bars');
  await expect(first.getByTestId('find-about')).toContainText('Perhaps a goal for later');
  await expect(first.getByTestId('find-about')).toContainText('five flats');

  // It is played, and stops when it is asked to.
  await first.getByTestId('find-hear').click();
  await recordStart(page);
  await expect(first.getByTestId('find-hear')).toHaveText('Stop');
  await expect.poll(async () => (await recordedSound(page)).peak).toBeGreaterThan(0.01);
  await first.getByTestId('find-hear').click();
  await expect(first.getByTestId('find-hear')).toHaveText('Hear it');

  // One tap adds it. It is hard, so it waits, and the sessions leave it alone.
  await first.getByTestId('find-add').click();
  await expect(first.getByTestId('added')).toHaveText(
    /^It is in your songs now, as a goal for later\. Open Suite Bergamasque: Clair de Lune$/,
  );
  const [kept] = await songsKept(page);
  expect(kept).toMatchObject({
    title: 'Suite Bergamasque: Clair de Lune',
    source: 'From Mutopia',
    waits: true,
    terms: { library: 'Mutopia', url: debussy!.terms.url },
  });
  // All of it: from the lowest E flat of the keyboard but one to a C sharp six octaves above.
  const notes = heard(kept!.abc).map(([midi]) => midi!);
  expect(notes.length).toBeGreaterThan(1300);
  expect([Math.min(...notes), Math.max(...notes)]).toEqual([27, 97]);
  await page.goto('./#/songs');
  await expect(page.getByTestId('goals')).toContainText('Clair de Lune');
  await expect(page.getByTestId('no-songs')).toContainText('None that you work on yet');
  await expect(page.getByTestId('goals')).not.toContainText('session song');

  // Its page says where it is from, and what may be done with it.
  await page.getByTestId(`song-${kept!.id}`).click();
  await expect(page.getByTestId('waits')).toBeVisible();
  const terms = page.getByTestId('terms');
  await expect(terms).toContainText(`From Mutopia, ${debussy!.terms.licence}.`);
  await expect(terms.getByRole('link')).toHaveAttribute('href', debussy!.terms.url!);
  // Nobody has been asked for more than what was shown.
  expect(butTheList(asked)).toHaveLength(1);

  // Started on, it is what the sessions work on.
  await page.getByTestId('make-session-song').click();
  await expect(page.getByTestId('session-song')).toBeVisible();
  await expect(page.getByTestId('waits')).toHaveCount(0);
  await page.goto('./#/songs');
  await expect(page.getByTestId('goals')).toHaveCount(0);
  await expect(page.getByTestId(`song-${kept!.id}`)).toContainText('session song');
});

test('an easy one is looked at more closely, given another name, and practised at once', async ({
  page,
}) => {
  const [aloha] = known('aloha oe');
  await installWeb(page, (url) => inKind(url, EASY));
  await page.goto('./#/add/aloha%20oe');
  // The words came with the address, as they do when somebody goes back to the page.
  await expect(page.getByTestId('which-song')).toHaveValue('aloha oe');
  const first = page.getByTestId(nameOf(aloha!));
  await expect(first.getByTestId('find-about')).toContainText('You can begin with it now');
  await first.getByTestId('look').click();
  const offer = page.getByTestId('offer');
  await expect(offer.getByTestId('offer-about')).toHaveText(
    'G major, 3/4, 8 bars, 90 beats a minute. It goes from F♯4 to D5. You can begin with it now, a few bars at a time.',
  );
  await expect(offer.locator('.offer-page .abcjs-note')).toHaveCount(15);
  await expect(offer.getByTestId('terms')).toContainText('From OpenEWLD');
  await expect(offer.getByTestId('offer-title')).toHaveValue('Aloha Oe');
  await offer.getByTestId('offer-title').fill('For the Ukulele');
  await offer.getByTestId('add-practise').click();
  await expect(page.getByRole('heading', { name: 'For the Ukulele' })).toBeVisible();
  await expect(page.getByTestId('session-song')).toBeVisible();
  expect(heard((await songsKept(page))[0]!.abc)).toEqual(heard(EASY));

  // Looked for again, it is said first that it is there already, and adding it again adds nothing.
  await page.goto('./#/add/for%20the%20ukulele');
  await expect(page.getByTestId('mine')).toContainText('For the Ukulele');
  await page.getByTestId('mine').getByRole('link').click();
  await expect(page.getByTestId('song')).toBeVisible();
});

/** A slice of pieces as the build packs them: a list of what lies where, then the files. */
function sliceWith(files: Record<string, Uint8Array>): Buffer {
  const list: Record<string, [from: number, length: number]> = {};
  let from = 0;
  for (const [id, file] of Object.entries(files)) {
    list[id] = [from, file.length];
    from += file.length;
  }
  const said = Buffer.from(JSON.stringify(list));
  const length = Buffer.alloc(4);
  length.writeUInt32LE(said.length);
  return deflateRawSync(Buffer.concat([length, said, ...Object.values(files)]));
}

test('of a find that holds several pieces, the learner says which one is meant', async ({
  page,
}) => {
  // Seven pieces that come with the app, each a file of several, each in a slice of its own.
  const words = 'gervasio';
  const all = known(words);
  const [piece, , , fourth] = all;
  expect(all.length).toBeGreaterThan(3);
  for (const one of all.slice(0, 4)) {
    expect(one.sites[0]![0]).toMatch(/-mids\.zip$/);
    expect(PACKED.has(one.id!)).toBe(true);
  }
  expect(new Set(all.slice(0, 4).map((one) => sliceOf(one.id!))).size).toBe(4);
  const asked = await installWeb(page);
  // What comes with the app is made up here: two tunes in the file of each piece.
  const slices: string[] = [];
  await page.context().route(/\/pieces\/\d\d\.bin$/, (route) => {
    const name = route.request().url().split('/').pop()!;
    slices.push(name);
    const here = all.filter((one) => sliceOf(one.id!) === name);
    return route.fulfill({
      status: 200,
      body: sliceWith(
        Object.fromEntries(
          here.map((one) => [
            one.id!,
            zipOf({ 'first.mid': midi(EASY), 'second.mid': midi(HARD) }),
          ]),
        ),
      ),
    });
  });
  await openFresh(page);
  await page.goto(`./#/add/${encodeURIComponent(words)}`);
  const found = page.getByTestId(nameOf(piece!));
  await expect(found.getByTestId('find-about')).toContainText(
    '2 to choose from. The first: G major, 3/4, 8 bars, 90 beats a minute.',
  );
  // Three show their notes by themselves. The rest are not fetched until somebody wants them.
  await expect(page.getByTestId('free-pieces').getByTestId('find-about')).toHaveCount(3);
  await page.waitForTimeout(500);
  const sliceOfThe = (n: number) => sliceOf(all[n]!.id!);
  expect([...new Set(slices)].sort()).toEqual([0, 1, 2].map(sliceOfThe).sort());
  await page.getByTestId(nameOf(fourth!)).getByRole('button', { name: 'Show its notes' }).click();
  await expect(page.getByTestId('offer')).toBeVisible();
  expect(slices).toContain(sliceOfThe(3));
  await page.getByTestId('sheet-close').click();
  // Their library, which lets no web page read its files, was not asked for any of them.
  expect(asked.filter((url) => /mutopia/i.test(url))).toEqual([]);

  // Adding it does not take the first one unasked.
  await expect(found.getByTestId('find-add')).toHaveText('Choose and add');
  await found.getByTestId('find-add').click();
  await expect(page.getByTestId('offer')).toContainText('There are 2 of it to choose from');
  expect(await songsKept(page)).toHaveLength(0);
  await page.getByTestId('offer-which').selectOption({ index: 1 });
  await expect(page.getByTestId('offer-about')).toContainText('D♭ major');
  await page.getByTestId('add-later').click();
  await expect(page.getByTestId('added').first()).toBeVisible();
  const kept = await songsKept(page);
  expect(kept.map((song) => heard(song.abc))).toEqual([heard(HARD)]);
  expect(kept[0]!.terms).toMatchObject({ library: 'Mutopia', url: piece!.terms.url });
});

test('whatever is added to be practised is what the sessions work on from then on', async ({
  page,
}) => {
  await openFresh(page);
  /** The songs in the library, and which of them the sessions work on. */
  const chosen = async () => {
    await page.goto('./#/songs');
    await expect(page.getByTestId('songs')).toBeVisible();
    return page
      .locator('[data-testid^="song-"]')
      .filter({ hasText: 'session song' })
      .evaluateAll((all) => all.map((el) => el.getAttribute('data-testid')));
  };
  for (const name of ['One', 'Two']) {
    await page.goto('./#/add');
    await give(page, 'x.abc', EASY.replace(/^T:.*$/m, `T:${name}`));
    await page.getByTestId('add-practise').click();
    await expect(page.getByTestId('session-song')).toBeVisible();
    expect(await chosen()).toEqual([`song-${name.toLowerCase()}`]);
  }
  // Written in from paper as well, unless it is only kept for later.
  for (const [name, save] of [
    ['Three', 'save-practise'],
    ['Four', 'save-wait'],
  ] as const) {
    await page.goto(`./#/write/${name}`);
    await page.getByTestId('head-close').click();
    for (const midi of [60, 62, 64, 65]) await page.getByTestId(`key-${midi}`).click();
    await page.getByTestId('finish').click();
    await page.getByTestId(save).click();
    await expect(page.getByTestId('song')).toBeVisible();
    expect(await chosen()).toEqual(['song-three']);
  }
});

test('Search also asks where folk tunes and printed pages are, and hands over for newer songs', async ({
  page,
}) => {
  const asked = await installWeb(page);
  await page.goto('./#/add');
  await page.getByTestId('which-song').fill('pretend reel qqq');
  await expect(page.getByTestId('nothing-free').or(page.getByTestId('free-pieces'))).toBeVisible();
  // Until Search is pressed no word goes to another site.
  await page.waitForTimeout(1200);
  expect(asked.filter((url) => isFolk(url) || isPrinted(url))).toEqual([]);
  await expect(page.getByTestId('folk-tunes')).toHaveCount(0);

  await page.getByTestId('which-song').press('Enter');
  const tune = page.getByTestId('find-tune-77');
  await expect(tune).toContainText('The Pretend Reel');
  await expect(tune).toContainText('The Session');
  expect(asked.filter(isFolk)).toEqual([
    'https://thesession.org/tunes/search?q=pretend reel qqq&format=json&perpage=12',
  ]);
  expect(asked.filter(isPrinted)).toHaveLength(1);
  // With other words in the box, what was found for the old ones is not shown as if it were for these.
  await page.getByTestId('which-song').fill('pretend jig qqq');
  await expect(page.getByTestId('folk-tunes')).toHaveCount(0);
  await expect(page.getByTestId('elsewhere')).toHaveCount(0);
  await page.getByTestId('which-song').fill('pretend reel qqq');
  await expect(tune).toBeVisible();

  // Its notes come when they are asked for. There are two ways of playing it, so the learner chooses.
  await tune.getByRole('button', { name: 'Show its notes' }).click();
  await expect(page.getByTestId('offer-which').locator('option')).toHaveCount(2);
  await expect(page.getByTestId('offer')).toContainText('There are 2 of it to choose from');
  await page.getByTestId('offer-which').selectOption({ index: 1 });
  await expect(page.getByTestId('terms')).toContainText('shared under the Open Database Licence');
  await page.getByTestId('add-practise').click();
  await expect(page.getByTestId('song')).toContainText('The Pretend Reel');
  const [song] = await songsKept(page);
  expect(song!.terms!.url).toBe('https://thesession.org/tunes/77');
  expect(heard(song!.abc)).toEqual(heard(`X:1\nM:4/4\nL:1/8\nK:G\n${FOLK.one.settings[1]!.abc}\n`));

  // Back on the page of the search, everything it had found is there again.
  await page.goBack();
  await expect(page.getByTestId('find-tune-78')).toBeVisible();
  const elsewhere = page.getByTestId('elsewhere');
  await expect(elsewhere.getByRole('link', { name: 'Pretend Pieces' })).toHaveAttribute(
    'href',
    'https://imslp.org/wiki/Pretend_Pieces%2C_Op.0_(Nobody%2C_N.)',
  );
  await expect(elsewhere).not.toContainText('Category');
  await expect(page.getByTestId('at-musescore')).toHaveAttribute(
    'href',
    'https://musescore.com/sheetmusic?text=pretend%20reel%20qqq',
  );
  // From here a page of notes begins with the name that was looked for.
  await page.getByTestId('from-paper').click();
  await expect(page.getByTestId('head-name')).toHaveValue('pretend reel qqq');
});

test('a library that gives nothing is named, with what can be done instead', async ({ page }) => {
  const [aloha, second] = known('aloha oe');
  const [waltz] = known('minute waltz');
  const file = decodeURIComponent(aloha!.sites[0]![0]!);
  const asked = await installWeb(page, (url) => {
    // The first does not let web pages read its files, the second has lost it.
    if (url === file) return 'not for web pages';
    // The library's own site is silent, and one that keeps copies has it.
    if (/www\.mutopiaproject/.test(url)) return 'silence';
    if (/ibiblio/.test(url)) return inKind(url, EASY);
    return isFolk(url) ? 'silence' : isPrinted(url) ? 'not for web pages' : 404;
  });
  await page.goto('./#/add/aloha%20oe');
  const trouble = (piece: typeof aloha) =>
    page.getByTestId(nameOf(piece!)).getByTestId('find-trouble');
  await expect(trouble(aloha)).toContainText(
    'OpenEWLD did not give the file to the app. You can fetch it yourself',
  );
  await expect(trouble(aloha).getByRole('link', { name: 'save its file' })).toHaveAttribute(
    'href',
    aloha!.sites[0]![0]!,
  );
  await expect(trouble(second)).toContainText(
    'OpenScore Lieder says that this file is not there any more',
  );
  await expect(trouble(second).getByRole('link', { name: 'its page there' })).toHaveAttribute(
    'href',
    second!.terms.url!,
  );
  await expect(page.getByTestId('folk-tunes')).toContainText('The Session gave the app no answer');
  await expect(page.getByTestId('elsewhere').getByRole('link', { name: 'at IMSLP' })).toBeVisible();
  // It can be asked again, and is.
  const before = asked.filter((url) => url === file).length;
  await page.getByTestId(nameOf(aloha!)).getByRole('button', { name: 'Show its notes' }).click();
  await expect.poll(() => asked.filter((url) => url === file).length).toBe(before + 1);
  expect(await songsKept(page)).toEqual([]);

  // A library that is known to keep its files from web pages is not asked at all: the way round
  // is said at once. (Inside Obsidian it is asked, and its copies after it.)
  await page.goto('./#/add/minute%20waltz');
  const silent = page.getByTestId(nameOf(waltz!)).getByTestId('find-silent');
  await expect(silent).toContainText('Mutopia does not let a web page fetch its files');
  await expect(silent.getByRole('link', { name: 'Save its file' })).toHaveAttribute(
    'href',
    waltz!.sites[0]![0]!,
  );
  await page.waitForTimeout(1200);
  expect(asked.filter((url) => /mutopia/i.test(url))).toEqual([]);
});

test('without the internet the list is still there, and it is said why the notes are not', async ({
  page,
  context,
}) => {
  // (What the tests answer for another site they answer without a network too.)
  let isOffline = false;
  await installWeb(page, (url) => (isOffline ? 'silence' : plenty(url)));
  await openFresh(page);
  // The app is kept on the device once its service worker has taken over.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  isOffline = true;
  await page.goto('./#/add/aloha%20oe');
  const first = page.getByTestId(nameOf(known('aloha oe')[0]!));
  await expect(first).toContainText('Aloha Oe');
  await expect(first.getByTestId('find-trouble')).toHaveText(
    'There is no connection to the internet at the moment.',
  );
  // Back again, a tap is enough.
  await context.setOffline(false);
  isOffline = false;
  await first.getByRole('button', { name: 'Show its notes' }).click();
  await expect(first.getByTestId('find-about')).toContainText('8 bars');
});

test('nobody has it: that is said, and the ways that are left are there', async ({ page }) => {
  await installWeb(page, nothing);
  await page.goto('./#/add/zzyzx%20qqqq');
  await expect(page.getByTestId('nothing-free')).toBeVisible();
  await expect(page.getByTestId('folk-tunes')).toContainText('does not have it');
  await expect(page.getByTestId('at-musescore')).toBeVisible();
  await expect(page.getByTestId('from-paper')).toBeVisible();
});

// ---- a file ------------------------------------------------------------------------------

const give = (page: Page, name: string, contents: string | Uint8Array) =>
  page.getByTestId('song-file').setInputFiles({
    name,
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(contents),
  });

/** Three players: a high one that only accompanies, the tune, and a bass. */
const BAND = `X:1
T:Three of Them
M:4/4
L:1/4
Q:1/4=100
K:C
V:1
V:2
V:3 clef=bass
[V:1] c'4 | c'4 | c'4 | c'4 |]
[V:2] E F G A | G2 E2 | D E F D | C4 |]
[V:3] C,2 G,,2 | C,2 G,,2 | D,2 G,,2 | C,4 |]
`;

test('a file with several instruments asks which one is the tune', async ({ page }) => {
  await installRoom(page);
  await openFresh(page);
  await page.goto('./#/add');
  await give(
    page,
    'three_of_them.mid',
    midi(BAND, { programs: [14, 52, 32], names: ['Bells', 'Singer', 'Bass'] }),
  );
  const offer = page.getByTestId('offer');
  await expect(offer.getByTestId('offer-parts')).toContainText('Which part is the tune?');
  for (const [i, name] of ['Bells', 'Singer', 'Bass'].entries())
    await expect(offer.getByTestId(`part-${i}`)).toContainText(name);
  await expect(offer.getByTestId('part-1')).toContainText('11 notes, C4 to A4');

  // Another one is chosen: it is what the page shows, and what the sentence speaks of.
  await offer.getByTestId('tune-2').check();
  await expect(offer.getByTestId('offer-about')).toContainText('It goes from G2 to D3');
  await offer.getByTestId('tune-1').check();
  await expect(offer.getByTestId('offer-about')).toContainText('It goes from C4 to A4');
  await expect(offer.locator('.offer-page .abcjs-staff')).toHaveCount(1);
  // The bass comes along, and stands under it.
  await offer.getByTestId('comes-2').check();
  await expect(offer.locator('.offer-page .abcjs-staff')).toHaveCount(2);

  // Each part can be heard by itself.
  await offer.getByTestId('hear-0').click();
  await recordStart(page);
  await expect(offer.getByTestId('hear-0')).toHaveText('Stop');
  await expect
    .poll(async () => (await recordedSound(page, [hz(84)])).levels[0])
    .toBeGreaterThan(0.005);
  await offer.getByTestId('hear-0').click();

  await offer.getByTestId('add-practise').click();
  await expect(page.getByRole('heading', { name: 'Three of Them' })).toBeVisible();
  const [song] = await songsKept(page);
  expect(song!.source).toBe('From the file three_of_them.mid');
  const [tune, bass] = [0, 1].map((v) =>
    sounding(readAbc(song!.abc))
      .filter((note) => note.voice === v)
      .map((note) => note.midi),
  );
  expect(tune).toEqual([64, 65, 67, 69, 67, 64, 62, 64, 65, 62, 60]);
  expect(bass).toEqual([48, 43, 48, 43, 50, 43, 48]);
});

test('what one player has on two staves comes along with either of them', async ({ page }) => {
  await openFresh(page);
  await page.goto('./#/add');
  const head = 'X:1\nT:With a Piano\nM:4/4\nL:1/4\n%%score 1 {2 | 3}\nK:C\n';
  const voices = 'V:1 name="Voice"\nV:2 name="Piano"\nV:3 clef=bass\n';
  const notes = '[V:1] C D E F | G4 |]\n[V:2] c e g e | c4 |]\n[V:3] C,4 | C,4 |]\n';
  await give(page, 'with a piano.abc', head + voices + notes);
  const offer = page.getByTestId('offer');
  for (const [i, name] of ['Voice', 'Piano, right hand', 'Piano, left hand'].entries())
    await expect(offer.getByTestId(`part-${i}`)).toContainText(name);
  // The singer comes alone.
  await expect(offer.getByTestId('tune-0')).toBeChecked();
  await expect(offer.getByTestId('comes-1')).not.toBeChecked();
  await expect(offer.getByTestId('comes-2')).not.toBeChecked();
  await expect(offer.locator('.offer-page .abcjs-staff')).toHaveCount(1);
  await offer.getByTestId('tune-1').check();
  await expect(offer.getByTestId('comes-0')).not.toBeChecked();
  await expect(offer.getByTestId('comes-2')).toBeChecked();
  await expect(offer.locator('.offer-page .abcjs-staff')).toHaveCount(2);
  await expect(offer.locator('.offer-page .abcjs-brace')).toHaveCount(1);
  await offer.getByTestId('tune-0').check();
  await expect(offer.getByTestId('comes-2')).not.toBeChecked();
});

test('a file that has no bar lines: they are moved until the strong beats are right', async ({
  page,
}) => {
  await page.goto('./#/add');
  // It begins with one beat before the first full bar, and the file does not say so.
  const abc = EASY.replace('G A B | d2 B |', 'D | G A B | d2 B |').replace('G3 |]', 'G2 |]');
  await give(page, 'some_tune.mid', midi(abc, { pickup: 'unsaid', key: 'unsaid' }));
  const lines = page.getByTestId('offer-lines');
  const places = () =>
    page.getByTestId('offer').evaluate((offer) => {
      const [first] = [...offer.querySelectorAll('.offer-page .abcjs-staff-wrapper')];
      const all = [...first!.querySelectorAll('.abcjs-note, .abcjs-bar')];
      return all
        .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
        .map((el) => (el.classList.contains('abcjs-bar') ? '|' : 'o'))
        .join('')
        .slice(0, 8);
    });
  await expect(lines).toContainText('This kind of file has no bar lines');
  const seen = new Set([await places()]);
  // Wherever Reprise has put the first one, three steps go once around.
  for (let i = 0; i < 3; i += 1) {
    const before = await lines.innerText();
    await page.getByTestId('lines-later').click();
    await expect.poll(() => lines.innerText()).not.toBe(before);
    seen.add(await places());
  }
  expect(seen.size).toBe(3);
  while (!(await lines.innerText()).includes('1 beat before the first full bar'))
    await page.getByTestId('lines-earlier').click();
  await expect.poll(places).toBe('o|ooo|oo');
  // Later is later, and earlier is earlier.
  await page.getByTestId('lines-later').click();
  await expect.poll(places).toBe('oo|ooo|o');
  await page.getByTestId('lines-earlier').click();
  await expect.poll(places).toBe('o|ooo|oo');
  await page.getByTestId('add-practise').click();
  await expect(page.getByTestId('song')).toBeVisible();
  const { bars } = readAbc((await songsKept(page))[0]!.abc);
  expect(bars[0]!.voices[0]).toHaveLength(1);
  expect(bars).toHaveLength(9);
});

test('files of every kind are read, a zip with several gives a choice, and what is no music is refused in words', async ({
  page,
}) => {
  await openFresh(page);
  const sheet = readAbc(EASY);
  for (const [name, contents] of [
    ['one.musicxml', musicXmlOf(sheet)],
    ['one.mxl', mxl(EASY)],
    ['one.mscx', museScoreOf(sheet)],
    ['one.mscz', zipOf({ 'one.mscx': museScoreOf(sheet), 'Thumbnails/thumbnail.png': 'x' })],
    ['one.mid', midi(EASY)],
    ['one.abc', EASY],
    // What it is, is told from what is in it and not from its name.
    ['one.txt', EASY],
  ] as const) {
    await page.goto('./#/add');
    await give(page, name, contents);
    await expect(page.getByTestId('offer-about'), name).toContainText(
      'G major, 3/4, 8 bars, 90 beats a minute.',
    );
    await page.getByTestId('add-later').click();
    await expect(page.getByTestId('added'), name).toBeVisible();
    // Closed again to begin anew: it is the same tune each time, so it is there once.
    await page.reload();
    await expect(page.locator('main[data-testid]:not([data-testid="loading"])')).toBeVisible();
  }
  const all = await songsKept(page);
  expect(all.map((song) => heard(song.abc))).toEqual(all.map(() => heard(EASY)));
  expect(all).toHaveLength(1);

  await page.goto('./#/add');
  await give(
    page,
    'several.zip',
    zipOf({ 'a/first.abc': EASY, 'b/second.mid': midi(HARD), 'read me.html': '<p>hello' }),
  );
  await expect(page.getByTestId('offer')).toContainText('There are 2 pieces in it');
  await page.getByTestId('offer-which').selectOption({ index: 1 });
  await expect(page.getByTestId('offer-about')).toContainText('D♭ major');
  await expect(page.getByTestId('offer-title')).toHaveValue(readAbc(HARD).title);
  await expect(page.getByTestId('add-later')).toHaveClass(/primary/);
  await page.getByTestId('sheet-close').click();
  await expect(page.getByTestId('offer')).toHaveCount(0);

  const says = page.getByTestId('import-message');
  for (const [name, contents, reason] of [
    ['page.pdf', '%PDF-1.7 and so on', /PDF|picture|pages/i],
    ['photo.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]), /picture|photo/i],
    ['empty.mid', '', /empty/],
    ['torn.mid', midi(EASY).slice(0, 60), /cannot be read|no notes/i],
    ['letter.txt', 'Dear reader, there is no music in this.', /./],
  ] as const) {
    await give(page, name, contents);
    await expect(says, name).toHaveClass(/bad/);
    await expect(says, name).toContainText(reason);
    // A mistake of the app would be said to be one. These are not.
    await expect(says, name).not.toContainText('mistake in Reprise');
    await expect(page.getByTestId('offer'), name).toHaveCount(0);
  }
  expect(await songsKept(page)).toHaveLength(1);

  // Where somebody goes looking, the kinds of file are named.
  await expect(page.getByTestId('which-files')).not.toHaveAttribute('open');
  await page.getByTestId('which-files').locator('summary').click();
  for (const kind of ['MusicXML', 'MuseScore', 'MIDI', 'ABC'])
    await expect(page.getByTestId('which-files').getByText(kind, { exact: true })).toBeVisible();

  // A recording has a page of its own, which says what is wrong with this one.
  await give(page, 'song.mp3', Buffer.concat([Buffer.from('ID3'), Buffer.alloc(400)]));
  await expect(page.getByTestId('recording')).toBeVisible();
  await expect(page.getByTestId('take-trouble')).toHaveText(
    'This file holds no sound that can be read here.',
  );
});

test('a song with a flat: the cards ask for B flat, draw it, and name the black keys as the song does', async ({
  page,
}) => {
  await openFresh(page);
  await page.goto('./#/add');
  // F major: the B is flat all through, without a sign of its own on the page.
  await give(
    page,
    'flat.musicxml',
    musicXmlOf(
      readAbc(`X:1
T:Made up with a Flat
M:4/4
L:1/4
Q:1/4=96
K:F
F A B c | B A F2 | c B A F | F4 |]
`),
    ),
  );
  await page.getByTestId('add-practise').click();
  await expect(page.getByTestId('song')).toBeVisible();
  const id = new URL(page.url()).hash.split('/').at(-1)!;
  const flats = page.locator('.notation [data-name="accidentals.flat"]');
  const sharps = page.locator('.notation [data-name="accidentals.sharp"]');

  // The map of what the song needs has the one note once, under its own name.
  await page.goto('./#/skills');
  await expect(page.locator('main [data-field="keys.treble.70-B"]')).toHaveAccessibleName(
    'Find B♭4 on the keys: not met yet',
  );
  await expect(page.locator('main [data-field="keys.treble.70"]')).toHaveCount(0);

  await page.goto('./#/practise/reading.treble.70-B');
  await expect(page.getByTestId('drill')).toContainText('Read B♭4 on the treble staff');
  await expect(page.getByTestId('teach')).toContainText('this note is B flat');
  await expect(flats).toHaveCount(1);
  await page.getByTestId('try-it').click();
  await page.getByTestId('answer-A').click();
  await expect(page.getByTestId('outcome')).toContainText('This is B flat');

  await page.goto('./#/practise/keys.treble.70-B');
  await expect(page.getByTestId('drill')).toContainText('Find B♭4 on the keys');
  await expect(flats).toHaveCount(1);
  await expect(sharps).toHaveCount(0);
  await page.getByTestId('try-it').click();
  // Another black key, which this song would write as G flat.
  await page.getByTestId('key-66').click();
  await expect(page.getByTestId('outcome')).toContainText('The note is B♭4');
  await expect(page.getByTestId('outcome')).toContainText('You played G♭4');

  // In the song itself a wrong black key is named the same way, and the right one is B flat.
  await page.goto(`./#/practise/song.${id}.notes.1-2`);
  const press = async (...keys: number[]) => {
    for (const midi of keys) await page.getByTestId(`key-${midi}`).click();
  };
  await press(65, 69, 68);
  await expect(page.getByTestId('slip')).toContainText('That was A♭4, not B♭4.');
  await press(70, 68);
  await expect(page.getByTestId('slip')).toContainText('That was A♭4, not C5.');
  await press(72, 70, 69, 65);
  await expect(page.getByTestId('outcome')).toBeVisible();
  await page.getByTestId('next').click();
  // What was found out about the note goes to the note as it is written here.
  const tried = (await storedEvents(page)).filter((e) => e.type === 'attempt');
  expect(new Set(tried.map((e) => e.data.skill))).toEqual(
    new Set(['reading.treble.70-B', 'keys.treble.70-B', 'keys.treble.72', `song.${id}.notes.1-2`]),
  );
});

test('a file is dropped anywhere on the page', async ({ page }) => {
  await page.goto('./#/add');
  await expect(page.getByTestId('add')).toBeVisible();
  const files = await page.evaluateHandle((abc) => {
    const data = new DataTransfer();
    data.items.add(new File([abc], 'dropped.abc'));
    return data;
  }, EASY);
  const where = page.getByTestId('which-song');
  await where.dispatchEvent('dragover', { dataTransfer: files });
  await expect(page.getByTestId('add')).toHaveClass(/is-over/);
  await where.dispatchEvent('drop', { dataTransfer: files });
  await expect(page.getByTestId('offer-about')).toContainText('G major, 3/4, 8 bars');
  await expect(page.getByTestId('add')).not.toHaveClass(/is-over/);
});

// ---- a song that is there -----------------------------------------------------------------

test('a long piece shows its beginning, and all of it when it is asked for', async ({ page }) => {
  await page.goto('./#/add');
  const steps = ['C D E F', 'G A B c', 'B A G F', 'E D C2', 'E F G2', 'A B c2', 'd c B A', 'G4'];
  const bars = Array.from({ length: 72 }, (_, i) => `${steps[(i * 5 + (i >> 3)) % 8]}`);
  await give(page, 'long.abc', `X:1\nT:Long One\nM:4/4\nL:1/4\nK:C\n${bars.join(' | ')} |]\n`);
  await expect(page.getByTestId('offer-more')).toHaveText('Show more of its 72 bars');
  const drawn = page.locator('.offer-page .abcjs-note');
  const some = await drawn.count();
  await page.getByTestId('offer-more').click();
  await expect.poll(() => drawn.count()).toBeGreaterThan(3 * some);
  await page.getByTestId('add-practise').click();

  await expect(page.getByTestId('song')).toBeVisible();
  const notes = page.locator('.notation .abcjs-note');
  await expect(notes.first()).toBeVisible();
  const few = await notes.count();
  const parts = page.locator('table.parts tbody tr');
  await expect(parts).toHaveCount(8);
  await page.getByTestId('all-parts').click();
  expect(await parts.count()).toBeGreaterThan(20);
  await expect(page.getByTestId('all-parts')).toHaveCount(0);
  await expect(page.getByTestId('show-all')).toHaveText('Show all 72 bars');
  await page.getByTestId('show-all').click();
  await expect.poll(() => notes.count()).toBeGreaterThan(4 * few);
  await expect(page.getByTestId('show-all')).toHaveCount(0);
});

test('a song is laid aside for later, taken out, and put back as it was', async ({ page }) => {
  await openFresh(page);
  const file = test.info().outputPath('mine.abc');
  writeFileSync(file, EASY);
  await page.goto('./#/add');
  await page.getByTestId('song-file').setInputFiles(file);
  await page.getByTestId('add-practise').click();
  await expect(page.getByTestId('session-song')).toBeVisible();
  // It is what the next session is about.
  await page.goto('./');
  await expect(page.getByTestId('due-line')).toContainText('A Made-up Tune');

  await page.goto('./#/song/a-made-up-tune');
  await page.getByTestId('keep-for-later').click();
  await expect(page.getByTestId('waits')).toBeVisible();
  await expect(page.getByTestId('keep-for-later')).toHaveCount(0);
  await page.goto('./');
  await expect(page.getByTestId('home')).toBeVisible();
  await expect(page.getByTestId('due-line')).not.toContainText('A Made-up Tune');

  const before = await songsKept(page);
  await page.goto('./#/song/a-made-up-tune');
  await page.getByTestId('remove-song').click();
  await page.getByTestId('confirm-remove').click();
  await expect(page.getByTestId('removed')).toContainText('“A Made-up Tune” is removed.');
  await expect(page.getByTestId('song-a-made-up-tune')).toHaveCount(0);
  await page.getByTestId('put-back').click();
  await expect(page.getByTestId('goals')).toContainText('A Made-up Tune');
  await expect(page.getByTestId('removed')).toHaveCount(0);
  expect(await songsKept(page)).toEqual(before);
});
