// The search for beats that their makers share: Openverse is asked when the
// button is pressed and not before, a found beat is heard from the site it
// lies on, and kept with where it came from. No real site is asked: what
// Openverse answers here is made up, and so is every beat.

import { expect, test } from '@playwright/test';
import { questionFor } from '../src/engine/flow/freebeats';
import type { OwnBeat } from '../src/engine/flow/loops';
import { installEar, nextPiece } from './ear';
import { openFresh, storedDocs } from './helpers';
import { madeUpBeat } from './madeup';
import { wavOf } from './records';
import { installWeb, type Answer } from './web';

const OPEN = 'https://files.example/slow-hands.wav';
const SHUT = 'https://shut.example/night-bus.mp3';
const FOUND = {
  result_count: 2,
  page_count: 1,
  results: [
    {
      id: 'made-up-1',
      title: 'Slow hands',
      url: OPEN,
      creator: 'Nobody Inparticular',
      source: 'jamendo',
      foreign_landing_url: 'https://music.example/track/1',
      duration: 19_200,
      filesize: 850_000,
      filetype: 'wav',
      license: 'by-nc-sa',
      license_url: 'https://creativecommons.org/licenses/by-nc-sa/3.0/',
    },
    {
      id: 'made-up-2',
      title: 'Night bus',
      url: SHUT,
      creator: '',
      source: 'freesound',
      foreign_landing_url: 'https://sounds.example/2',
      duration: 95_000,
      filetype: 'mp3',
      license: 'cc0',
    },
  ],
};

test('a free beat is looked for when the button is pressed, heard from its site, and kept with where it came from', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const sound = wavOf(madeUpBeat(100), 22_050);
  const openverse = (url: string) => url.startsWith('https://api.openverse.org/');
  /** What went along when the sound file was asked for. */
  const sent: (string | undefined)[] = [];
  const asked = await installWeb(page, (url, { headers }): Answer => {
    if (url === OPEN) sent.push(headers.referer, headers.cookie);
    if (url === decodeURIComponent(questionFor('boom bap'))) return JSON.stringify(FOUND);
    if (url === decodeURIComponent(questionFor('nothing like it')))
      return JSON.stringify({ result_count: 0, page_count: 0, results: [] });
    if (openverse(url)) return 429;
    if (url === OPEN) return sound;
    if (url === SHUT) return 'not for web pages';
    return 404;
  });
  await installEar(page);
  await openFresh(page);
  await page.goto('./#/beats');
  await expect(page.getByTestId('find-beats')).toBeVisible();
  // Opening the page asks nobody, and neither does typing.
  await page.getByTestId('find-words').fill('boom bap');
  await expect(page.getByTestId('find-beats')).toContainText('Look for “boom bap” on Tidal');
  expect(asked.filter((url) => !url.includes('localhost'))).toEqual([]);

  await page.getByTestId('find-go').click();
  await expect(page.getByTestId('found-0')).toContainText('Slow hands');
  await expect(page.getByTestId('found-0')).toContainText(
    'By Nobody Inparticular, on Jamendo, 0:19 long.',
  );
  await expect(page.getByTestId('found-1')).toContainText('On Freesound, 1:35 long.');
  expect(asked.filter(openverse)).toEqual([decodeURIComponent(questionFor('boom bap'))]);
  // Only the words went there: nothing about who asks, and not where from.
  expect(asked.filter(openverse)[0]).not.toMatch(/localhost|reprise/i);

  // It is heard from the site it lies on, and falls silent when a beat of the shelf begins.
  const player = page.getByTestId('find-player');
  await page.getByTestId('found-hear-0').click();
  await expect(page.getByTestId('found-hear-0')).toHaveText('Stop');
  await expect
    .poll(() => player.evaluate((it: HTMLAudioElement) => [it.src, it.paused]))
    .toEqual([OPEN, false]);
  // The site it lies on is not told where it is played.
  expect(sent.length).toBeGreaterThan(0);
  expect(sent.filter((one) => one !== undefined)).toEqual([]);
  await page.getByTestId('hear-skip-the-one').click();
  await nextPiece(page);
  await expect(page.getByTestId('found-hear-0')).toHaveText('Hear it');
  expect(await player.evaluate((it: HTMLAudioElement) => it.paused)).toBe(true);
  // And the other way round.
  await page.getByTestId('found-hear-0').click();
  await expect(page.getByTestId('hear-skip-the-one')).toHaveText('Hear it');
  await page.getByTestId('found-hear-0').click();
  expect(await player.evaluate((it: HTMLAudioElement) => it.paused)).toBe(true);

  // A site that lets a page play its file but not copy it: the page says what to do instead.
  await page.getByTestId('found-keep-1').click();
  await expect(page.getByTestId('found-said')).toContainText('save it from its page');
  expect(await storedDocs(page, 'beat')).toEqual([]);

  // Kept, it is a beat like one of the learner's own, and remembers who made it and on what terms.
  await page.getByTestId('found-keep-0').click();
  await expect(page.getByTestId('beat-page')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('beat-title')).toHaveValue('Slow hands');
  await expect(page.getByTestId('beat-page')).toHaveAttribute('data-bpm', '100.000');
  await expect(page.getByTestId('beat-source')).toContainText(
    'By Nobody Inparticular, found on Jamendo with Openverse. It is free to use. If you publish something made with it, name its maker, take no money for it and share it on the same terms.',
  );
  const [doc] = await storedDocs(page, 'beat');
  expect((doc!.data as OwnBeat).source).toEqual({
    by: 'Nobody Inparticular',
    from: 'jamendo',
    page: 'https://music.example/track/1',
    terms: 'by-nc-sa',
    termsAt: 'https://creativecommons.org/licenses/by-nc-sa/3.0/',
  });

  // The same words again cost no second question, and what was kept is marked.
  await page.goto('./#/beats');
  await page.getByTestId('find-words').fill('boom bap');
  await page.getByTestId('find-go').click();
  await expect(page.getByTestId('found-kept-0')).toHaveAttribute('href', `#/beats/${doc!.id}`);
  expect(asked.filter(openverse)).toHaveLength(1);

  // Nothing fits, and then Openverse has answered this visitor often enough for a day.
  await page.getByTestId('find-words').fill('nothing like it');
  await page.getByTestId('find-go').click();
  await expect(page.getByTestId('find-none')).toContainText('Nothing there fits “nothing like it”');
  await page.getByTestId('find-words').fill('one too many');
  await page.getByTestId('find-go').click();
  await expect(page.getByTestId('find-said')).toContainText('for now that is used up');
  await expect(
    page.getByTestId('find-said').getByRole('link', { name: 'the same search on its own site' }),
  ).toHaveAttribute('href', 'https://openverse.org/search/audio?q=one%20too%20many');
});
