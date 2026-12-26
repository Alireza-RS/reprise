import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { readSongFile } from '../src/engine/files/read';
import { readAbc } from '../src/engine/score/abc';
import { sounding } from '../src/engine/score/sheet';
import { fromSlice, sliceOf } from '../src/engine/songs/pack';
import { bowedOrBlown, installEar, sounded } from './ear';
import { loudest, struckIn } from './hearing';
import { openFresh, storedDocs } from './helpers';
import { installRoom, recordedSamples, recordStart } from './room';
import { installWeb, isFolk, isPrinted } from './web';

// The free pieces that come with the app. The library they are from lets no
// other web page read its files, so without them a learner finds a famous piece
// and cannot hear it, or hears another one that has the same name.

/** A tune for a singer over a piano for two hands. */
const SONG = `X:1
T:Made up
%%score 1 {2 | 3}
M:4/4
L:1/4
Q:1/4=100
K:C
V:1 name="Voice"
V:2 name="Piano"
V:3 clef=bass
[V:1] c d e c | e d c2 | c d e c | e d c2 |]
[V:2] [EG]4 | [FG]4 | [EG]4 | [EG]4 |]
[V:3] C,,2 G,,2 | G,,2 G,,2 | C,,2 G,,2 | C,,4 |]
`;

const refuses = (url: string) => (/mutopia/i.test(url) ? 'not for web pages' : 'silence');

test("whoever looks for Clair de lune hears Debussy's, whatever its library says", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await installRoom(page, { gain: 0 });
  const asked = await installWeb(page, refuses);
  await openFresh(page);
  await page.goto('./#/add');
  // (With a slip that is easily made.)
  await page.getByTestId('which-song').fill('claude de lune');
  await page.getByTestId('search').click();
  const first = page.locator('.find').first();
  await expect(first.getByTestId('look')).toHaveText('Suite Bergamasque: Clair de Lune');
  await expect(first).toContainText('C. Debussy');
  await expect(first.locator('.find-notes svg')).toBeVisible();
  const button = first.getByTestId('find-hear');
  // Once for nothing: a recorder can only be put on something that sounds.
  await button.click();
  await expect(button).toHaveText('Stop');
  await button.click();
  await page.waitForTimeout(2600);
  await recordStart(page);
  await button.click();
  await page.waitForTimeout(17_000);
  const recording = await recordedSamples(page);
  await expect(button).toHaveText('Stop');
  await button.click();

  const data = await fromSlice(
    new Uint8Array(readFileSync(`dist/pieces/${sliceOf('1778')}`)),
    '1778',
  );
  const got = await readSongFile(data!, '');
  if (got.kind !== 'songs') throw new Error('no song');
  const { sheet } = got.songs[0]!;
  // 44 beats a minute of three eighths each.
  const pace = 60 / 66;
  expect(sheet.tempo).toBe(44);
  const { moments, struck } = struckIn(recording, sounding(sheet), pace, { until: 17, rings: 9 });
  expect(moments).toBeGreaterThan(15);
  expect(struck).toBeGreaterThan(5);
  expect(loudest(recording)).toBeLessThan(0.98);
  // Nobody had to be asked for it.
  expect(asked.filter((url) => /mutopia/i.test(url) && /clair/i.test(url))).toEqual([]);

  // It can be kept, and says whom it is from.
  await first.getByTestId('find-add').click();
  await page.getByTestId('open-added').click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Clair de Lune');
  await expect(page.locator('body')).toContainText('Mutopia');
});

test('a song is heard with its piano, though the page to be learned has only the tune', async ({
  page,
}) => {
  await installRoom(page, { gain: 0 });
  await installEar(page);
  await installWeb(page, (url) => (isPrinted(url) || isFolk(url) ? 'silence' : SONG));
  await openFresh(page);
  await page.goto('./#/add');
  await page.getByTestId('which-song').fill('clair de lune jaëll');
  await page.getByTestId('search').click();
  const first = page.locator('.find').first();
  await expect(first).toContainText('Voice and piano');
  await first.getByTestId('find-hear').click();
  await page.waitForTimeout(3500);
  await first.getByTestId('find-hear').click();
  const heard = await sounded(page);
  // The right hand and the left are the piano's.
  const keys = new Set(heard.tones.map(({ midi }) => midi));
  for (const key of [64, 67, 36, 43]) expect(keys, `${key}`).toContain(key);
  // What is sung is played by a bowed string, which stands in for the singer.
  const sung = bowedOrBlown(heard);
  for (const key of [72, 76])
    expect(
      sung.map(({ midi }) => midi),
      `${key}`,
    ).toContain(key);
  expect(new Set(sung.map(({ by }) => by))).toEqual(new Set(['violin']));
  // One who opens the file hears it whole as well. What is kept is the tune.
  await first.getByTestId('find-add').click();
  await expect(first.getByTestId('added')).toBeVisible();
  const [kept] = await storedDocs(page, 'song');
  expect(readAbc((kept!.data as { abc: string }).abc).voices).toHaveLength(1);
});

