import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { readSongFile } from '../src/engine/files/read';
import { readAbc } from '../src/engine/score/abc';
import { sounding } from '../src/engine/score/sheet';
import { fromSlice, sliceOf } from '../src/engine/songs/pack';
import { bowedOrBlown, installEar, sounded, sungAlone } from './ear';
import { loudest, struckIn } from './hearing';
import { openFresh, storedDocs, withDocs } from './helpers';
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
  // The line of one singer is sung by one person, a note for every quarter, and by no choir.
  expect(bowedOrBlown(heard)).toEqual([]);
  expect(heard.rounds).toEqual([]);
  const sung = sungAlone(heard);
  expect(sung.length).toBeGreaterThan(4);
  sung.slice(1, 4).forEach(({ at, lasts }, i) => {
    expect(at - sung[i]!.at).toBeCloseTo(0.6, 1);
    expect(lasts).toBeGreaterThan(0.6);
  });
  // One who opens the file hears it whole as well. What is kept is the tune.
  await first.getByTestId('find-add').click();
  await expect(first.getByTestId('added')).toBeVisible();
  const [kept] = await storedDocs(page, 'song');
  expect(readAbc((kept!.data as { abc: string }).abc).voices).toHaveLength(1);
});

test('a song from before the app read its piece better gets the better notes, once', async ({
  page,
}) => {
  await installWeb(page, refuses);
  await openFresh(page);
  const add = async () => {
    await page.goto(`./#/add/${encodeURIComponent('clair de lune debussy')}`);
    const first = page.locator('.find').first();
    await first.getByTestId('find-add').click();
    return first.getByTestId('added');
  };
  await expect(await add()).toContainText('It is in your songs now');
  const kept = async () => (await storedDocs(page, 'song')).map(({ data }) => data as Song);
  type Song = { id: string; abc: string; reading?: number };
  const [now] = (await kept()) as [Song];
  /** The song as an earlier version of the app had stored it: one note is another. */
  const asBefore = async () => {
    const { reading: _reading, ...rest } = now;
    const abc = now.abc.replace(/[a-g](?=[^a-gA-G]*$)/, (note) => (note === 'a' ? 'b' : 'a'));
    expect(abc).not.toBe(now.abc);
    await withDocs(page, [{ kind: 'song', id: now.id, data: { ...rest, abc } }]);
    await page.reload();
  };

  // Its own page offers it, and one press is all.
  await asBefore();
  await page.goto(`./#/song/${now.id}`);
  await expect(page.getByTestId('newer')).toContainText('read the free pieces better');
  await page.getByTestId('read-again').click();
  await expect(page.getByTestId('newer-done')).toContainText('It has the notes as they are read');
  expect(await kept()).toMatchObject([{ id: now.id, abc: now.abc }]);
  await page.reload();
  await expect(page.getByTestId('song')).toBeVisible();
  await expect(page.getByTestId('newer')).toHaveCount(0);

  // So does adding it once more, which used to change nothing, or to put a second song beside it.
  await asBefore();
  const added = await add();
  await expect(added).toContainText('You have it in your songs already');
  await expect(added).toContainText('it has the new notes now');
  expect(await kept()).toMatchObject([{ id: now.id, abc: now.abc }]);
});

test('a piece that does not come with the app says how it can still be had', async ({ page }) => {
  const asked = await installWeb(page, refuses);
  await openFresh(page);
  await page.goto('./#/add');
  await page.getByTestId('which-song').fill('here halewijn');
  await page.getByTestId('search').click();
  const first = page.locator('.find').first();
  await expect(first.getByTestId('look')).toContainText('Here Halewijn sanc');
  // It is said at once, and the library is not asked for what it will not give.
  const silent = first.getByTestId('find-silent');
  await expect(silent).toContainText('Mutopia does not let a web page fetch its files');
  await expect(silent).toContainText('inside Obsidian');
  await expect(silent.getByRole('link', { name: 'Save its file' })).toHaveAttribute(
    'href',
    /^https:\/\/www\.mutopiaproject\.org\/ftp\/DuyseFv\/\S+(\.mid|-mids\.zip)$/,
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
    await page.route(/\/guitar-[\w-]+\.flac$/, async (route) => {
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
});
