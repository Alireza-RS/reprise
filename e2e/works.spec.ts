// How a piece works: the way through the three violins of the birdsong in
// Vivaldi's "Spring", the game that asks which of them is missing, the plan
// of the whole movement with its returning tune, and the sentences of the
// "Ode to Joy". The tests listen to what is handed to the sound card, so a
// violin that is said to be silent and plays would be caught here.

import { expect, test, type Page } from '@playwright/test';
import { installEar, sounded, type Sounded } from './ear';
import { choose, openFresh, storedEvents } from './helpers';

const step = (page: Page) => page.getByTestId('walk-step');
const drill = (page: Page) => page.getByTestId('drill-lines');
/** How many of the violins of a step are switched on. */
const switchedOn = (page: Page) => page.locator('.walk-rows .part-switch.on');

/** What is held runs round in its middle, and what is short does not: both are notes. */
const notesIn = ({ strokes, rounds }: Sounded): number => strokes.length + rounds.length;

/** The notes that were begun since the last time, once what plays has had time to begin. */
async function begun(page: Page, seconds: number): Promise<number> {
  await page.waitForTimeout(seconds * 1000);
  return notesIn(await sounded(page));
}

/** Presses a button that lets something be heard, waits until it is over, and counts its notes. */
async function heardThrough(page: Page, testId: string): Promise<number> {
  const button = page.getByTestId(testId);
  await sounded(page);
  await button.click();
  await expect(button).toHaveClass(/\bon\b/);
  await expect(button).not.toHaveClass(/\bon\b/, { timeout: 20_000 });
  return notesIn(await sounded(page));
}

test('the first page leads to the three birds, and they are added one by one', async ({ page }) => {
  test.setTimeout(120_000);
  await installEar(page);
  await openFresh(page);
  await page.getByTestId('door-works').click();
  await expect(page.getByTestId('works')).toBeVisible();
  // What is there says so, and what is not there yet says so too.
  await expect(page.locator('[data-testid^=subject-][data-built=yes]')).toHaveCount(3);
  await expect(page.locator('[data-testid^=subject-][data-built=no]')).toHaveCount(5);
  await page.getByTestId('to-birds').click();
  await expect(step(page)).toHaveAttribute('data-step', '1', { timeout: 30_000 });
  await expect(page.getByTestId('walk-where')).toContainText('bars 13 to 27');

  // One bird alone: one switch is on before anything is pressed, and one violin is what sounds.
  await expect(switchedOn(page)).toHaveCount(1);
  await sounded(page);
  await page.getByTestId('walk-hear').click();
  await expect(page.getByTestId('now-title')).toHaveText('The three birds');
  await expect(page.locator('.walk-rows [data-testid=part-rows]')).toHaveAttribute(
    'data-live',
    'yes',
  );
  const alone = await begun(page, 5);
  expect(alone).toBeGreaterThan(3);
  await page.getByTestId('walk-stop').click();

  // Add the second: more notes begin in the same five seconds, and each of the two can be heard alone.
  await page.getByTestId('walk-next').click();
  await expect(step(page)).toHaveAttribute('data-step', '2');
  await expect(switchedOn(page)).toHaveCount(2);
  await sounded(page);
  await page.getByTestId('walk-hear').click();
  expect(await begun(page, 5)).toBeGreaterThan(alone);
  await page.getByTestId('walk-also').click();
  await expect(switchedOn(page)).toHaveCount(1);
  await page.getByTestId('walk-stop').click();

  // Move your attention: one of the two is brought forward, and nobody is switched off for it.
  await page.getByTestId('walk-next').click();
  await expect(step(page)).toHaveAttribute('data-step', '3');
  await page.getByTestId('walk-hear').click();
  await page.getByTestId('front-1').click();
  await expect(page.getByTestId('front-1')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('front-nobody')).toHaveAttribute('aria-pressed', 'false');
  await expect(switchedOn(page)).toHaveCount(2);

  // Add the third, and then the bars in which the three have one tune.
  await page.getByTestId('walk-next').click();
  await expect(switchedOn(page)).toHaveCount(3);
  await expect(page.getByTestId('now-playing')).toHaveCount(0);
  await page.getByTestId('walk-next').click();
  await expect(step(page)).toHaveAttribute('data-step', '5');
  await expect(step(page)).toContainText(/play the very same notes, all \d+ of them/);
  await page.getByTestId('walk-hear').click();
  await expect(page.getByTestId('now-title')).toHaveText('The three birds, right after');
  await page.getByTestId('walk-stop').click();
  await expect(page.getByTestId('walk-game')).toHaveAttribute('href', '#/practise/ear.lines');
  await expect(page.getByTestId('walk-why')).toHaveAttribute('href', '#/why/following');
});

