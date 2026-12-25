// The rap flow lab with a whole song: it is taken down in one go, looked at and
// heard a few bars at a time, put right from some bar on, and tapped back.

import { expect, test, type Page } from '@playwright/test';
import type { Flow } from '../src/engine/flow/flow';
import { installEar, nextPiece, sounded } from './ear';
import {
  beats,
  beginIn,
  grid,
  inTime,
  near,
  onsetsOf,
  sheet,
  slotNow,
  slotsOf,
  song,
  songSlots,
  stage,
  syllables,
  take,
  tapPage,
  uneven,
  VERSE,
} from './flow';
import { openFresh, perform, storedDocs, withDocs, type TimedAction } from './helpers';

const shown = (page: Page) => page.getByTestId('flow-shown');
const tiles = (page: Page) => page.getByTestId('flow-pick').locator('.flow-tile');
/** The bars in the grid, by their numbers. */
const inGrid = async (page: Page) =>
  (await grid(page).locator('.flow-bar-name').allTextContents()).map(Number);
const kept = async (page: Page, id = 'song') =>
  (await storedDocs(page, 'flow')).find((doc) => doc.id === id)?.data as Flow | undefined;

/** The page of a song that is there already. */
async function open(page: Page, flow: Flow = song()) {
  await openFresh(page);
  await withDocs(page, [{ kind: 'flow', id: 'song', data: flow }]);
  await page.goto('./#/flow/on/song');
  await expect(sheet(page)).toBeVisible();
}

test('a whole song is taken down in one go, and the beat is tapped where nobody raps', async ({
  page,
}) => {
  // Thirty-six bars and what comes before them, in real time.
  test.setTimeout(150_000);
  await openFresh(page);
  await page.goto('./#/flow/record');
  await stage(page, 'beat');
  await expect(page.getByTestId('bars-4')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('bars-song').click();
  await expect(page.getByTestId('bars-song')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('bars-open')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('flow-length-says')).toContainText(
    'Where nobody raps, tap the beat instead',
  );
  await expect(page.getByTestId('flow-so-far')).toHaveCount(0);

  // Twelve bars, then six without a syllable, and eighteen more.
  const wanted = Array.from({ length: 36 }, (_, bar) => bar)
    .filter((bar) => bar < 12 || bar >= 18)
    .flatMap((bar) =>
      VERSE.filter((slot) => Math.floor(slot / 16) === bar % 4).map((s) => bar * 16 + (s % 16)),
    );
  await beginIn(page, 300);
  const tapping = perform(page, 'flow-take', [
    ...beats(0, 14),
    ...syllables(wanted.map((slot) => slot + 64)),
    ...beats(16 + 12 * 4, 6 * 4, uneven(4, 14)),
  ]);
  await stage(page, 'verse');
  await expect(page.getByTestId('flow-says')).toContainText('Tap the beat where nobody raps');
  // What has been tapped shows itself at once, and the picture grows with it.
  const soFar = page.getByTestId('flow-so-far').locator('.flow-tile');
  await expect(soFar).toHaveCount(1);
  await expect(soFar).toHaveCount(3, { timeout: 30_000 });
  const lines = await soFar
    .locator('.its-syllables')
    .evaluateAll((all) => all.map((one) => (one.getAttribute('d')!.match(/M/g) ?? []).length));
  expect(lines[0]).toBe(VERSE.length);
  expect(lines[1]).toBe(VERSE.length);
  await tapping;
  await expect(take(page)).toHaveAttribute('data-syllables', String(wanted.length));
  await expect(take(page)).toHaveAttribute('data-beats', String(14 + 24));
  // It would wait for a long while: a song has breaks. So it is ended by hand.
  await page.getByTestId('flow-stop').click();

  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page)).toHaveAttribute('data-bars', '36');
  expect(await slotsOf(page)).toEqual(wanted);
  await expect(page.getByTestId('flow-unsure')).toHaveCount(0);
  await expect(page.getByTestId('flow-line')).toContainText('120 beats a minute, 36 bars');
  await expect(tiles(page)).toHaveCount(9);
  await expect(page.getByTestId('flow-facts')).toContainText('Nobody raps in bars 13 to 18.');
});

