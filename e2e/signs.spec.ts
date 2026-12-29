// The signs around the notes: their page and their practice. And the list of
// lessons, whose chapters can be folded away.

import { expect, test } from '@playwright/test';
import { ALL_SIGNS } from '../src/content/signs';
import { answerDrill, keptSettings, storedEvents, walkOn } from './helpers';

test('every sign is on its page, and a round shows the new ones, asks for them and keeps the answers', async ({
  page,
}) => {
  await page.goto('./#/signs');
  await expect(page.locator('[data-testid^=sign-]')).toHaveCount(ALL_SIGNS.length);
  await page.getByTestId('start-round').click();
  const asked: string[] = [];
  for (let turn = 0; turn < 6; turn += 1) {
    await expect(page.getByTestId('round-place')).toHaveText(`${turn + 1} of 6`);
    const drill = page.getByTestId('drill');
    const skill = (await drill.getAttribute('data-skill'))!;
    asked.push(skill);
    // The first one is taken for another sign. Then it is said what that one asks.
    await answerDrill(page, skill, (await drill.getAttribute('data-drill'))!, turn === 0);
    if (turn === 0)
      await expect(page.getByTestId('outcome')).toContainText('asked by another sign');
    await page.getByTestId('next').click();
  }
  expect(asked).toEqual([
    ...['signs.dot', 'signs.line', 'signs.accent'],
    ...['signs.dot', 'signs.line', 'signs.accent'],
  ]);
  await expect(page.getByTestId('round-over')).toContainText('5 of 6 right');
  const tries = (await storedEvents(page)).filter(({ type }) => type === 'attempt');
  expect(tries.map(({ data }) => [data.skill, data.correct])).toEqual(
    asked.map((skill, turn) => [skill, turn > 0]),
  );
  await page.goto('./#/signs');
  await expect(page.getByTestId('sign-dot')).toContainText('on the way');
  await expect(page.getByTestId('sign-line')).toContainText('known');
});

test('the way through a page is walked bar by bar, and a wrong step is explained', async ({
  page,
}) => {
  await page.goto('./#/practise/signs.dacapo');
  await page.getByTestId('try-it').click();
  await page.getByTestId('bar-2').click();
  await expect(page.getByTestId('walk-says')).toHaveText(
    'Not there. You begin with the first bar.',
  );
  await walkOn(page);
  await expect(page.getByTestId('walk-way')).toHaveText(
    'The way so far: 1 2 3 4 5 6 1 2 3, the end',
  );
  await expect(page.getByTestId('outcome')).toContainText('with a wrong step on the way');
  const [last] = (await storedEvents(page)).filter(({ type }) => type === 'attempt');
  expect(last!.data).toMatchObject({ skill: 'signs.dacapo', correct: false });
});

test('the list of lessons begins with the app itself, and a chapter that is folded away stays so', async ({
  page,
}) => {
  await page.goto('./#/why');
  await expect(page.locator('[data-testid^=lesson-]').first()).toHaveAttribute(
    'data-testid',
    'lesson-start',
  );
  const [app, signs] = ['app', 'signs'].map((id) => page.getByTestId(`chapter-${id}`));
  await expect(app!).toContainText('0 of 3 done');
  await app!.locator('summary').click();
  await expect(page.getByTestId('lesson-start')).toBeHidden();
  await expect.poll(async () => (await keptSettings(page)).chaptersFolded).toEqual(['app']);
  await page.reload();
  await expect(signs!.locator('.tile').first()).toBeVisible();
  await expect(page.getByTestId('lesson-start')).toBeHidden();
  await app!.locator('summary').click();
  await expect(page.getByTestId('lesson-start')).toBeVisible();
});