test('the game asks which violin is missing, and the one that is missing does not sound', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await installEar(page);
  await openFresh(page);
  await page.goto('./#/practise/ear.lines');
  // New: each violin can be heard alone before anything is asked.
  await expect(drill(page)).toHaveAttribute('data-phase', 'teach', { timeout: 30_000 });
  await expect(page.locator('[data-testid^=sample-]')).toHaveCount(3);
  await page.getByTestId('try-it').click();
  await expect(drill(page)).toHaveAttribute('data-level', '1');
  await expect(drill(page)).toHaveAttribute('data-kind', 'in');

  // The hardest level: one of the three is not there at all.
  await page.getByTestId('level-3').click();
  await expect(drill(page)).toHaveAttribute('data-level', '3');
  const told = '[data-testid=drill-lines][data-phase=ask][data-tell=yes]';
  for (let asked = 0; asked < 5; asked += 1) {
    await expect(drill(page)).toHaveAttribute('data-asked', String(asked));
    await page.locator(told).waitFor({ timeout: 30_000 });
    const right = (await drill(page).getAttribute('data-right'))!;
    expect(await drill(page).getAttribute('data-kind')).toBe('gone');
    if (asked !== 1) {
      await page.getByTestId(`answer-${right}`).click();
      continue;
    }
    // One slip, on purpose.
    const wrong = ['0', '1', '2'].find((id) => id !== right)!;
    await page.getByTestId(`answer-${wrong}`).click();
    await expect(page.getByTestId('ear-miss')).toContainText('that was missing');
    await expect(page.getByTestId('lines-rows')).toBeVisible();
    await expect(page.locator('[data-testid=lines-rows] .rows-gone')).toHaveCount(1);
    // What settles it is heard. The question was all three without the one that was asked for:
    // with its notes there are as many as all three have, not a note more and not a note less.
    const again = await heardThrough(page, 'proof-again');
    const itself = await heardThrough(page, 'proof-alone');
    const all = await heardThrough(page, 'proof-all');
    expect(Math.min(again, itself)).toBeGreaterThan(0);
    expect(again + itself).toBe(all);
    await page.getByTestId('go-on').click();
  }
  await expect(page.getByTestId('round-words')).toContainText('4 of 5: through, with a slip.');

  // Kept are the skill, the level and the slip, and the pages say how far it has gone.
  await expect
    .poll(async () =>
      (await storedEvents(page))
        .filter((e) => e.type === 'attempt')
        .map(({ data }) => [data.skill, data.level, data.correct, data.wrong]),
    )
    .toEqual([['ear.lines', 3, true, 1]]);
  await page.goto('./#/works');
  await expect(page.getByTestId('reached-ear.lines')).toHaveText('All of 3 levels');
});

test('what comes back: the tune in its halves, the plan of the movement, and a press held against it', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await installEar(page);
  await openFresh(page);
  await page.getByTestId('door-works').click();
  await page.getByTestId('to-returns').click();
  await expect(page.getByTestId('returns')).toHaveAttribute('data-state', 'here', {
    timeout: 30_000,
  });
  // The opening sounds, and what is counted of its halves is said once it has been heard.
  await expect(page.getByTestId('counted-halves')).toHaveCount(0);
  await sounded(page);
  await page.getByTestId('walk-hear').click();
  expect(await begun(page, 3)).toBeGreaterThan(5);
  await expect(page.getByTestId('counted-halves')).toContainText('22 of its 24');
  await page.getByTestId('walk-next').click();
  // What came back is asked for before it is told.
  await expect(page.getByTestId('was-answer')).toHaveCount(0);
  await page.getByTestId('was-second').click();
  await expect(page.getByTestId('was-answer')).toHaveAttribute('data-right', 'true');
  await page.getByTestId('walk-next').click();
  // The plan has the tune seven times, and a row for each of them and for what lies between.
  await expect(page.getByTestId('plan')).toHaveAttribute('data-times', '7');
  await expect(page.getByTestId('plan-from')).toHaveCount(12);
  // From the row of the first return on, the line of the plan stands a third of the way along.
  await sounded(page);
  await page.getByRole('button', { name: 'Play from bars 28 to 31' }).click();
  const line = page.getByTestId('plan-now');
  await expect(line).toBeVisible();
  const along = await line.evaluate((one) => parseFloat((one as HTMLElement).style.left));
  expect(along).toBeGreaterThan(32);
  expect(along).toBeLessThan(37);
  expect(await begun(page, 2)).toBeGreaterThan(5);
  // The next step ends it, and puts the plan away.
  await page.getByTestId('walk-next').click();
  await expect(page.getByTestId('plan')).toHaveCount(0);
  await page.getByTestId('walk-hear').click();
  await page.waitForTimeout(1500);
  await page.getByTestId('blind-press').click();
  await expect(page.getByTestId('blind-count')).toContainText('Pressed 1 time');
  await page.getByTestId('blind-show').click();
  // A press in the birdsong is no return of the tune, and no return had been played yet.
  await expect(page.getByTestId('blind-row')).toHaveCount(4);
  await expect(page.locator('[data-testid=blind-row][data-caught=true]')).toHaveCount(0);
  await expect(page.getByTestId('blind-elsewhere')).toHaveAttribute('data-count', '1');
  await expect(page.getByTestId('plan-press')).toHaveCount(1);
  await page.getByTestId('walk-next').click();
  // The tune moved: it sounds, and what is counted of it is said.
  await sounded(page);
  await page.getByTestId('hear-time-1').click();
  expect(await begun(page, 2)).toBeGreaterThan(3);
  await expect(page.getByTestId('counted-times')).toContainText('5 keys lower');
  await expect(page.getByTestId('walk-why')).toHaveAttribute('href', /why\/returns$/);
});