test('of two that fit as well the one that can be heard here comes first', async ({ page }) => {
  await installWeb(page, refuses);
  await openFresh(page);
  await page.goto('./#/add');
  for (const words of ['moonlight sonata', 'greensleeves']) {
    await page.getByTestId('which-song').fill(words);
    await page.getByTestId('search').click();
    const first = page.locator('.find').first();
    await expect(first.getByTestId('find-hear')).toBeVisible();
    // (The sonata lies in the folder of those that are to be shared alike.)
    await expect(first.locator('.find-notes svg')).toBeVisible();
  }
});

test('a piece that does not come with the app says how it can still be had', async ({ page }) => {
  const asked = await installWeb(page, refuses);
  await openFresh(page);
  await page.goto('./#/add');
  await page.getByTestId('which-song').fill('pictures at an exhibition mussorgsky');
  await page.getByTestId('search').click();
  const first = page.locator('.find').first();
  await expect(first.getByTestId('look')).toContainText('Pictures at an Exhibition');
  // It is said at once, and the library is not asked for what it will not give.
  const silent = first.getByTestId('find-silent');
  await expect(silent).toContainText('Mutopia does not let a web page fetch its files');
  await expect(silent).toContainText('inside Obsidian');
  await expect(silent.getByRole('link', { name: 'Save its file' })).toHaveAttribute(
    'href',
    /^https:\/\/www\.mutopiaproject\.org\/ftp\/MussorgskyM\/\S+(\.mid|-mids\.zip)$/,
  );
  await expect(first.getByTestId('find-hear')).toHaveCount(0);
  await expect(first.getByTestId('find-add')).toHaveCount(0);
  await page.waitForTimeout(1200);
  await expect(first.getByTestId('find-trouble')).toHaveCount(0);
  expect(asked.filter((url) => /mutopia/i.test(url))).toEqual([]);
});

test.describe('while the page itself cannot give it', () => {
  test.use({ serviceWorkers: 'block' });

  test('a duo for guitars waits for the guitar, and says so when a piano has to stand in', async ({
    page,
  }) => {
    let bring = () => {};
    const brought = new Promise<void>((done) => (bring = done));
    let isLost = true;
    await page.route(/\/guitar-\w+\.mp3$/, async (route) => {
      if (isLost) return route.abort();
      await brought;
      return route.continue();
    });
    await installEar(page);
    await installWeb(page, refuses);
    await openFresh(page);
    await page.goto('./#/add');
    await page.getByTestId('which-song').fill('für elise');
    await page.getByTestId('search').click();
    const duo = page.locator('.find').filter({ hasText: '2 Guitars' }).first();
    const line = page.getByTestId('sounds-line');
    await duo.getByTestId('find-hear').click();
    await expect(line).toHaveText(
      'The piano stands in for the guitar: the recordings could not be fetched.',
    );
    await page.getByTestId('now-stop').click();
    await expect(line).toHaveCount(0);

    isLost = false;
    await sounded(page);
    await duo.getByTestId('find-hear').click();
    await expect(line).toHaveText('Fetching the guitar.');
    await page.waitForTimeout(500);
    expect((await sounded(page)).strokes).toEqual([]);
    bring();
    await expect(line).toHaveCount(0);
    await page.waitForTimeout(1500);
    const heard = await sounded(page);
    expect(heard.tones).toEqual([]);
    expect(new Set(bowedOrBlown(heard).map(({ by }) => by))).toEqual(new Set(['guitar']));
  });

  test('a piece that comes with the app is asked for at its library', async ({ page }) => {
    const data = await fromSlice(
      new Uint8Array(readFileSync(`dist/pieces/${sliceOf('37')}`)),
      '37',
    );
    const asked = await installWeb(page, (url) => (/mutopia/i.test(url) ? data! : 'silence'));
    await page.route(/\/pieces\/\d+\.bin/, (route) => route.abort());
    await openFresh(page);
    await page.goto('./#/add');
    await page.getByTestId('which-song').fill('gymnopedie');
    await page.getByTestId('search').click();
    await expect(page.locator('.find').first().locator('.find-notes svg')).toBeVisible();
    expect(asked.some((url) => /gymnopedie_1\.mid/.test(url))).toBe(true);
  });
});
