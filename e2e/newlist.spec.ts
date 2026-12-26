import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { factsOf } from '../src/engine/songs/freshlist';
import { choose, installClock, offTheSide, openFresh, squeezed, travelDays, wear } from './helpers';
import {
  installWeb,
  isForTheList,
  LATER,
  laterList,
  LIST_HOME,
  NEW_PIECE,
  NEW_SONG,
  nothing,
  plenty,
  stampOf,
  withList,
  type Answer,
  type Question,
} from './web';

// The list of free pieces renews itself. The app is built with one, and a
// newer one may lie where its code is kept: a daily job puts it there. The app
// looks for it when "Add a song" is opened, once a day at most, and when the
// button under the search box is pressed. It takes only the very list that the
// line beside it names. Whatever else comes, the list on the device stays.

const OWN = factsOf(readFileSync('src/content/catalogue.txt', 'utf8'));

/** The two files that the daily job puts on its branch. */
const STAMP = `${LIST_HOME}/catalogue-1.stamp`;
const LIST = `${LIST_HOME}/catalogue-1.txt`;

/** What the line under the search box says of a list. (The test browser writes days as Americans do.) */
const factsLine = (pieces: number, made: string) =>
  `The list on this device has ${pieces.toLocaleString('en-US')} free pieces, as their libraries stood on ${new Date(
    made.length === 10 ? `${made}T00:00:00Z` : made,
  ).toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })}.`;

const forTheList = (asked: readonly string[]) => asked.filter(isForTheList);

/** Opens "Add a song" from the first page, as a learner does. */
async function openAdd(page: Page): Promise<void> {
  await page.goto('./#/');
  await expect(page.getByTestId('home')).toBeVisible();
  await page.goto('./#/add');
  await expect(page.getByTestId('list-line')).toBeVisible();
}

/** Looks a piece up by its name and waits until the free pieces have been gone through for these very words. */
async function lookUp(page: Page, words: string): Promise<void> {
  await page.getByTestId('which-song').fill(words);
  await page.getByTestId('search').click();
  await expect(page.getByTestId('results')).toHaveAttribute('data-for', words);
  await expect(page.getByTestId('free-pieces').or(page.getByTestId('nothing-free'))).toBeVisible();
}

/** What the store of fetched lists holds, by the names of its rows. */
const keptRows = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const open = indexedDB.open('reprise-lists-v1');
        open.onerror = () => reject(new Error('The store cannot be opened.'));
        open.onsuccess = () => {
          const all = open.result.transaction('rows').objectStore('rows').getAllKeys();
          all.onsuccess = () => {
            open.result.close();
            resolve(all.result.map(String));
          };
        };
      }),
  );

test('the page says how many pieces its list has and of which day, and opening it asks one address only', async ({
  page,
}) => {
  const questions: Question[] = [];
  const asked = await installWeb(page, (url, question) => {
    questions.push(question);
    return nothing(url);
  });
  await openFresh(page);
  // Not before "Add a song" is opened: not when the app opens, and not a while after.
  await page.goto('./#/songs');
  await expect(page.getByTestId('songs')).toBeVisible();
  await page.waitForTimeout(2500);
  expect(asked).toEqual([]);

  await openAdd(page);
  await expect(page.getByTestId('list-line')).toHaveAttribute('data-made', OWN.made);
  await expect(page.getByTestId('list-facts')).toHaveText(factsLine(OWN.pieces, OWN.made));
  await expect(page.getByTestId('list-look')).toHaveText('Look for new ones');
  // The line that names the list, and nothing else: the list itself only when that line names a newer one.
  await expect.poll(() => asked).toEqual([STAMP]);
  // Unasked, "nothing new" is not worth a word.
  await page.waitForTimeout(700);
  await expect(page.getByTestId('list-said')).toHaveCount(0);
  expect(asked).toEqual([STAMP]);
  // An address is read, and nothing is sent with it: no word of the learner's, and not the address of this page.
  expect(questions).toHaveLength(1);
  const [{ method, body, headers }] = questions as [Question];
  expect(method).toBe('GET');
  expect(body).toBe('');
  for (const told of ['cookie', 'authorization', 'referer']) expect(headers[told]).toBeUndefined();
  // Nothing was fetched, so nothing is kept but the hour of the look.
  expect(await keptRows(page)).toEqual(['looked']);
});