test('a whole song is looked at four bars at a time, picked from a picture of all of it', async ({
  page,
}) => {
  await open(page);
  await expect(page.getByTestId('flow-line')).toContainText('196 bars of 16 slots');
  await expect(tiles(page)).toHaveCount(49);
  await expect(shown(page)).toHaveText('Bars 1 to 4 of 196');
  expect(await inGrid(page)).toEqual([1, 2, 3, 4]);
  await expect(grid(page).getByRole('button')).toHaveCount(64);
  await expect(page.getByTestId('bars-before')).toHaveCount(0);
  await expect(page.getByTestId('part-0')).toHaveAttribute(
    'aria-label',
    `Bars 1 to 4: ${VERSE.length} syllables`,
  );
  await expect(page.getByTestId('part-16')).toHaveAttribute('aria-label', 'Bars 17 to 20: empty');

  await page.getByTestId('part-24').click();
  await expect(page.getByTestId('part-24')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('part-0')).toHaveAttribute('aria-pressed', 'false');
  await expect(shown(page)).toHaveText('Bars 25 to 28 of 196');
  expect(await inGrid(page)).toEqual([25, 26, 27, 28]);
  await expect(page.getByRole('heading', { name: 'As notes: bars 25 to 28' })).toBeVisible();
  await page.getByTestId('bars-before').click();
  await expect(shown(page)).toHaveText('Bars 21 to 24 of 196');
  await page.getByTestId('part-192').click();
  await expect(shown(page)).toHaveText('Bars 193 to 196 of 196');
  await expect(page.getByTestId('bars-next')).toHaveCount(0);
  await page.getByTestId('part-24').click();

  // With the keys one gets from one bar to the next, also over the edge of what is shown.
  const slot = (n: number) => page.getByTestId(`slot-${n}`);
  await slot(27 * 16).click();
  await expect(page.getByTestId('flow-picked')).toContainText('Bar 28, 1');
  await page.keyboard.press('ArrowDown');
  await expect(shown(page)).toHaveText('Bars 29 to 32 of 196');
  await expect(slot(28 * 16)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(shown(page)).toHaveText('Bars 25 to 28 of 196');
  await expect(slot(28 * 16 - 1)).toBeFocused();

  // What is changed there is changed in the song, and in its picture.
  await slot(24 * 16 + 1).click();
  await expect(page.getByTestId('part-24')).toHaveAttribute(
    'aria-label',
    `Bars 25 to 28: ${VERSE.length + 1} syllables`,
  );
  await expect
    .poll(async () => (await kept(page))!.syllables.map((one) => one.slot))
    .toEqual([...songSlots(196), 24 * 16 + 1].sort((a, b) => a - b));
  await page.getByTestId('flow-undo').click();
  await expect(page.getByTestId('part-24')).toHaveAttribute(
    'aria-label',
    `Bars 25 to 28: ${VERSE.length} syllables`,
  );
  await expect(shown(page)).toHaveText('Bars 25 to 28 of 196');

  // In the list of flows it is a skyline, with a tower for every bar.
  await page.goto('./#/flow');
  const towers = await page
    .getByTestId('flow-song')
    .locator('.flow-skyline path')
    .getAttribute('d');
  expect(towers!.match(/M/g)).toHaveLength(196);
});

test('a whole song is heard from any bar on, and the page goes along with it', async ({ page }) => {
  test.setTimeout(90_000);
  await installEar(page);
  await open(page, song({ bpm: 160 }));
  const hear = page.getByTestId('flow-hear');
  const isOn = (says: 'yes' | 'no', timeout = 1500) =>
    expect(hear).toHaveAttribute('data-on', says, { timeout });
  // At the beginning "from here on" would be all of it.
  await expect(page.getByTestId('hear-on')).toHaveCount(0);
  await page.getByTestId('part-24').click();

  // First only the bars that are shown.
  await expect(page.getByTestId('hear-part')).toHaveText('Bars 25 to 28');
  await sounded(page);
  await page.getByTestId('hear-flow').click();
  const four = await nextPiece(page);
  const from = 24 * 16;
  const its = songSlots(196)
    .filter((slot) => slot >= from)
    .map((slot) => slot - from);
  near(
    four.taps.map(({ at }) => at - four.rounds[0]!.at),
    inTime(
      its.filter((slot) => slot < 64),
      160,
    ),
  );
  near([four.rounds[0]!.until - four.rounds[0]!.at], [(4 * 240) / 160]);
  await page.getByTestId('hear-stop').click();
  await isOn('no');

  // Then everything from there on. The page turns over as it gets on.
  await page.getByTestId('hear-on').click();
  await expect(page.getByTestId('hear-on')).toHaveText('From bar 25 on');
  await sounded(page);
  await page.getByTestId('hear-flow').click();
  const rest = await nextPiece(page);
  near([rest.rounds[0]!.until - rest.rounds[0]!.at], [(172 * 240) / 160]);
  near(
    rest.taps.slice(0, 100).map(({ at }) => at - rest.rounds[0]!.at),
    inTime(its.slice(0, 100), 160),
  );
  await expect.poll(async () => (await slotNow(page))[0] ?? -1).toBeGreaterThan(from);
  await expect(shown(page)).toHaveText('Bars 29 to 32 of 196', { timeout: 9000 });
  await expect(page.getByTestId('part-28')).toHaveAttribute('aria-pressed', 'true');
  expect(await inGrid(page)).toEqual([29, 30, 31, 32]);
  await expect.poll(async () => (await slotNow(page))[0] ?? -1).toBeGreaterThan(28 * 16);
  // Stopped where something sounded wrong, those bars are there.
  await page.getByTestId('hear-stop').click();
  await isOn('no');
  await expect(shown(page)).toHaveText('Bars 29 to 32 of 196');
  await expect(page.getByTestId('hear-on')).toHaveText('From bar 29 on');

  // A syllable that is picked while it plays stops it: the page would go on without it.
  await page.getByTestId('hear-flow').click();
  await isOn('yes');
  await page.getByTestId(`slot-${28 * 16}`).click();
  await isOn('no');
  await expect(page.getByTestId('flow-picked')).toContainText('Bar 29, 1');
  // And so does another picture.
  await page.getByTestId('hear-flow').click();
  await isOn('yes');
  await page.getByTestId('part-188').click();
  await isOn('no');

  // Only the beat, for whoever raps along: a bar to get ready, and a long part of it only once.
  await sounded(page);
  await page.getByTestId('rap-it').click();
  const beat = await nextPiece(page);
  expect([beat.tones, beat.taps]).toEqual([[], []]);
  near([beat.rounds[0]!.until - beat.rounds[0]!.at], [(9 * 240) / 160]);
  await page.getByTestId('hear-stop').click();
  // Played to its end, the page is back where it began.
  await page.getByTestId('speed-100').click();
  await page.getByTestId('hear-flow').click();
  await isOn('yes');
  await expect(shown(page)).toHaveText('Bars 193 to 196 of 196', { timeout: 9000 });
  await isOn('no', 9000);
  await expect(shown(page)).toHaveText('Bars 189 to 192 of 196');

  await page.getByTestId('hear-all').click();
  await sounded(page);
  await page.getByTestId('hear-flow').click();
  const all = await nextPiece(page);
  near([all.rounds[0]!.until - all.rounds[0]!.at], [(196 * 240) / 160]);
  await expect(shown(page)).toHaveText('Bars 1 to 4 of 196');
  await page.getByTestId('hear-stop').click();
  await isOn('no');
});

test('where a song may have slipped after a break it says so, and only what comes then is pushed', async ({
  page,
}) => {
  const from = 48 * 16;
  await installEar(page);
  // And from bar 121 on, a whole beat.
  const further = 120 * 16;
  const two = [
    { from, by: 1 },
    { from: further, by: 4 },
  ];
  await open(page, song({ doubts: two }));
  const all = songSlots(196);
  const pushed = (by: number, start = from) => all.map((slot) => (slot < start ? slot : slot + by));
  const box = page.getByTestId('flow-unsure');
  await expect(box).toContainText('From bar 49 on it may lie one slot too early or too late.');
  await expect(page.getByTestId('more-doubts')).toContainText('one more place');
  await sounded(page);
  await page.getByTestId('unsure-hear').click();
  await expect(page.getByTestId('flow-hear')).toHaveAttribute('data-on', 'yes');
  const heard = await nextPiece(page);
  const its = all.filter((slot) => slot >= from).map((slot) => slot - from);
  near(
    heard.taps.slice(0, 60).map(({ at }) => at - heard.rounds[0]!.at),
    inTime(its.slice(0, 60), 120),
  );
  await expect(shown(page)).toHaveText('Bars 49 to 52 of 196');

  await page.getByTestId('unsure-later').click();
  await expect(page.getByTestId('flow-hear')).toHaveAttribute('data-on', 'no', { timeout: 1500 });
  expect(await slotsOf(page)).toEqual(pushed(1));
  await expect(shown(page)).toHaveText('Bars 49 to 52 of 196');
  await page.getByTestId('unsure-earlier').click();
  await page.getByTestId('unsure-earlier').click();
  expect(await slotsOf(page)).toEqual(pushed(-1));
  // Now it begins in the bar before.
  await expect(box).toContainText('From bar 48 on');
  await page.getByTestId('unsure-later').click();
  await expect.poll(async () => (await kept(page))!.doubts).toEqual(two);
  await page.getByTestId('unsure-right').click();
  // Now the next one: there a tap on the beat has told the slots, but not which beat it was.
  await expect(box).toContainText('From bar 121 on it may lie a whole beat too early or too late.');
  await expect(page.getByTestId('more-doubts')).toHaveCount(0);
  await expect(page.getByTestId('unsure-later')).toHaveText('A beat later');
  await page.getByTestId('unsure-later').click();
  expect(await slotsOf(page)).toEqual(pushed(4, further));
  await page.getByTestId('unsure-earlier').click();
  await page.getByTestId('unsure-right').click();
  await expect(box).toHaveCount(0);
  await expect.poll(async () => 'doubts' in (await kept(page))!).toBe(false);
  expect(await slotsOf(page)).toEqual(all);

  // Where the app has not noticed it itself, it can be pushed from any bar on.
  await page.getByTestId('part-24').click();
  await expect(page.getByTestId('shift-all')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('shift-on').click();
  await expect(page.getByTestId('shift-on')).toHaveText('From bar 25 on');
  await page.getByTestId('all-beat-later').click();
  expect(await slotsOf(page)).toEqual(pushed(4, 24 * 16));
  await page.getByTestId('flow-undo').click();
  expect(await slotsOf(page)).toEqual(all);
  // In the middle of a verse it cannot be pushed into what comes before.
  await page.getByTestId('part-28').click();
  await expect(page.getByTestId('all-slot-earlier')).toBeEnabled();
  await expect(page.getByTestId('all-beat-earlier')).toBeDisabled();
  await page.getByTestId('shift-all').click();
  await expect(page.getByTestId('all-beat-earlier')).toBeEnabled();
});

test('where the taps lay far from their slots it says that it may have misread them', async ({
  page,
}) => {
  // At 120 beats a minute a slot takes 125 milliseconds. They came 41 early and 41 late by turns.
  const uneven = songSlots(8).map((slot, i) => ({ slot, off: i % 2 ? 41 : -41 }));
  await open(page, song({ bars: 8, bpm: 120, syllables: uneven, looseFrom: uneven[0]!.slot }));
  const box = page.getByTestId('flow-loose');
  await expect(box).toContainText('The app may have read this wrongly.');
  await expect(box).toContainText('41 thousandths of a second beside their slots on average');
  await expect(box).toContainText('the next slot is only 125 away');
  await expect(page.getByTestId('flow-unsure')).toHaveCount(0);
  await page.getByTestId('loose-right').click();
  await expect(box).toHaveCount(0);
  await expect.poll(async () => 'looseFrom' in (await kept(page))!).toBe(false);
  expect((await kept(page))!.syllables).toEqual(uneven);
});

test('where the taps stop fitting in the middle of a song it names the bar, and plays it from there', async ({
  page,
}) => {
  await installEar(page);
  const from = 72 * 16;
  await open(page, song({ looseFrom: from + 3 }));
  const box = page.getByTestId('flow-loose');
  await expect(box).toContainText('From about bar 73 on the app may have read this wrongly.');
  await expect(box).toContainText('where the music changes its speed');
  await expect(box).toContainText('tap eight beats of it before the next word');
  await sounded(page);
  await expect(page.getByTestId('loose-hear')).toHaveText('Hear it from bar 73 on');
  await page.getByTestId('loose-hear').click();
  await expect(shown(page)).toHaveText('Bars 73 to 76 of 196');
  const heard = await nextPiece(page);
  const its = songSlots(196).flatMap((slot) => (slot >= from ? [slot - from] : []));
  near(
    heard.taps.slice(0, 60).map(({ at }) => at - heard.rounds[0]!.at),
    inTime(its.slice(0, 60), 120),
  );
  await page.getByTestId('loose-right').click();
  await expect(box).toHaveCount(0);
  await expect.poll(async () => 'looseFrom' in (await kept(page))!).toBe(false);
});

test('a whole song is tapped back a few bars at a time, and its breaks are passed over', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await open(page, song({ bpm: 170 }));
  await page.getByTestId('part-28').click();
  await page.getByTestId('to-tap-back').click();
  const which = page.getByTestId('tap-which');
  // It begins with the bars that were on the page.
  await expect(which).toHaveText('Bars 29 to 32 of 196');
  await expect(tiles(page).first()).toBeHidden();
  await which.click();
  await page.getByTestId('part-12').click();
  await expect(which).toHaveText('Bars 13 to 16 of 196');
  await expect(tiles(page).first()).toBeHidden();

  await page.getByTestId('speed-100').click();
  const off = uneven(9, 20);
  const onsets = await onsetsOf(page);
  expect(onsets).toEqual(inTime(VERSE, 170).map((t) => Math.round(1000 * t)));
  await page.getByTestId('start-run').click();
  await expect(tapPage(page)).toHaveAttribute('data-phase', 'count');
  await perform(
    page,
    'flow-tap',
    onsets.map((at, i): TimedAction => ({
      at: at + 10 + off(),
      kind: 'press',
      press: i % 2 ? 'j' : 'f',
    })),
  );
  await expect(page.getByTestId('flow-result')).toContainText(`${VERSE.length} of ${VERSE.length}`);
  // Bars 17 to 24 are a break.
  await expect(page.getByTestId('go-on')).toHaveText('Bars 25 to 28');
  await page.getByTestId('go-on').click();
  await expect(which).toHaveText('Bars 25 to 28 of 196');

  // All of it can be drawn and heard as well.
  await which.click();
  await page.getByTestId('part-all').click();
  await expect(which).toHaveText('All 196 bars');
  expect(await onsetsOf(page)).toHaveLength(songSlots(196).length);
  await expect(page.getByTestId('flow-notes').locator('svg').first()).toBeVisible();
});

test('on a phone the bars that are picked come onto the screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const boxes = await tiles(page).evaluateAll((all) =>
    all.map((one) => one.getBoundingClientRect()).map(({ width, height }) => [width, height]),
  );
  for (const [width, height] of boxes) {
    expect(width).toBeGreaterThan(150);
    expect(height).toBeGreaterThanOrEqual(24);
  }
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth);
  expect(await wide()).toBeLessThanOrEqual(390);
  await expect(shown(page)).not.toBeInViewport();
  await page.getByTestId('part-24').click();
  await expect(shown(page)).toBeInViewport({ ratio: 0.99 });
  await expect(page.getByTestId(`slot-${28 * 16 - 1}`)).toBeInViewport({ ratio: 0.99 });
  expect(await wide()).toBeLessThanOrEqual(390);
});
