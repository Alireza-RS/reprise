// Listening and taste inside Obsidian. The app hears and counts as it does on
// the web. What is different is where things go: a verdict lies in the owner's
// vault, the sound of a record never does, not even where it is kept for the
// ear games, and the question for the year goes through a door that no web
// page has.

import { installEar, nextPiece } from '../e2e/ear';
import { tapBeat } from '../e2e/helpers';
import { clips, groove, installPlayer, joined, play, pressed } from '../e2e/records';
import { expect, test, VAULT_DATABASE } from './obsidian';

test('a record is heard and judged in a tab: the numbers lie in the vault, the sound does not, and the year is found', async ({
  obsidian,
}) => {
  test.setTimeout(120_000);
  let { page } = obsidian;
  const { web } = obsidian;
  web.answer = (url) =>
    url.startsWith('https://musicbrainz.org/')
      ? JSON.stringify({
          recordings: [
            {
              title: 'Pretend Harbour',
              'first-release-date': '1958-04',
              'artist-credit': [{ name: 'The Lamps' }],
            },
          ],
        })
      : 404;
  await installPlayer(page, 'now');
  await obsidian.openApp();
  const settings = await obsidian.openSettings();
  await settings.box.getByTestId('group-listening').click();
  await settings.box.getByTestId('keepClips').check();
  await expect.poll(() => obsidian.kept().keepClips).toBe(true);
  await settings.closeByCross();

  await obsidian.show('listen');
  await page.getByTestId('other-title').fill('Pretend Harbour');
  await page.getByTestId('other-artist').fill('The Lamps');
  await page.getByTestId('other-start').click();
  await page.getByTestId('along-switch').click();
  await expect(page.getByTestId('along-level')).toBeVisible();
  await page.getByTestId('listen-start').click();
  await play(
    page,
    joined([
      pressed(41, 75, { bpm: 92, pc: 7, mode: 'major', drums: 'beat', chords: 'strum' }),
      groove(2),
    ]),
  );
  await expect(page.getByTestId('along-state')).toHaveText('The app is listening along.');
  await page.getByTestId('song-ended').click();
  await page.getByTestId('final-liked').click();
  await expect(page.getByTestId('heard-card')).toBeVisible();

  const docs = (kind: string) =>
    (obsidian.record()?.docs ?? []).filter((doc) => doc.kind === kind).map((doc) => doc.data);
  await expect.poll(() => docs('verdict')).toHaveLength(1);
  expect(docs('verdict')[0]).toMatchObject({
    title: 'Pretend Harbour',
    listenings: [{ final: 'liked', heard: { by: 'mic', opening: { seconds: 15 } } }],
  });
  // The opening is kept, as was asked for, and no file of the vault has it.
  await expect.poll(() => clips(page, VAULT_DATABASE)).toHaveLength(1);
  const [clip] = await clips(page, VAULT_DATABASE);
  expect(clip!.bytes).toBeGreaterThan(500_000);
  expect(obsidian.list('Reprise/recordings')).toEqual([]);

  // No other site has been asked for anything so far. The year is, when its button is pressed.
  expect(web.asked).toEqual([]);
  await page.getByRole('link', { name: 'What your likes have in common' }).click();
  await page.getByTestId('look-up-years').click();
  await expect(page.getByTestId('years')).toContainText('The year of 1 song is known.');
  expect(web.asked).toEqual([
    'https://musicbrainz.org/ws/2/recording?query=recording:"Pretend Harbour" AND artist:"The Lamps"&limit=50&fmt=json',
  ]);
  // MusicBrainz turns away programs that do not say who they are. Obsidian says it.
  expect([...web.names]).toEqual([expect.stringMatching(/obsidian\/\d/)]);
  await expect.poll(() => docs('year')).toMatchObject([{ year: 1958 }]);

  // All of it is there again after a restart, the sound too.
  await obsidian.quit();
  page = await obsidian.start();
  // Whether the tab is there again or a new one opens is up to Obsidian. The icon leads to it either way.
  await obsidian.icon.click();
  await expect(obsidian.tabs).toHaveCount(1);
  await obsidian.show('listen');
  await expect(page.getByTestId('judged-list')).toContainText('Pretend Harbour');
  expect(await clips(page, VAULT_DATABASE)).toHaveLength(1);

  // The opening that was kept makes an ear game of the record, and the answer lies in the vault.
  await installEar(page, 'now');
  await obsidian.show('ear');
  await page.getByTestId('own-round').click();
  expect((await nextPiece(page)).recordings).toEqual([20]);
  const game = page.getByTestId('own-game');
  const ask = (await game.getAttribute('data-ask'))!;
  await page.locator('[data-testid^=answer-]').first().click();
  if (ask === 'pace') await tapBeat(page, 60 / 92, 'own-told');
  await expect(page.getByTestId('own-told')).toBeVisible();
  const answers = () =>
    (obsidian.record()?.events ?? []).filter((e) => e.type === 'own-ear').map((e) => e.data);
  await expect.poll(answers).toMatchObject([{ ask }]);
});
