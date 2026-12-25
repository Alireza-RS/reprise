// The taste lab. Its listeners are invented (tests/helpers/listener.ts), each
// with a taste that is known exactly, so that a test can ask whether the page
// finds what is there, and keeps quiet where there is nothing to find. How
// often it is wrong is counted without a page (tests/taste.test.ts); here is
// what the learner reads.

import { expect, test, type Page } from '@playwright/test';
import { FEATURES, type JudgedSong } from '../src/engine/taste/songs';
import { bell, shelf } from '../tests/helpers/listener';
import { dice } from '../src/engine/random';
import { openFresh, storedDocs, withDocs } from './helpers';
import { shelved } from './records';
import { installWeb } from './web';

const SINGERS = ['Ada Vale', 'The Lamps', 'Bruno Hart', 'Mira Stone', 'The Quiet Five'];
const WRITERS = ['Vale', 'Hart and Lind', 'Stone', 'Marsh, Reed', 'Reed'];

/** The list and the listenings of somebody with these songs on their shelf. */
function docsOf(songs: readonly JudgedSong[]) {
  return songs.flatMap((song, i) => {
    const [record, track] = song.key.split('A').map(Number) as [number, number];
    const title = `Pretend song ${song.key}`;
    const artist = SINGERS[(i * 3) % 5]!;
    return [
      {
        kind: 'vinyl',
        id: song.key,
        data: {
          record,
          side: 'A',
          track,
          title,
          artist,
          writers: WRITERS[(i * 2) % 5]!,
          label: song.isLiked ? 'liked' : 'not_liked',
          dagger: false,
          recordTitle: `Pretend record ${record}`,
        },
      },
      {
        kind: 'verdict',
        id: song.key,
        data: {
          key: song.key,
          title,
          artist,
          source: 'vinyl',
          listenings: [
            { at: 1, gut: null, final: null, instruments: [], note: '', heard: song.heard.mic },
          ],
        },
      },
    ];
  });
}

const open = async (page: Page, docs: Parameters<typeof withDocs>[1]) => {
  await openFresh(page);
  await withDocs(page, docs);
  await page.goto('./#/taste');
  await expect(page.getByTestId('taste')).toBeVisible();
};

const weightOf = (page: Page, id: string) =>
  page.getByTestId(`compared-${id}`).getByTestId('weight').getAttribute('data-weight');

const roll = dice(4);
/** Somebody who likes slow and warm records, and now and then changes their mind. */
const slowAndWarm = shelf(21, {
  records: 7,
  songsEach: 12,
  ofTheRecord: 0.3,
  likes: ({ tempo, brightness }) => 0.55 - 1.1 * tempo - 1.1 * brightness + 0.6 * bell(roll),
});
/** Somebody who throws a coin. */
const coin = shelf(5, {
  records: 7,
  songsEach: 12,
  ofTheRecord: 0.3,
  likes: () => 0.4 + bell(roll),
});
/** Somebody who likes every second record as a whole, whatever is on it. */
const byRecord = shelf(6, {
  records: 8,
  songsEach: 10,
  ofTheRecord: 0.5,
  likes: ({ record }) => (record % 2 ? 1 : -1) * 1.6 + bell(roll),
});

test('waits until there is something to compare', async ({ page }) => {
  await openFresh(page);
  await page.goto('./#/listen');
  await page.getByTestId('to-taste').click();
  await expect(page.getByTestId('taste-counts')).toContainText('No verdicts yet.');
  await expect(page.getByTestId('taste-waits')).toContainText('4 songs you like and 4 you do not');
  await expect(page.getByTestId('years')).toHaveCount(0);

  await withDocs(page, [
    ...shelved('liked', ['A', 'B', 'C', 'D']),
    ...shelved('not_liked', ['E', 'F', 'G'], 2),
  ]);
  await expect(page.getByTestId('taste-counts')).toContainText(
    '7 songs with a verdict: 4 liked and 3 not. The app has measured none of them so far.',
  );
  await expect(page.getByTestId('taste-waits')).toBeVisible();
  await expect(page.getByTestId('taste-compared')).toHaveCount(0);

  // One more, and the list alone says something: here, that all likes are on one record.
  await withDocs(page, shelved('not_liked', ['E', 'F', 'G', 'H'], 2));
  await expect(page.getByTestId('taste-waits')).toHaveCount(0);
  await expect(page.getByTestId('group-record')).toContainText('Your likes go by the record.');
  await expect(page.getByTestId('taste-model-waits')).toContainText('So far it has 0 and 0.');
});