test('a newer list is fetched, its new pieces are named and found, and it stays when no site answers', async ({
  page,
}) => {
  const later = laterList();
  let web: (url: string) => Answer = withList(later, stampOf(later), plenty);
  const asked = await installWeb(page, (url) => web(url));
  await openFresh(page);
  await openAdd(page);

  const said = page.getByTestId('list-said');
  await expect(said).toHaveAttribute('data-found', 'newer');
  await expect(said).toContainText('2 new pieces have come:');
  await expect(said.getByTestId('list-new')).toHaveText([
    'Lied von Niemand (N. Niemand)',
    'A Waltz That Nobody Wrote (N. Nobody)',
  ]);
  await expect(page.getByTestId('list-line')).toHaveAttribute('data-made', LATER);
  await expect(page.getByTestId('list-facts')).toHaveText(factsLine(OWN.pieces + 2, LATER));
  expect(asked).toEqual([STAMP, LIST]);
  expect((await keptRows(page)).sort()).toEqual(['catalogue', 'looked']);

  // One press looks a new piece up: it is found, and its notes come from its library.
  await said.getByTestId('list-new').first().click();
  await expect(page.getByTestId('which-song')).toHaveValue('Lied von Niemand');
  const first = page.locator('.find').first();
  await expect(first.getByTestId('look')).toHaveText('Lied von Niemand');
  await expect(first).toContainText('N. Niemand');
  await expect(first.locator('.find-notes svg')).toBeVisible();
  expect(
    asked.filter((url) => url.endsWith('/Niemand,_N/_/Lied_von_Niemand/lc9900001.mxl')),
  ).toHaveLength(1);

  // The page is closed and opened again, and no site answers any more.
  web = () => 'silence';
  await page.goto('./#/');
  await expect(page.getByTestId('home')).toBeVisible();
  const before = asked.length;
  await page.reload();
  await openAdd(page);
  await expect(page.getByTestId('list-facts')).toHaveText(factsLine(OWN.pieces + 2, LATER));
  await lookUp(page, 'a waltz that nobody wrote');
  await expect(page.locator('.find').first().getByTestId('look')).toHaveText(
    'A Waltz That Nobody Wrote',
  );
  // It has looked today: nobody is asked for the list a second time.
  expect(forTheList(asked.slice(before))).toEqual([]);
  // Asked, it looks, and says what it found.
  await page.getByTestId('list-look').click();
  await expect(said).toHaveAttribute('data-found', 'no answer');
  await expect(said).toHaveText('The list could not be reached, so it stays as it is.');
  await expect(page.getByTestId('list-facts')).toHaveText(factsLine(OWN.pieces + 2, LATER));
});

test('it looks by itself once a day, and whenever the button is pressed', async ({ page }) => {
  await installClock(page);
  const later = laterList();
  let web: (url: string) => Answer = nothing;
  const asked = await installWeb(page, (url) => web(url));
  await openFresh(page);
  await openAdd(page);
  await expect.poll(() => forTheList(asked)).toEqual([STAMP]);

  // The same day, a second and a third time: nobody is asked.
  for (let again = 0; again < 2; again += 1) {
    await openAdd(page);
    await page.waitForTimeout(700);
  }
  expect(forTheList(asked)).toEqual([STAMP]);

  // The button asks whenever it is pressed, and says what it found.
  const said = page.getByTestId('list-said');
  await page.getByTestId('list-look').click();
  await expect(said).toHaveAttribute('data-found', 'nothing');
  await expect(said).toHaveText('Nothing new: this is the newest list.');
  expect(forTheList(asked)).toEqual([STAMP, STAMP]);

  // Twenty-three hours after that it does not look by itself. A day after, it does, and finds what has come since.
  web = withList(later, stampOf(later), nothing);
  await page.goto('./#/');
  await travelDays(page, 23 / 24);
  await openAdd(page);
  await page.waitForTimeout(700);
  expect(forTheList(asked)).toEqual([STAMP, STAMP]);
  await page.goto('./#/');
  await travelDays(page, 1.01);
  await openAdd(page);
  await expect(said).toHaveAttribute('data-found', 'newer');
  expect(forTheList(asked)).toEqual([STAMP, STAMP, STAMP, LIST]);

  // A list that is no newer than the one on the device is not fetched.
  await page.getByTestId('list-look').click();
  await expect(said).toHaveAttribute('data-found', 'nothing');
  expect(forTheList(asked)).toEqual([STAMP, STAMP, STAMP, LIST, STAMP]);
});

