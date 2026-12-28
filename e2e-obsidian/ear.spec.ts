// The ear games inside Obsidian: the sound comes out of a tab, the answers go
// in by mouse and by key, and what was reached lies in the vault.

import { answerRound, hearQuestion, installEar } from '../e2e/ear';
import { expect, test } from './obsidian';

test('a round is won by ear in a tab, the next one with the keys alone, and the vault knows how far it went', async ({
  obsidian,
}) => {
  test.setTimeout(120_000);
  let { page } = obsidian;
  await installEar(page, 'now');
  await obsidian.openApp();
  await page.getByTestId('door-ear').click();
  await page.getByTestId('ear-start').click();
  await page.getByTestId('try-it').click();
  await answerRound(page, { miss: [0] });
  await expect(page.getByTestId('round-words')).toContainText('5 of 6: through, with a slip.');

  await page.getByTestId('next').click();
  await expect(page.getByTestId('drill-ear')).toHaveAttribute('data-level', '2');
  for (let i = 0; i < 6; i += 1) {
    await expect(page.getByTestId('drill-ear')).toHaveAttribute('data-asked', String(i));
    const { right } = await hearQuestion(page);
    await page.keyboard.press(right === 'first' ? '1' : '2');
  }
  await expect(page.getByTestId('round-words')).toContainText('All 6 right.');
  const tries = () =>
    (obsidian.record()?.events ?? []).filter((e) => e.type === 'attempt').map((e) => e.data);
  await expect.poll(tries).toMatchObject([
    { skill: 'ear.higher', level: 1, grade: 2, correct: true },
    { skill: 'ear.higher', level: 2, grade: 3, correct: true },
  ]);

  await obsidian.quit();
  page = await obsidian.start();
  await obsidian.icon.click();
  await expect(obsidian.tabs).toHaveCount(1);
  await obsidian.show('ear');
  await expect(page.getByTestId('reached-ear.higher')).toHaveText('2 of 6 levels');
});
