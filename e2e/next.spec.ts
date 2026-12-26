// What to hear next. The listener, the records and all of Wikidata are
// invented here (e2e/web.ts stands in for every other site).

import { expect, test, type Page } from '@playwright/test';
import type { TrackVerdicts } from '../src/engine/listen/verdicts';
import type { Tip } from '../src/engine/next/tips';
import { openFresh, storedDocs, withDocs } from './helpers';
import { shelf, wikidata, WRITERS } from './catalogue';
import { installWeb, type Answer, type Question } from './web';

async function open(page: Page, answer: (url: string, question: Question) => Answer) {
  const questions: string[] = [];
  const asked = await installWeb(page, (url, question) => {
    questions.push(new URLSearchParams(question.body).get('query') ?? '');
    return answer(url, question);
  });
  await openFresh(page);
  await withDocs(page, shelf);
  await page.goto('./#/recommend');
  await expect(page.getByTestId('recommend')).toBeVisible();
  return { asked, questions };
}

test('five songs are put forward for a reason, and judged before the app says what it expected', async ({
  page,
}) => {
  const { asked, questions } = await open(page, (url, question) =>
    url.includes('wikidata') ? wikidata(new URLSearchParams(question.body).get('query')!) : 404,
  );
  // Opening the page asks nobody.
  expect(asked).toEqual([]);
  await expect(page.getByTestId('how-good')).toContainText('one record hidden at a time');
  await page.getByTestId('look-for-songs').click();
  const tips = page.getByTestId('tip');
  await expect(tips).toHaveCount(5, { timeout: 30_000 });
  // The new address answered, so the old one was left alone. No verdict went out, and no title that waits for one.
  expect(new Set(asked)).toEqual(new Set(['https://query-next.wikidata.org/sparql']));
  expect(questions.join(' ')).toContain("Vale's Lamp");
  expect(questions.join(' ')).not.toMatch(/liked|Lantern/i);
  const page5 = page.getByTestId('five');
  await expect(page5).not.toContainText(/\d+ in 100|liked? \d/);
  await expect(page5).not.toContainText('Lantern');
  await expect(tips.first().getByTestId('tip-why')).toContainText(/also wrote .*Lamp/);

  // The four best guesses are by the three whose songs are liked; one of the five is not.
  const kept = (await storedDocs(page, 'tip')).map(({ data }) => data as Tip);
  expect(kept.filter((tip) => tip.isQuestion)).toHaveLength(1);
  const guessed = kept.filter((tip) => !tip.isQuestion);
  expect(new Set(guessed.map((tip) => tip.writers[0]))).toEqual(new Set(WRITERS.slice(0, 3)));

  // One of them is heard and judged.
  const { key, title } = guessed[0]!;
  const card = page.locator(`[data-testid=tip][data-key="${key}"]`);
  await card.getByTestId('tip-listen').click();
  await expect(page.getByTestId('find-song')).toHaveAttribute(
    'href',
    `https://listen.tidal.com/search?q=${encodeURIComponent(`${title} Mira Stone`)}`,
  );
  await page.getByTestId('listen-start').click();
  await page.getByTestId('song-ended').click();
  await page.getByTestId('final-liked').click();
  await expect(page.getByTestId('tip-expected')).toContainText(/As the app expected.*in 100/);
  await page.getByTestId('listen-back').click();
  await expect(card.getByTestId('tip-expected')).toContainText('You liked 4 of the 4 songs by');
  await card.getByTestId('tip-notes').click();
  await expect(page.getByTestId('add')).toBeVisible();
  await page.goBack();

  // Another is known already, and the question among them says that it was one.
  const question = kept.find((tip) => tip.isQuestion)!;
  const other = page.locator(`[data-testid=tip][data-key="${question.key}"]`);
  await other.getByRole('button', { name: 'Not for me' }).click();
  await expect(other.getByTestId('tip-expected')).toContainText('the question among the five');
  await expect(page.getByTestId('since-then')).toContainText(/1 of 1 liked.*0 of 1 liked/);
  const verdicts = (await storedDocs(page, 'verdict')).map(({ data }) => data as TrackVerdicts);
  expect(verdicts.map((one) => one.listenings.at(-1)!.final).sort()).toEqual([
    'liked',
    'not_liked',
  ]);

  // Five others: none of the first five comes again.
  await page.getByTestId('five-more').click();
  await expect(card).toBeHidden();
  const now = (await storedDocs(page, 'tip')).map(({ data }) => data as Tip);
  const latest = Math.max(...now.map(({ round }) => round));
  const fresh = now.filter(({ round }) => round === latest).map((tip) => tip.title);
  expect(fresh.length).toBeGreaterThan(0);
  expect(fresh.filter((name) => kept.some((tip) => tip.title === name))).toEqual([]);
});

test('Wikidata’s old address serves where the new one does not, and what was found is kept when it has had enough', async ({
  page,
}) => {
  let answers = 0;
  const { asked } = await open(page, (url, question) => {
    if (url.includes('query-next')) return 502;
    answers += 1;
    return answers > 2 ? 429 : wikidata(new URLSearchParams(question.body).get('query')!);
  });
  await page.getByTestId('look-for-songs').click();
  await expect(page.getByRole('alert')).toContainText('Try again in a few minutes', {
    timeout: 30_000,
  });
  expect(asked.at(-1)).toBe('https://query.wikidata.org/sparql');
  await page.reload();
  await expect(page.getByTestId('look-for-songs')).toHaveText('Go on looking');
});

test('songs that were played a lot once and have gone quiet are found in two lists', async ({
  page,
}) => {
  await openFresh(page);
  await page.goto('./#/recommend');
  const old = page.getByTestId('old-favourites');
  await old.getByText('Give the app such a list').click();
  await page.getByTestId('plays-text').fill('Ann Lamp - Slow Hands\nDov Reed - Night Bus');
  await expect(page.getByTestId('plays-read')).toContainText('“Ann Lamp” by Slow Hands');
  await page.getByTestId('plays-swap').click();
  await expect(page.getByTestId('plays-read')).toContainText('“Slow Hands” by Ann Lamp');
  await page.getByTestId('plays-keep').click();
  await expect(old).toContainText('It takes two lists');

  await old.getByText('Another list').click();
  await page.getByTestId('plays-file').setInputFiles({
    name: 'latest.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Title,Artist\nNight Bus,Dov Reed\n'),
  });
  const month = await page.getByTestId('plays-span').locator('option').last().getAttribute('value');
  await page.getByTestId('plays-span').selectOption(month);
  await page.getByTestId('plays-keep').click();
  const quiet = page.getByTestId('quiet').getByRole('link');
  await expect(quiet).toHaveCount(1);
  await expect(quiet).toContainText('Slow Hands');
  await expect(quiet).toContainText('Number 1 of all time.');
  await expect(quiet).toHaveAttribute('href', /tidal\.com\/search\?q=Slow%20Hands%20Ann%20Lamp$/);
});