test('musical sentences: a press held against the endings, each sentence, and all four voices', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await installEar(page);
  await openFresh(page);
  await page.getByTestId('door-works').click();
  await page.getByTestId('to-sentences').click();
  await expect(page.getByTestId('sentences')).toHaveAttribute('data-state', 'here', {
    timeout: 30_000,
  });
  // The tune alone sounds. A press in the middle of its first sentence is no ending.
  await sounded(page);
  await page.getByTestId('walk-hear').click();
  expect(await begun(page, 3)).toBeGreaterThan(2);
  await page.getByTestId('blind-press').click();
  await expect(page.getByTestId('blind-count')).toContainText('Pressed 1 time');
  await page.getByTestId('blind-show').click();
  await expect(page.getByTestId('blind-row')).toHaveCount(4);
  await expect(page.locator('[data-testid=blind-row][data-caught=true]')).toHaveCount(0);
  await expect(page.getByTestId('blind-elsewhere')).toHaveAttribute('data-count', '1');
  await expect(page.getByTestId('plan')).toHaveAttribute('data-times', '4');
  await expect(page.getByTestId('plan-press')).toHaveCount(1);
  await page.getByTestId('walk-next').click();
  // The third sentence begins with bar 9 of 16: the line of the plan stands half-way along.
  await sounded(page);
  await page.getByTestId('hear-sentence-3').click();
  const line = page.getByTestId('plan-now');
  await expect(line).toBeVisible();
  const along = await line.evaluate((one) => parseFloat((one as HTMLElement).style.left));
  expect(along).toBeGreaterThan(46);
  expect(along).toBeLessThan(53);
  expect(await begun(page, 2)).toBeGreaterThan(1);
  await expect(page.getByTestId('counted-waits')).toContainText('lasts 2 beats');
  await page.getByTestId('walk-next').click();
  // Two endings: what is counted is said after an answer, and no answer is called wrong.
  await expect(page.getByTestId('endings-told')).toHaveCount(0);
  await page.getByTestId('stop-after-1').click();
  await expect(page.getByTestId('endings-told')).toContainText('no wrong answer');
  await expect(page.getByTestId('endings-told')).toContainText(
    'sentence 1 ends on A, and sentence 2 on G',
  );
  await page.getByTestId('walk-next').click();
  await page.getByTestId('walk-next').click();
  // With all four voices more notes begin in the same seconds than with the tune alone.
  await sounded(page);
  await page.getByTestId('hear-tune').click();
  const alone = await begun(page, 3);
  await page.getByTestId('walk-stop').click();
  await sounded(page);
  await page.getByTestId('walk-hear').click();
  await expect(page.getByTestId('now-title')).toHaveText('Ode to Joy');
  expect(await begun(page, 3)).toBeGreaterThan(alone);
  await expect(page.getByTestId('walk-why')).toHaveAttribute('href', /why\/sentences$/);
});

test('on the narrowest phone with the largest letters nothing of it runs off the side', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 320, height: 568 });
  await openFresh(page);
  await choose(page, { textSize: 140 });
  for (const [path, shown, buttons] of [
    ['works', '[data-testid=works]', ['to-birds', 'to-lines-game', 'to-sentences', 'to-returns']],
    ['works/birds', '[data-testid=walk-step]', ['walk-hear', 'walk-next']],
    ['works/returns', '[data-testid=walk-step]', ['walk-hear', 'hear-second-half', 'walk-next']],
    ['works/sentences', '[data-testid=walk-step]', ['walk-hear']],
    ['practise/ear.lines', '[data-testid=drill-lines][data-phase=teach]', ['sample-0', 'try-it']],
    ['why/following', '[data-testid=lesson]', []],
  ] as const) {
    await page.goto(`./#/${path}`);
    await page.locator(shown).waitFor({ timeout: 30_000 });
    expect(
      await page.evaluate(() => document.scrollingElement!.scrollWidth - window.innerWidth),
      `${path} is as wide as the screen`,
    ).toBeLessThanOrEqual(0);
    for (const id of buttons) {
      const box = (await page.getByTestId(id).boundingBox())!;
      expect(box.x, `${id} on ${path}`).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, `${id} on ${path}`).toBeLessThanOrEqual(320);
      expect(Math.min(box.width, box.height), `${id} on ${path}`).toBeGreaterThanOrEqual(44);
    }
  }
});