/** A browser's store of lists that fails: one that is full takes nothing in, one that is shut cannot even be opened. */
const BROKEN = {
  'takes nothing in': () => {
    for (const way of ['put', 'add'] as const) {
      const real = IDBObjectStore.prototype[way];
      IDBObjectStore.prototype[way] = function (this: IDBObjectStore, ...given) {
        if (this.transaction.db.name === 'reprise-lists-v1')
          throw new DOMException('The store is full.', 'QuotaExceededError');
        return real.apply(this, given);
      };
    }
  },
  'cannot be opened': () => {
    const real = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (this: IDBFactory, name: string, version?: number) {
      if (name === 'reprise-lists-v1')
        throw new DOMException('The store is shut.', 'SecurityError');
      return real.call(this, name, version);
    };
  },
};

for (const [how, breakIt] of Object.entries(BROKEN)) {
  test(`where the browser’s store ${how}, a newer list serves until the page is closed, and is fetched again the next time`, async ({
    page,
  }) => {
    await page.addInitScript(breakIt);
    const later = laterList();
    const asked = await installWeb(page, withList(later, stampOf(later), plenty));
    await openFresh(page);
    await openAdd(page);
    const said = page.getByTestId('list-said');
    await expect(said).toHaveAttribute('data-found', 'newer');
    await expect(page.getByTestId('list-facts')).toHaveText(factsLine(OWN.pieces + 2, LATER));
    // It is the list for as long as the page is open, and the app does not ask on every opening for want of a place to write down that it has.
    await lookUp(page, 'lied von niemand');
    await expect(page.locator('.find').first().getByTestId('look')).toHaveText('Lied von Niemand');
    await openAdd(page);
    await expect(page.getByTestId('list-facts')).toHaveText(factsLine(OWN.pieces + 2, LATER));
    await page.waitForTimeout(700);
    expect(forTheList(asked)).toEqual([STAMP, LIST]);

    // Opened anew, the page has the list it was built with, and fetches the newer one again.
    await page.goto('./#/');
    await expect(page.getByTestId('home')).toBeVisible();
    await page.reload();
    await openAdd(page);
    await expect(said).toHaveAttribute('data-found', 'newer');
    await expect(page.getByTestId('list-facts')).toHaveText(factsLine(OWN.pieces + 2, LATER));
    expect(forTheList(asked)).toEqual([STAMP, LIST, STAMP, LIST]);
  });
}

test('a newer list in which no piece is new is taken without a word, and with one when it was asked for', async ({
  page,
}) => {
  // (A library often changes without gaining a piece: a mended note, a page about itself.)
  const same = laterList(LATER, [], []);
  const sameAgain = laterList('2031-04-02T04:23:00Z', [], []);
  let web: (url: string) => Answer = withList(same);
  const asked = await installWeb(page, (url) => web(url));
  await openFresh(page);
  await openAdd(page);
  await expect(page.getByTestId('list-line')).toHaveAttribute('data-made', LATER);
  await expect(page.getByTestId('list-facts')).toHaveText(factsLine(OWN.pieces, LATER));
  expect(asked).toEqual([STAMP, LIST]);
  await page.waitForTimeout(500);
  const said = page.getByTestId('list-said');
  await expect(said).toHaveCount(0);

  web = withList(sameAgain);
  await page.getByTestId('list-look').click();
  await expect(said).toHaveAttribute('data-found', 'newer');
  await expect(said).toHaveText('A newer list has come. No piece in it is new.');
  await expect(said.getByTestId('list-new')).toHaveCount(0);
  await expect(page.getByTestId('list-facts')).toHaveText(
    factsLine(OWN.pieces, '2031-04-02T04:23:00Z'),
  );
});

test.describe('far to the west of where the list was made', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test('the day of a list is the day the list names, wherever it is read', async ({ page }) => {
    // Made at 04:23 in the morning by the clock the list keeps, which is the evening before in California.
    const later = laterList();
    await installWeb(page, withList(later));
    await openFresh(page);
    expect(await page.evaluate((made) => new Date(made).getDate(), LATER)).toBe(28);
    await openAdd(page);
    await expect(page.getByTestId('list-line')).toHaveAttribute('data-made', LATER);
    await expect(page.getByTestId('list-facts')).toHaveText(factsLine(OWN.pieces + 2, LATER));
    await expect(page.getByTestId('list-facts')).toContainText('March 1, 2031');
  });
});

