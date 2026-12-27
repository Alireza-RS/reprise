// آواز سنتی, phrase by phrase: a recording is opened, or a record is listened
// to through the microphone, and what the learner sings back is held against
// the singer's own heights. The pages are in Farsi, with the English under it.

import { expect, test, type Page } from '@playwright/test';
import { DARAMAD, solo, tonesOf } from '../tests/helpers/avaz';
import { openFresh, storedDocs, storedEvents } from './helpers';
import { wavOf } from './records';
import { audioNow, installRoom, recordedSound, recordStart, roomSound } from './room';
import { singNow } from './voice';
import { installWeb } from './web';

/** Between two keys of a piano, as a singer's home note is. */
const HOME = 51.3;

const inPhase = (page: Page, phase: string) =>
  expect(page.getByTestId('solo-try')).toHaveAttribute('data-phase', phase, { timeout: 20_000 });

/** What a page says of each height that a singer keeps to, in cents from the home note. */
const rungs = (page: Page): Promise<number[]> =>
  page
    .getByTestId('rung')
    .evaluateAll((all) => all.map((one) => Number((one as HTMLElement).dataset.cents)));

test('a recording of a solo voice is cut at the breaths, and an answer to a phrase is judged by the singer’s own heights, moved to where it was sung, and kept', async ({
  page,
}) => {
  await installRoom(page);
  await openFresh(page);
  await page.goto('./#/voice');
  await page.getByTestId('to-avaz').click();
  const made = solo(DARAMAD, { home: HOME });
  await page.getByTestId('solo-file').setInputFiles({
    name: 'Blue Lamp.wav',
    mimeType: 'audio/wav',
    buffer: wavOf(made.sound, 48_000),
  });
  await expect(page.getByTestId('solo')).toHaveAttribute('data-ready', 'yes', { timeout: 30_000 });
  await expect(page.locator('[data-testid^="phrase-"]')).toHaveCount(5);
  const heights = await rungs(page);
  for (const cents of [210, 347, 498])
    expect(Math.min(...heights.map((one) => Math.abs(one - cents))), `${cents}`).toBeLessThan(15);

  // Heard first, without a microphone.
  await page.getByTestId('phrase-1').click();
  await page.getByTestId('only-hear').click();
  await recordStart(page);
  await page.waitForTimeout(1500);
  expect((await recordedSound(page)).peak).toBeGreaterThan(0.05);
  await page.getByTestId('stop-solo').click();

  // Sung three half steps and a bit higher than it was: that is the same phrase.
  await page.getByTestId('only-sing').click();
  const phrase = DARAMAD.slice(
    0,
    DARAMAD.findIndex((part) => 'breath' in part),
  );
  const answer = async (home: number) => {
    await inPhase(page, 'singing');
    await singNow(page, tonesOf(phrase, { home, seed: 3 }, 0.2).tones);
    await expect(page.getByTestId('solo-said')).toBeVisible({ timeout: 20_000 });
  };
  await answer(HOME + 3.1);
  await expect(page.getByTestId('solo-said')).toContainText(
    'You sang the same tune, but all of it 3 piano keys higher',
  );
  // The singer comes there too: the phrase is heard at the new height, and is sung again.
  await page.getByTestId('next').click();
  const byNow = async () => Number(await page.getByTestId('moved').getAttribute('data-cents'));
  await expect.poll(async () => Math.abs((await byNow()) - 310)).toBeLessThan(15);
  const moved = await byNow();
  await answer(HOME + 3.1);
  await expect(page.getByTestId('solo-said')).toContainText('You sang every held note right');
  await page.getByTestId('next').click();
  await inPhase(page, 'playing');

  // All of it is still there the next time, and a session goes on with the next phrase.
  await page.reload();
  const [kept] = await storedDocs(page, 'solo');
  expect(kept!.data).toMatchObject({ title: 'Blue Lamp', moved });
  const tries = (await storedEvents(page)).filter(({ type }) => type === 'attempt');
  expect(tries).toHaveLength(2);
  await page.goto('./#/practise/voice.answer');
  await expect(page.locator('.prompt')).toHaveText([
    '«Blue Lamp»، جملهٔ ۲',
    '“Blue Lamp”, phrase 2',
  ]);
  await inPhase(page, 'rest');
  await page.goto('./#/avaz');
  await expect(page.getByTestId('going-on')).toContainText('you have sung 1 of its 5 phrases well');
});