test('a taste that lies in the sound is found, and what it is not', async ({ page }) => {
  await open(page, docsOf(slowAndWarm));
  const liked = slowAndWarm.filter((song) => song.isLiked).length;
  await expect(page.getByTestId('taste-counts')).toContainText(
    `84 songs with a verdict: ${liked} liked and ${84 - liked} not. The app has listened along to 84 of them.`,
  );
  const compared = page.getByTestId('taste-compared');
  await expect(compared).toBeVisible();
  await compared.getByText(/^The other \d/).click();
  expect(await weightOf(page, 'tempo')).toBe('clear');
  expect(await weightOf(page, 'brightness')).toBe('clear');
  for (const id of ['starts', 'range', 'plain', 'mode'])
    expect(await weightOf(page, id)).not.toBe('clear');
  await expect(page.getByTestId('compared-tempo')).toContainText(
    /the liked one is slower \d\d times/,
  );
  await expect(page.getByTestId('compared-brightness')).toContainText(/is warmer \d\d times/);

  // What an ear can learn to tell has a game of its own, one tap away.
  for (const [id, game] of [
    ['tempo', 'pace'],
    ['starts', 'busy'],
    ['brightness', 'bright'],
    ['mode', 'mode'],
  ] as const)
    await expect(page.getByTestId(`game-${id}`)).toHaveAttribute('href', `#/practise/ear.${game}`);
  await expect(page.getByTestId('compared-range').getByRole('link')).toHaveCount(0);

  // Every song is a mark: a dot or a cross. The one under the pointer says which song it is.
  const strip = page.getByTestId('strip-tempo');
  await expect(strip.locator('.song.liked circle')).toHaveCount(liked);
  await expect(strip.locator('.song.not path')).toHaveCount(84 - liked);
  await expect(strip).toContainText(/The upright lines are the middles: \d+ beats a minute/);
  await strip.scrollIntoViewIfNeeded();
  await strip.locator('.song.not').first().hover();
  await expect(strip).toContainText(/Pretend song \d+A\d+, not liked: \d+ beats a minute\./);
  // And all of them stand in a list as well, the slowest first.
  await page.getByTestId('compared-tempo').getByText('Every song').click();
  const list = page.getByTestId('compared-tempo').locator('.every-song li');
  await expect(list).toHaveCount(84);
  const tempos = (await list.allInnerTexts()).map((line) => Number(/(\d+) beats/.exec(line)![1]));
  expect(tempos).toEqual([...tempos].sort((a, b) => a - b));
  await expect(list.first().getByRole('img', { name: 'liked', exact: true })).toBeVisible();

  // The model is believed because it was right about records it had not seen.
  const model = page.getByTestId('taste-model');
  const [right, lazy] = [
    await model.getAttribute('data-right'),
    await model.getAttribute('data-lazy'),
  ];
  expect(Number(lazy)).toBe(liked);
  expect(Number(right)).toBeGreaterThan(liked + 5);
  await expect(page.getByTestId('trial-says')).toContainText(
    `It foretold ${right} of 84 verdicts. Saying “liked” every time is right for ${lazy}. So it has found something of your taste in the sound.`,
  );
  await expect(page.getByTestId('weights').getByRole('listitem').first()).toContainText(
    /Tempo.*slower/s,
  );
  await expect(page.getByTestId('duel-says')).toBeVisible();

  // The same questions asked of the whole songs.
  await page.getByTestId('part-whole').click();
  await expect(page.getByTestId('part-whole')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => weightOf(page, 'tempo')).toBe('clear');
});

test('where there is no taste to find, it says so', async ({ page }) => {
  await open(page, docsOf(coin));
  await expect(page.getByTestId('trial-says')).toContainText(
    'It has found nothing in the sound that foretells your verdict.',
  );
  await expect(page.getByTestId('weights')).toHaveCount(0);
  await expect(page.getByTestId('duel-says')).toContainText('Neither foretells your verdicts');
  await page
    .getByTestId('taste-compared')
    .getByText(/^The other \d/)
    .click();
  const weights = await page
    .getByTestId('weight')
    .evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset.weight));
  expect(weights.length).toBeGreaterThan(5);
  expect(weights).not.toContain('clear');
});

test('likes that go by the record are not taken for a taste in the sound', async ({ page }) => {
  await open(page, docsOf(byRecord));
  await expect(page.getByTestId('group-record')).toContainText('Your likes go by the record.');
  await page.getByTestId('group-record').getByText('All 8').click();
  await expect(page.getByTestId('group-record').locator('.tallies li')).toHaveCount(8);
  await page
    .getByTestId('taste-compared')
    .getByText(/^The other \d/)
    .click();
  for (const { id } of FEATURES.filter((f) => f.from === 'sound' && f.id !== 'swung'))
    expect(await weightOf(page, id), id).not.toBe('clear');
  await expect(page.getByTestId('trial-says')).not.toContainText('it has found something');
});