/** A list with every third piece gone, and its last line put right. */
function thinned(list: string): string {
  const lines = list.trimEnd().split('\n').slice(0, -1);
  let seen = 0;
  const left = lines.filter((line) => line.startsWith('@') || (seen += 1) % 3 !== 0);
  const pieces = left.filter((line) => !line.startsWith('@')).length;
  return `${left.join('\n')}\n@end ${pieces}\n`;
}

const GOOD = laterList();
const elsewhere = GOOD.replace(
  NEW_SONG,
  NEW_SONG.replace('Niemand,_N/_/Lied_von_Niemand', '../../../Elsewhere/Lied_von_Niemand'),
);
const marked = GOOD.replace(NEW_PIECE, NEW_PIECE.replace('\tA Typist\t', '\tA Typist\u202e\t'));
/** What may come in place of the list. None of it is taken. */
const NOT_THE_LIST: Record<string, (url: string) => Answer> = {
  'a list of which one letter was changed after its line was written': withList(
    GOOD.replace('Lied von Niemand', 'Lied von Niemanx'),
    stampOf(GOOD),
  ),
  'half a list': withList(GOOD.slice(0, GOOD.length >> 1), stampOf(GOOD)),
  'a page that asks to sign in': (url) =>
    isForTheList(url) ? '<html>Sign in to this network first</html>' : nothing(url),
  'a line that names a list of another shape': withList(
    GOOD,
    stampOf(GOOD).replace('reprise-list 1 ', 'reprise-list 2 '),
  ),
  'a list that has lost a third of its pieces, with a line that fits it': withList(thinned(GOOD)),
  'a list in which the place of a piece leads out of its library, with a line that fits it':
    withList(elsewhere),
  'a list with a sign in it that turns the writing round, with a line that fits it':
    withList(marked),
};

for (const [what, web] of Object.entries(NOT_THE_LIST)) {
  test(`${what} is not taken, and the page says so when asked`, async ({ page }) => {
    const asked = await installWeb(page, web);
    await openFresh(page);
    await openAdd(page);
    await expect.poll(() => forTheList(asked).length).toBeGreaterThan(0);
    // Unasked, it says nothing of it.
    await page.waitForTimeout(700);
    const said = page.getByTestId('list-said');
    await expect(said).toHaveCount(0);

    await page.getByTestId('list-look').click();
    await expect(said).toHaveAttribute('data-found', 'no list');
    await expect(said).toHaveText('What came was not the list, so it stays as it is.');
    await expect(page.getByTestId('list-line')).toHaveAttribute('data-made', OWN.made);
    await expect(page.getByTestId('list-facts')).toHaveText(factsLine(OWN.pieces, OWN.made));
    // Nothing of it is kept, and nothing of it is found.
    expect(await keptRows(page)).toEqual(['looked']);
    await lookUp(page, 'lied von niemand');
    await expect(page.locator('.find', { hasText: 'Niemand' })).toHaveCount(0);
    await lookUp(page, 'a waltz that nobody wrote');
    await expect(page.locator('.find', { hasText: 'Nobody' })).toHaveCount(0);
    // It looks again within the hour, not only tomorrow: a server may still hand out yesterday's.
    const at = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const open = indexedDB.open('reprise-lists-v1');
          open.onsuccess = () => {
            const row = open.result.transaction('rows').objectStore('rows').get('looked');
            row.onsuccess = () => {
              open.result.close();
              resolve(Date.now() - (row.result as { value: number }).value);
            };
          };
        }),
    );
    expect(at).toBeGreaterThan(22.9 * 3_600_000);
    expect(at).toBeLessThan(23.1 * 3_600_000);
  });
}