test('the two halves of a line of verse are equally wide, side by side or one under the other', async ({
  page,
}) => {
  await openFresh(page);
  await page.goto('./#/avaz');
  const halves = page.locator('.beyt blockquote span');
  await expect(halves).toHaveCount(2);
  for (const [width, isBeside] of [
    [1280, true],
    [390, false],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    const [first, second] = await halves.evaluateAll((all) =>
      all.map((half) => {
        const letters = document.createRange();
        letters.selectNodeContents(half);
        const { left, right, top } = letters.getBoundingClientRect();
        return { left, top, width: right - left };
      }),
    );
    expect(first!.width).toBeGreaterThan(150);
    expect(Math.abs(first!.width - second!.width)).toBeLessThan(1);
    // Farsi begins at the right.
    if (isBeside) expect(first!.left - (second!.left + second!.width)).toBeGreaterThan(80);
    else expect(second!.top).toBeGreaterThan(first!.top);
  }
});

test('a record that is heard through the microphone leaves its line, and a plain tone follows it', async ({
  page,
}) => {
  await installRoom(page);
  await openFresh(page);
  await page.goto('./#/avaz');
  await page.getByTestId('your-own').locator('summary').click();
  await page.getByTestId('listen-to-room').click();
  await expect(page.getByTestId('room')).toBeVisible();
  await page.getByTestId('room-title').fill('Night bus');
  // (Its first two phrases.)
  const [first] = DARAMAD.flatMap((part, i) => ('breath' in part ? [i] : [])).slice(1);
  const made = solo(DARAMAD.slice(0, first), { home: HOME });
  await roomSound(page, (await audioNow(page)) + 0.3, made.sound);
  await page.waitForTimeout(made.seconds * 1000 + 800);
  await page.getByTestId('room-done').click();
  await expect(page.getByTestId('solo')).toHaveAttribute('data-ready', 'yes', { timeout: 20_000 });
  await expect(page.locator('[data-testid^="phrase-"]')).toHaveCount(2);
  await page.getByTestId('phrase-1').click();
  await page.getByTestId('only-hear').click();
  await recordStart(page);
  await page.waitForTimeout(1500);
  expect((await recordedSound(page)).peak).toBeGreaterThan(0.05);
});

test('somebody who begins presses one button: the first opening comes from its archive, and its first phrase sounds', async ({
  page,
}) => {
  await installRoom(page);
  const [, second] = DARAMAD.flatMap((part, i) => ('breath' in part ? [i] : []));
  const sung = wavOf(solo(DARAMAD.slice(0, second), { home: HOME }).sound, 48_000);
  let isThere = false;
  const asked = await installWeb(page, () => (isThere ? sung : 'silence'));
  // (On a phone, with the bars of its browser, and on a low one too: the button is there without scrolling.)
  await page.setViewportSize({ width: 390, height: 664 });
  await openFresh(page);
  await page.goto('./#/avaz');
  await expect(page.getByTestId('begin')).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 360, height: 560 });
  await expect(page.getByTestId('begin')).toBeInViewport({ ratio: 1 });
  await page.getByTestId('begin').click();
  await expect(page.getByTestId('daramad-said')).toContainText('The download did not work');
  isThere = true;
  await page.getByTestId('begin').click();
  await inPhase(page, 'playing');
  await expect(page.locator('h1')).toHaveText('درآمد ماهور');
  const address = 'https://phaidra.kug.ac.at/api/object/o:127122/download';
  expect(asked).toEqual([address, address]);

  // From now on it is one of the learner's own, and is not fetched again.
  await page.goto('./#/avaz');
  await expect(page.getByTestId('a-solo')).toHaveCount(1);
  await page.getByTestId('daramads').locator('summary').click();
  await page.getByTestId('daramad-o:127122').click();
  await expect(page.getByTestId('solo')).toHaveAttribute('data-ready', 'yes', { timeout: 30_000 });
  await expect(page.locator('[data-testid^="phrase-"]')).toHaveCount(2);
  expect(asked).toHaveLength(2);
});