test('songs without a verdict: the findings wait for them, and nothing is foretold about them', async ({
  page,
}) => {
  const unheard = shelved('unheard', ['Secret One', 'Secret Two'], 9);
  await open(page, [...docsOf(slowAndWarm), ...unheard]);
  await expect(page.getByTestId('taste-unjudged')).toContainText(
    '2 songs on your list are still without a verdict.',
  );
  await expect(page.getByTestId('taste-compared')).toHaveCount(0);
  await page.getByTestId('see-taste').click();
  await expect(page.getByTestId('taste-compared')).toBeVisible();
  for (const summary of await page.locator('details > summary').all()) await summary.click();
  expect(await page.locator('main').innerText()).not.toContain('Secret');

  // That choice is remembered, and can be taken back.
  await page.reload();
  await expect(page.getByTestId('taste-compared')).toBeVisible();
  await page.getByRole('button', { name: 'Hide the findings until then' }).click();
  await expect(page.getByTestId('taste-compared')).toHaveCount(0);

  // Judged at last, nothing has to wait any more.
  await withDocs(page, shelved('liked', ['Secret One', 'Secret Two'], 9));
  await expect(page.getByTestId('taste-compared')).toBeVisible();
  await expect(page.getByTestId('taste-unjudged')).toHaveCount(0);
});

test('the years: asked for one at a time, with the title and the singer and nothing else', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const times: number[] = [];
  let mood: 'well' | 'busy' = 'well';
  const asked = await installWeb(page, (url) => {
    times.push(Date.now());
    if (mood === 'busy') return 503;
    const title = /recording:\(?"([^"]+)"/.exec(url)![1]!;
    const recordings = title.startsWith('Lost')
      ? []
      : [
          { title, 'first-release-date': '1983', 'artist-credit': [{ name: 'The Lamps' }] },
          { title, 'first-release-date': '1957-03', 'artist-credit': [{ name: 'Lamps' }] },
          { title, 'first-release-date': '1912', 'artist-credit': [{ name: 'Somebody Else' }] },
        ];
    return JSON.stringify({ count: recordings.length, recordings });
  });
  const songs = ['Blue Lamp', 'Lost Song', 'Red (Again)', 'Green'];
  await open(page, [...shelved('liked', songs), ...shelved('not_liked', ['E', 'F', 'G', 'H'], 2)]);
  // Nothing is asked before the button is pressed.
  await expect(page.getByTestId('years')).toContainText('the title and the singer of 8 songs');
  expect(asked).toEqual([]);

  await page.getByTestId('look-up-years').click();
  await expect(page.getByTestId('years-progress')).toHaveText(/^[2-3] of 8$/);
  await page.getByRole('button', { name: 'Stop' }).click();
  await page.waitForTimeout(2500);
  const kept = async () =>
    (await storedDocs(page, 'year')).map((doc) => doc.data as { key: string; year: number | null });
  const first = await kept();
  expect(first.length).toBeGreaterThanOrEqual(2);
  expect(first.length).toBeLessThanOrEqual(4);
  expect(first.find((one) => one.key === '1A1')!.year).toBe(1957);
  expect(first.find((one) => one.key === '1A2')!.year).toBeNull();

  // It goes on where it stopped. When the site wants its peace, it says so and keeps what it has.
  mood = 'busy';
  await page.getByTestId('look-up-years').click();
  await expect(page.getByTestId('years').getByRole('alert')).toContainText(
    'MusicBrainz does not answer at the moment.',
    { timeout: 30_000 },
  );
  expect(await kept()).toHaveLength(first.length);
  mood = 'well';
  await page.getByTestId('look-up-years').click();
  await expect(page.getByTestId('years')).toContainText('The year of 7 songs is known.', {
    timeout: 30_000,
  });
  await expect(page.getByTestId('years')).toContainText('knew nothing that fits 1 more');
  await expect(page.getByRole('button', { name: 'Ask again for the 1' })).toBeVisible();

  // Never more than one question a second, and in none of them more than two things about a song.
  times.slice(1).forEach((t, i) => expect(t - times[i]!, `question ${i + 2}`).toBeGreaterThan(980));
  for (const url of asked)
    expect(url).toMatch(
      /^https:\/\/musicbrainz\.org\/ws\/2\/recording\?query=recording:.+ AND artist:.*Lamps.*&limit=\d+&fmt=json$/,
    );
  // What stands in brackets is no part of the title.
  expect(asked.some((url) => url.includes('recording:"Red" AND'))).toBe(true);
});