test('with no connection the list stays, the page says why, and the next opening looks again', async ({
  page,
}) => {
  const later = laterList();
  let web: (url: string) => Answer = () => 'silence';
  const asked = await installWeb(page, (url) => web(url));
  await openFresh(page);
  await openAdd(page);
  await expect.poll(() => forTheList(asked)).toEqual([STAMP]);
  await page.waitForTimeout(700);
  const said = page.getByTestId('list-said');
  await expect(said).toHaveCount(0);

  await page.context().setOffline(true);
  await page.getByTestId('list-look').click();
  await expect(said).toHaveAttribute('data-found', 'no answer');
  await expect(said).toHaveText('There is no connection, so the list stays as it is.');
  await expect(page.getByTestId('list-look')).toBeEnabled();
  await page.context().setOffline(false);

  // A site that lets no web page read its answer looks the same to a page as one that is not there.
  web = () => 'not for web pages';
  await page.getByTestId('list-look').click();
  await expect(said).toHaveText('The list could not be reached, so it stays as it is.');
  await expect(page.getByTestId('list-facts')).toHaveText(factsLine(OWN.pieces, OWN.made));

  // Nothing was written down as looked for: the next opening asks again, the same day.
  web = withList(later, stampOf(later), nothing);
  await openAdd(page);
  await expect(said).toHaveAttribute('data-found', 'newer');
  await expect(page.getByTestId('list-facts')).toHaveText(factsLine(OWN.pieces + 2, LATER));
});

test('a list that was fetched while the page showed what was found is searched from then on', async ({
  page,
}) => {
  const later = laterList();
  let web: (url: string) => Answer = nothing;
  await installWeb(page, (url) => web(url));
  await openFresh(page);
  await openAdd(page);
  await lookUp(page, 'lied von niemand');
  await expect(page.locator('.find', { hasText: 'N. Niemand' })).toHaveCount(0);

  // The newer list comes while the words still stand in the box: what was looked for is looked for again.
  web = withList(later, stampOf(later), plenty);
  await page.getByTestId('list-look').click();
  await expect(page.getByTestId('list-said')).toHaveAttribute('data-found', 'newer');
  await expect(page.locator('.find').first().getByTestId('look')).toHaveText('Lied von Niemand');
});

/** Eight pieces more, with names as long as they come. */
const MANY = Array.from({ length: 8 }, (_, nth) =>
  NEW_PIECE.replace(
    'A Waltz That Nobody Wrote',
    `Variations on a Waltz That Nobody Ever Wrote, Book ${nth + 1}`,
  )
    .replace('N. Nobody', 'N. N. Nobody-Niemand')
    .replace('NobodyN/waltz-nobody\t9901', `NobodyN/waltz-nobody-${nth + 1}\t99${10 + nth}`),
);

for (const [look, textSize, width] of [
  ['nocturne', 140, 320],
  ['charcoal', 100, 390],
  ['folio', 100, 700],
  ['nocturne', 100, 1500],
] as const) {
  test(`eight new pieces are named on a screen of ${width} px in the ${look} look with letters at ${textSize} % without a word pressed or cut`, async ({
    page,
  }) => {
    const later = laterList(LATER, [], MANY);
    let web: (url: string) => Answer = nothing;
    await installWeb(page, (url) => web(url));
    await page.setViewportSize({ width, height: 800 });
    await openFresh(page);
    await wear(page, look);
    await choose(page, { textSize });
    await openAdd(page);
    // Letters that are not the app's own can be much wider on another device than the ones here.
    if (width === 320) await page.addStyleTag({ content: '* { letter-spacing: 0.08em }' });
    const amiss = async () => [...(await offTheSide(page)), ...(await squeezed(page))];

    const said = page.getByTestId('list-said');
    for (const [answer, found] of [
      [nothing, 'nothing'],
      [() => 'silence' as const, 'no answer'],
      [() => 'not the list', 'no list'],
      [withList(later, stampOf(later), nothing), 'newer'],
    ] as const) {
      web = answer;
      await page.getByTestId('list-look').click();
      await expect(said).toHaveAttribute('data-found', found);
      await page.evaluate(() => document.fonts.ready);
      expect(await amiss(), found).toEqual([]);
    }
    // Six are named, and the rest are counted.
    await expect(said).toContainText('8 new pieces have come:');
    await expect(said.getByTestId('list-new')).toHaveCount(6);
    await expect(said).toContainText('and 2 more.');
    // The line stays inside its card, and so does every name in it.
    const card = (await page.locator('.card', { has: said }).boundingBox())!;
    for (const name of await said.getByTestId('list-new').all()) {
      const box = (await name.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(card.x);
      expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width + 0.5);
    }
  });
}
