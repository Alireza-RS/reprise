// What to hear next inside Obsidian: the owner's private file brings the songs
// that are judged, the questions go through Obsidian's own door, and what is
// put forward and what becomes of it lies in the vault.

import { shelf, wikidata } from '../e2e/catalogue';
import { expect, test } from './obsidian';

test('songs to hear are looked up from the private file, judged, and there again after a restart', async ({
  obsidian,
}) => {
  test.setTimeout(120_000);
  let { page } = obsidian;
  obsidian.web.answer = (url, question) =>
    url === 'https://query-next.wikidata.org/sparql'
      ? wikidata(new URLSearchParams(question.body).get('query')!)
      : 404;
  await obsidian.openApp();
  await obsidian.show('bring');
  const pack = {
    ...{ format: 'reprise-private-pack', version: 1, songs: [] },
    vinyl: shelf.map(({ data }) => data),
  };
  await page.getByTestId('song-file').setInputFiles({
    name: 'reprise.private.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(pack)),
  });
  await expect(page.getByTestId('import-message')).toContainText('30');

  await obsidian.show('recommend');
  await page.getByTestId('look-for-songs').click();
  const tips = page.getByTestId('tip');
  await expect(tips).toHaveCount(5, { timeout: 30_000 });
  await tips.first().getByRole('button', { name: 'I like it' }).click();
  await expect(tips.first().getByTestId('tip-expected')).toBeVisible();
  const kept = (kind: string) => (obsidian.record()?.docs ?? []).filter((doc) => doc.kind === kind);
  await expect.poll(() => kept('verdict')).toHaveLength(1);
  expect(kept('tip')).toHaveLength(5);

  await obsidian.quit();
  page = await obsidian.start();
  await obsidian.icon.click();
  await obsidian.show('recommend');
  await expect(page.getByTestId('tip')).toHaveCount(5);
  await expect(page.getByTestId('since-then')).toContainText('1 of 1 liked');
});
