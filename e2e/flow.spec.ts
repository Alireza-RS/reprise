// The rap flow lab as somebody uses it who has a record on: every tap is made
// at its own moment, by keys, by pads and on a keyboard, and what comes out has
// to be the verse that was tapped.

import { expect, test, type Page } from '@playwright/test';
import { EXAMPLE } from '../src/content/flows';
import type { Flow } from '../src/engine/flow/flow';
import { installEar, nextPiece, sounded } from './ear';
import {
  beats,
  beginIn,
  BPM,
  grid,
  inTime,
  near,
  onsetsOf,
  sheet,
  slotNow,
  slotsOf,
  stage,
  syllables,
  take,
  tapPage,
  uneven,
  VERSE,
} from './flow';
import {
  installMidi,
  offTheSide,
  openFresh,
  perform,
  storedDocs,
  withDocs,
  type TimedAction,
} from './helpers';
import { withPrefs } from './voice';

/** The flow that has been kept, where there is only one. */
const kept = async (page: Page) => {
  const docs = await storedDocs(page, 'flow');
  return docs.length === 1 ? (docs[0]!.data as Flow) : null;
};

test('a verse is tapped along with a record, and stands in its slots, kept under its day', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await openFresh(page);
  await page.getByTestId('to-flow').click();
  await expect(page.getByTestId('flow')).toBeVisible();
  await expect(page.getByTestId('own-flows')).toHaveCount(0);
  await page.getByTestId('to-record').click();

  // The beat first: syllables do nothing yet.
  await stage(page, 'beat');
  await expect(page.getByTestId('flow-says')).toContainText('tap along with its beat');
  await expect(page.getByTestId('pad-syllable')).toBeDisabled();
  await expect(page.getByTestId('flow-over')).toHaveCount(0);
  await page.keyboard.press('j');
  await expect(take(page)).toHaveAttribute('data-syllables', '0');

  await beginIn(page, 300);
  const tapping = perform(page, 'flow-take', [
    ...beats(0, 12),
    ...syllables(VERSE.map((slot) => slot + 64)),
  ]);
  await expect(page.getByTestId('flow-says')).toContainText('Go on: 2 more taps');
  await stage(page, 'known');
  await expect(page.getByTestId('pad-syllable')).toBeEnabled();
  await expect(page.getByTestId('flow-says')).toContainText('beats a minute');
  await stage(page, 'verse');
  await expect(page.getByTestId('flow-says')).toContainText(/Bar 2 of 4/);
  // How many bars are wanted is settled by now.
  await expect(page.getByTestId('bars-8')).toHaveCount(0);
  await tapping;
  // It ends by itself, and nothing under the fingers reacts while they come to rest.
  await stage(page, 'over');
  await expect(page.getByTestId('pad-syllable')).toBeDisabled();
  await expect(page.getByTestId('pad-beat')).toBeDisabled();

  await expect(sheet(page)).toBeVisible();
  expect(await slotsOf(page)).toEqual(VERSE);
  await expect(sheet(page)).toHaveAttribute('data-bars', '4');
  await expect(sheet(page)).toHaveAttribute('data-cut', '4');
  expect(Math.abs(Number(await sheet(page).getAttribute('data-bpm')) - BPM)).toBeLessThan(1);
  await expect(page.getByTestId('flow-line')).toHaveText(
    '120 beats a minute, 4 bars of 16 slots, 38 syllables.',
  );
  await expect(page.getByTestId('flow-unsure')).toHaveCount(0);
  await expect(page.getByTestId('flow-facts')).toContainText('38 syllables in 4 bars');
  await expect(page.getByTestId('flow-facts')).toContainText(
    'Bars 1 and 4 have the same rhythm, and it comes back with a small change in bar 2.',
  );

  // Kept are the taps as well, so that they can be read in another way later on.
  const flow = await kept(page);
  expect(flow).toMatchObject({ title: '', by: 'record', cut: 4, bars: 4 });
  expect(flow!.taken!.taps).toHaveLength(38);
  await page.reload();
  await expect(sheet(page)).toBeVisible();
  expect(await slotsOf(page)).toEqual(VERSE);

  // With a name of its own it stands in the list. One step back leads there, and not into the tapping.
  await page.getByTestId('flow-title').fill('Kitchen door');
  await page.getByTestId('flow-artist').fill('Nobody');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kitchen door');
  await page.getByTestId('page-back').click();
  await expect(page.getByTestId('flow')).toBeVisible();
  await expect(page.getByTestId('own-flows').locator('a')).toHaveCount(1);
  await expect(page.getByTestId('own-flows')).toContainText('Kitchen door');
  await expect(page.getByTestId('own-flows')).toContainText('Nobody');
  await expect(page.getByTestId('own-flows')).toContainText('4 bars at 120, 38 syllables');
  await expect(page.getByTestId('own-flows').locator('.flow-mini i.on')).toHaveCount(19);

  // And it can be thrown away, once that has been said twice.
  await page.getByTestId('own-flows').locator('a').click();
  await page.getByTestId('flow-drop').click();
  await page.getByRole('button', { name: 'Keep it' }).click();
  await page.getByTestId('flow-drop').click();
  // What was typed a moment before does not bring it back.
  await page.getByTestId('flow-title').fill('Gone');
  await page.getByTestId('flow-drop-yes').click();
  await expect(page.getByTestId('flow')).toBeVisible();
  await expect(page.getByTestId('own-flows')).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(await storedDocs(page, 'flow')).toEqual([]);
});

test('where four beats before the verse are too few, four after it settle the slots', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await openFresh(page);
  await page.goto('./#/flow/record');
  await stage(page, 'beat');
  const run = async (after: () => Promise<void>) => {
    await beginIn(page, 300);
    // A hand so uneven that its four beats leave open where the slots lie. Few hands do so with
    // room to spare on both sides: this one still does where every tap comes five milliseconds off.
    const four = beats(0, 4, uneven(10, 25));
    await perform(page, 'flow-take', [...four, ...syllables(VERSE.map((s) => s + 16))]);
    await stage(page, 'again');
    await expect(page.getByTestId('flow-says')).toContainText('tap four more beats');
    // Only the beat is asked for now.
    await expect(page.getByTestId('pad-syllable')).toHaveCount(0);
    await after();
  };
  await run(async () => {
    await perform(page, 'flow-take', beats(24, 3));
    await expect(take(page)).toHaveAttribute('data-beats', '7');
    await expect(take(page)).toHaveAttribute('data-stage', 'again');
    await perform(page, 'flow-take', beats(27, 1));
    await stage(page, 'over');
  });
  await expect(sheet(page)).toBeVisible();
  expect(await slotsOf(page)).toEqual(VERSE);
  await expect(page.getByTestId('flow-unsure')).toHaveCount(0);

  // Whoever goes on without them is told that all of it may lie beside its slots, and can push it.
  await page.goto('./#/flow/record');
  await stage(page, 'beat');
  await run(async () => page.getByTestId('flow-skip').click());
  await expect(sheet(page)).toBeVisible();
  await expect(page.getByTestId('flow-unsure')).toContainText('one slot too early or too late');
  const before = await slotsOf(page);
  await page.getByTestId('unsure-later').click();
  expect((await slotsOf(page)).map((slot, i) => slot - before[i]!)).toEqual(before.map(() => 1));
  await page.getByTestId('unsure-earlier').click();
  expect(await slotsOf(page)).toEqual(before);
  await page.getByTestId('unsure-right').click();
  await expect(page.getByTestId('flow-unsure')).toHaveCount(0);
  await expect
    .poll(async () => (await storedDocs(page, 'flow')).map((doc) => 'doubts' in (doc.data as Flow)))
    .toEqual([false, false]);
  await page.reload();
  await expect(sheet(page)).toBeVisible();
  await expect(page.getByTestId('flow-unsure')).toHaveCount(0);
});

test('a take can be begun anew, stopped by hand, and left without a trace', async ({ page }) => {
  await installEar(page);
  await openFresh(page);
  await page.goto('./#/flow/record');
  await stage(page, 'beat');
  await beginIn(page, 200);
  await perform(page, 'flow-take', beats(0, 6));
  await expect(take(page)).toHaveAttribute('data-beats', '6');
  // A key that is held down is one tap, however often the keyboard says it again.
  await page.waitForTimeout(400);
  await page.keyboard.down('f');
  await page.keyboard.down('f');
  await page.keyboard.down('f');
  await page.keyboard.up('f');
  await expect(take(page)).toHaveAttribute('data-beats', '7');
  await page.getByTestId('flow-over').click();
  await expect(take(page)).toHaveAttribute('data-beats', '0');
  await stage(page, 'beat');

  // With no end chosen it goes on until it is stopped. The pads do what the keys do.
  await page.getByTestId('bars-open').click();
  await expect(page.getByTestId('bars-open')).toHaveAttribute('aria-pressed', 'true');
  await beginIn(page, 200);
  const two = VERSE.filter((slot) => slot < 32);
  const onPads = (all: TimedAction[], pad: string): TimedAction[] =>
    all.map(({ at }) => ({ at, kind: 'tap', pad }));
  await perform(page, 'flow-take', [
    ...onPads(beats(0, 12), 'pad-beat'),
    ...onPads(syllables(two.map((slot) => slot + 64)), 'pad-syllable'),
  ]);
  await expect(page.getByTestId('flow-says')).toContainText('Bar 2');
  await expect(page.getByTestId('flow-says')).toContainText('19 syllables so far');
  await expect(page.getByTestId('flow-says')).toContainText('when you stop tapping');
  await page.getByTestId('flow-stop').click();
  await stage(page, 'over');
  await expect(sheet(page)).toBeVisible();
  expect(await slotsOf(page)).toEqual(two);
  await expect(sheet(page)).toHaveAttribute('data-bars', '2');

  // Whoever leaves in the middle leaves nothing behind, and no drums that play on.
  await page.goto('./#/flow/drums');
  await page.getByTestId('flow-start').click();
  await stage(page, 'known');
  await page.keyboard.press('j');
  await stage(page, 'verse');
  await page.getByTestId('page-back').click();
  await expect(sheet(page)).toBeVisible();
  const { rounds } = await sounded(page);
  expect(rounds).toHaveLength(1);
  expect(rounds[0]!.until).toBeLessThan(rounds[0]!.at + 20);
  expect(await storedDocs(page, 'flow')).toHaveLength(1);
});

test('over the app’s own drums the beat is known, and what a device is known to add is taken off', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installEar(page);
  await openFresh(page);
  await page.goto('./#/flow/drums');
  await stage(page, 'ready');
  // Nobody has measured how late taps arrive here, and that is said where it matters.
  await expect(page.getByTestId('flow-delay')).toContainText('one slot late');
  await page.getByTestId('flow-tempo').fill('120');
  await expect(page.locator('.flow-tempo')).toContainText('120 beats a minute');

  // It begins before the bar line, as many a verse does: that makes a bar of its own.
  const verse = [13, 14, ...VERSE.filter((slot) => slot < 48).map((slot) => slot + 16)];
  const run = async (late: number, kind: 'press' | 'tap') => {
    await page.getByTestId('flow-start').click();
    await stage(page, 'known');
    await expect(take(page)).toHaveAttribute('data-bpm', '120.00');
    // There is no pad for the beat: the app keeps it, and every key belongs to the syllables.
    await expect(page.getByTestId('pad-beat')).toHaveCount(0);
    const taps = syllables(
      verse.map((slot) => slot + 32),
      late,
    );
    await perform(
      page,
      'flow-take',
      kind === 'press' ? taps : taps.map(({ at }) => ({ at, kind, pad: 'pad-syllable' })),
    );
    await stage(page, 'over');
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page)).toHaveAttribute('data-bpm', '120');
    await expect(sheet(page)).toHaveAttribute('data-bars', '4');
    await expect(page.getByTestId('flow-unsure')).toHaveCount(0);
    expect(await slotsOf(page)).toEqual(verse);
    // The beat went on until the verse was over: two bars before it, an upbeat and four bars. One round
    // of it is four bars as it is counted, and that is slowly here: eight bars of the verse.
    const { rounds, tones, taps: played } = await sounded(page);
    expect([tones, played]).toEqual([[], []]);
    expect(rounds.map(({ seconds }) => seconds)).toEqual([16]);
    expect(rounds[0]!.until - rounds[0]!.at).toBeGreaterThan(12);
    expect(rounds[0]!.until - rounds[0]!.at).toBeLessThan(15);
  };
  await run(20, 'press');
  expect(await kept(page)).toMatchObject({ by: 'app' });

  // Here a tap is known to arrive more than a whole slot late, from a key and from a finger.
  const cal = { spread: 12, n: 24, at: 0, how: 'tap-along' as const };
  await withPrefs(page, {
    timing: { keys: { ...cal, offset: 140 }, touch: { ...cal, offset: 135 } },
  });
  for (const [late, kind] of [
    [140, 'press'],
    [135, 'tap'],
  ] as const) {
    await page.goto('./#/flow/drums');
    await stage(page, 'ready');
    await expect(page.getByTestId('flow-delay')).toHaveCount(0);
    await page.getByTestId('flow-tempo').fill('120');
    await run(late, kind);
  }
});

test('along with a record what a device adds makes no difference, and nothing is taken off', async ({
  page,
}) => {
  await openFresh(page);
  const cal = { spread: 12, n: 24, at: 0, how: 'tap-along' as const };
  await withPrefs(page, { timing: { keys: { ...cal, offset: 140 } } });
  await page.goto('./#/flow/record');
  await stage(page, 'beat');
  // The beat and the syllables go through the same device, and arrive equally late.
  await beginIn(page, 440);
  await perform(page, 'flow-take', [...beats(0, 12), ...syllables(VERSE.map((slot) => slot + 64))]);
  await stage(page, 'over');
  await expect(sheet(page)).toBeVisible();
  expect(await slotsOf(page)).toEqual(VERSE);
});

test('on a piano keyboard the low keys tap the beat, and the high ones the syllables', async ({
  page,
}) => {
  await installMidi(page);
  await openFresh(page);
  await page.goto('./#/setup');
  await page.getByTestId('midi-start').click();
  await expect(page.getByTestId('midi-inputs')).toContainText('Test Keyboard');
  await page.goto('./#/flow/record');
  await stage(page, 'beat');
  await page.getByTestId('bars-4').click();
  await beginIn(page, 300);
  const onKeys = (all: TimedAction[], midi: number): TimedAction[] =>
    all.flatMap(({ at }) => [
      { at, kind: 'midi', bytes: [0x90, midi, 80] },
      { at: at + 40, kind: 'midi', bytes: [0x80, midi, 0] },
    ]);
  await perform(page, 'flow-take', [
    ...onKeys(beats(0, 12), 59),
    ...onKeys(syllables(VERSE.map((slot) => slot + 64)), 60),
  ]);
  await stage(page, 'over');
  await expect(sheet(page)).toBeVisible();
  expect(await slotsOf(page)).toEqual(VERSE);
});

/** The example’s syllables, as somebody reads them who looks at its grid. */
const SHOWN = EXAMPLE.syllables.map((one) => one.slot);

test('every slot can be filled, emptied, moved, stressed and rhymed, with the mouse', async ({
  page,
}) => {
  await openFresh(page);
  await page.goto('./#/flow');
  await page.getByTestId('flow-example').click();
  await expect(sheet(page)).toBeVisible();
  expect(await slotsOf(page)).toEqual(SHOWN);
  const slot = (n: number) => page.getByTestId(`slot-${n}`);
  const picked = page.getByTestId('flow-picked');
  const changed = async (without: number[], more: number[]) =>
    expect(await slotsOf(page)).toEqual(
      [...SHOWN.filter((n) => !without.includes(n)), ...more].sort((a, b) => a - b),
    );

  // An empty slot is filled by pressing it, and a filled one is picked.
  await expect(page.getByTestId('flow-tools')).toHaveCount(0);
  await expect(slot(4)).toHaveAttribute('aria-pressed', 'false');
  await expect(slot(4)).toHaveAccessibleName('Bar 1, 2: empty');
  await slot(4).click();
  await changed([], [4]);
  await expect(slot(4)).toHaveAttribute('aria-pressed', 'true');
  await expect(picked).toContainText('Bar 1, 2');
  // It lies between two others and cannot go anywhere until one of them makes room.
  await expect(page.getByTestId('syllable-later')).toBeDisabled();
  await expect(page.getByTestId('syllable-earlier')).toBeDisabled();
  await page.getByTestId('syllable-remove').click();
  await changed([], []);
  await expect(picked).toHaveCount(0);

  await slot(5).click();
  await changed([], []);
  await expect(picked).toContainText('Bar 1, 2 e');
  await page.getByTestId('syllable-earlier').click();
  await changed([5], [4]);
  await expect(picked).toContainText('Bar 1, 2:');
  await page.getByTestId('syllable-later').click();
  await changed([], []);

  // A stress and a rhyme can be seen, and are read out.
  await expect(slot(5)).not.toHaveClass(/stress/);
  await page.getByTestId('syllable-stress').click();
  await expect(slot(5)).toHaveClass(/stress/);
  await expect(page.getByTestId('syllable-stress')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('rhyme-C').click();
  await expect(slot(5).locator('.flow-letter')).toHaveText('C');
  await expect(slot(5)).toHaveAccessibleName(/^Bar 1, 2 e: .+, stressed, rhyme C$/);
  await page.getByTestId('rhyme-C').click();
  await expect(slot(5).locator('.flow-letter')).toHaveCount(0);
  await page.getByTestId('syllable-stress').click();
  await expect(slot(5)).not.toHaveClass(/stress/);

  // Everything can be taken back, step by step.
  await page.getByTestId('syllable-remove').click();
  await changed([5], []);
  await page.getByTestId('flow-undo').click();
  await changed([], []);
  for (let i = 0; i < 4; i += 1) await page.getByTestId('flow-undo').click();
  // Four steps before that the syllable had just come back to its slot.
  await expect(slot(5)).not.toHaveClass(/stress/);
  await page.getByTestId('flow-undo').click();
  await changed([5], [4]);
  while (await page.getByTestId('flow-undo').isVisible())
    await page.getByTestId('flow-undo').click();
  await changed([], []);

  // All of it together: a slot later and earlier, a beat later and earlier.
  await page.getByTestId('all-slot-later').click();
  expect(await slotsOf(page)).toEqual(SHOWN.map((n) => n + 1));
  await page.getByTestId('all-slot-earlier').click();
  await changed([], []);
  await page.getByTestId('all-beat-later').click();
  expect(await slotsOf(page)).toEqual(SHOWN.map((n) => n + 4));
  // What is pushed over the last bar line gets a bar of its own.
  await expect(sheet(page)).toHaveAttribute('data-bars', '5');
  await page.getByTestId('all-beat-earlier').click();
  await changed([], []);
  await expect(sheet(page)).toHaveAttribute('data-bars', '4');
  // It was never tapped, so there are no taps to be read in another way.
  await expect(page.getByTestId('flow-again')).toHaveCount(0);

  // What was changed is still there the next time.
  await slot(20).click();
  await changed([], [20]);
  await expect.poll(async () => (await kept(page))?.syllables.length).toBe(SHOWN.length + 1);
  await page.reload();
  await expect(sheet(page)).toBeVisible();
  await changed([], [20]);
  // The example that has been changed is thrown away, and stands there as it was.
  await page.getByTestId('flow-drop').click();
  await page.getByTestId('flow-drop-yes').click();
  await page.getByTestId('flow-example').click();
  await changed([], []);
});

test('the grid can be worked with the keyboard alone', async ({ page }) => {
  await openFresh(page);
  await page.goto('./#/flow/on/example');
  await expect(sheet(page)).toBeVisible();
  const at = () =>
    page.evaluate(() => Number((document.activeElement as HTMLElement | null)?.dataset.slot ?? -1));
  // One step of the Tab key leads into the grid, and the next one out of it.
  await expect(grid(page).locator('[tabindex="0"]')).toHaveCount(1);
  await page.getByTestId('slot-0').focus();
  const press = async (keys: string, slot: number) => {
    await page.keyboard.press(keys);
    await expect.poll(at, { message: keys }).toBe(slot);
  };
  await press('ArrowRight', 1);
  await press('ArrowDown', 17);
  await press('ArrowUp', 1);
  await press('ArrowLeft', 0);
  // At the edges it stays where it is.
  await press('ArrowLeft', 0);
  await press('ArrowUp', 0);
  expect(await slotsOf(page)).toEqual(SHOWN);
  // Enter fills a slot, S stresses it, a letter rhymes it, and Shift takes it along.
  await press('ArrowRight', 1);
  await press('Enter', 1);
  expect(await slotsOf(page)).toEqual([0, 1, ...SHOWN.slice(1)]);
  await press('s', 1);
  await press('d', 1);
  await expect(page.getByTestId('slot-1')).toHaveAccessibleName(/stressed, rhyme D$/);
  // The next slot is taken, and none overtakes another: the words would come in a wrong order.
  await press('Shift+ArrowRight', 1);
  await press('Shift+ArrowDown', 1);
  await press('Delete', 1);
  expect(await slotsOf(page)).toEqual(SHOWN);
  for (let slot = 2; slot <= 5; slot += 1) await press('ArrowRight', slot);
  await press('s', 5);
  await press('Shift+ArrowLeft', 4);
  await expect(page.getByTestId('slot-4')).toHaveAccessibleName(/stressed$/);
  expect(await slotsOf(page)).toEqual(SHOWN.map((n) => (n === 5 ? 4 : n)));
  await press('Shift+ArrowRight', 5);
  await press('Backspace', 5);
  expect(await slotsOf(page)).toEqual(SHOWN.filter((n) => n !== 5));
});

test('the words stand in the slots and under the notes, and their number is counted', async ({
  page,
}) => {
  await openFresh(page);
  await page.goto('./#/flow/on/example');
  await expect(sheet(page)).toBeVisible();
  const count = page.getByTestId('flow-words-count');
  await expect(count).toContainText('They fit');
  const drawn = () =>
    page
      .getByTestId('flow-notes')
      .locator('svg text')
      .evaluateAll((all) => all.map((el) => el.textContent!.trim()).filter(Boolean));
  await expect
    .poll(async () => (await drawn()).slice(0, 4))
    .toEqual(['Four', 'beats', 'cut', 'in']);
  // A note for every syllable, in a wide window two bars to a line at most.
  const heads = page.getByTestId('flow-notes').locator('.abcjs-note');
  await expect(heads).toHaveCount(SHOWN.length);

  const words = page.getByTestId('flow-words');
  await words.fill('One two, three-four');
  await expect(count).toContainText('48 syllables fewer here than were tapped');
  await expect(page.getByTestId('slot-0')).toHaveText(/^One/);
  await expect(page.getByTestId('slot-2')).toHaveText(/^two$/);
  await expect(page.getByTestId('slot-3')).toHaveText(/^three/);
  await expect.poll(drawn).toEqual(expect.arrayContaining(['One', 'four']));
  await words.fill(`${EXAMPLE.words} And one more`);
  await expect(count).toContainText('3 syllables more here than were tapped');
  // A syllable that comes back does not take away what was typed since.
  await page.getByTestId('slot-3').click();
  await page.getByTestId('syllable-remove').click();
  await words.fill('Typed after that');
  await page.getByTestId('flow-undo').click();
  expect(await slotsOf(page)).toEqual(SHOWN);
  await expect(words).toHaveValue('Typed after that');
  // What was typed is there again after the app was closed in the middle of it.
  await words.fill('Only these');
  await expect.poll(async () => (await kept(page))?.words).toBe('Only these');
  await page.reload();
  await expect(words).toHaveValue('Only these');
  await words.fill('');
  await expect(count).toContainText('to-mor-row');
  await expect.poll(drawn).toEqual([]);
  await expect(heads).toHaveCount(SHOWN.length);
});

test('a flow is heard on its slots, slower, in part, without the drums, and as it was tapped', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installEar(page);
  await openFresh(page);
  await page.goto('./#/flow/on/example');
  await expect(sheet(page)).toBeVisible();
  // This is about the drum patterns, which have a speed for every flow. The example comes over a recorded beat.
  await page.getByTestId('beat-boombap').click();
  const hear = page.getByTestId('flow-hear');
  /** Long before it would have ended by itself. */
  const isStopped = () => expect(hear).toHaveAttribute('data-on', 'no', { timeout: 1500 });
  const slotsOfTaps = async () => {
    const { tones, taps, rounds } = await nextPiece(page);
    // Nobody hears a tune that is not there.
    expect(tones).toEqual([]);
    return { taps, rounds, times: taps.map(({ at }) => at - rounds[0]!.at) };
  };
  await expect(slotNow(page)).resolves.toEqual([]);

  // As fast as it is: 88 beats a minute, four bars. The drums stop with it.
  await page.getByTestId('hear-flow').click();
  await expect(hear).toHaveAttribute('data-on', 'yes');
  const all = await slotsOfTaps();
  near(all.times, inTime(SHOWN, 88));
  expect(all.rounds).toHaveLength(1);
  near([all.rounds[0]!.seconds, all.rounds[0]!.until - all.rounds[0]!.at], [960 / 88, 960 / 88]);
  near([all.rounds[0]!.from], [0]);
  // Stressed ones and rhymes come with the flat hand, the others with the tip of a finger.
  expect(all.taps.map(({ isHand }) => isHand)).toEqual(
    EXAMPLE.syllables.map(({ stress, rhyme }) => !!(stress || rhyme)),
  );
  // The light goes along, slot by slot.
  await expect.poll(async () => (await slotNow(page))[0] ?? -1).toBeGreaterThan(3);
  const now = (await slotNow(page))[0]!;
  await expect.poll(async () => (await slotNow(page))[0] ?? -1).toBeGreaterThan(now + 3);
  await page.getByTestId('hear-stop').click();
  await isStopped();
  await expect(slotNow(page)).resolves.toEqual([]);

  // Slower, and only the last two bars. It begins with them.
  await page.getByTestId('speed-75').click();
  await expect(page.getByTestId('speed-75')).toHaveText('66');
  await page.getByTestId('part-2').click();
  await sounded(page);
  await page.getByTestId('hear-flow').click();
  const slow = await slotsOfTaps();
  const last = SHOWN.filter((slot) => slot >= 32).map((slot) => slot - 32);
  near(slow.times, inTime(last, 66));
  // The beat has got as far in its round as it has when the whole flow is played.
  near([slow.rounds[0]!.seconds, slow.rounds[0]!.from], [960 / 66, 480 / 66]);
  // In the grid the light runs in the bars that sound.
  await expect.poll(async () => (await slotNow(page))[0] ?? -1).toBeGreaterThan(32);
  // Another speed stops it: what sounds is what stands there.
  await page.getByTestId('speed-100').click();
  await isStopped();
  await page.getByTestId('hear-flow').click();
  await expect(hear).toHaveAttribute('data-on', 'yes');
  // And so do other bars.
  await page.getByTestId('part-0').click();
  await isStopped();

  // Only the drums: a bar to get ready, and room for the words four times over.
  await sounded(page);
  await page.getByTestId('rap-it').click();
  const drums = await nextPiece(page);
  expect([drums.tones, drums.taps]).toEqual([[], []]);
  near([drums.rounds[0]!.until - drums.rounds[0]!.at], [(1 + 4 * 2) * (240 / 88)]);
  // The bar to get ready with is the one before: here the last of the round.
  near([drums.rounds[0]!.from], [3 * (240 / 88)]);
  await expect.poll(async () => (await slotNow(page))[0] ?? -1).toBeGreaterThan(1);
  await page.getByTestId('hear-stop').click();

  // Without them, only the syllables.
  await page.getByTestId('part-all').click();
  await page.getByTestId('hear-drums').uncheck();
  await sounded(page);
  await page.getByTestId('hear-flow').click();
  const bare = await nextPiece(page);
  expect(bare.rounds).toEqual([]);
  near(
    bare.taps.map(({ at }) => at - bare.taps[0]!.at),
    inTime(SHOWN, 88),
  );
  // It was never tapped, so there is no hand to be heard in it. A change stops it.
  await expect(page.getByTestId('hear-tapped')).toHaveCount(0);
  await page.getByTestId('slot-4').click();
  await isStopped();

  // It ends by itself. This one is two bars long, and was tapped by a hand that dragged.
  const offs = [12, -8, 30, 0, 25];
  const short: Flow = {
    title: 'Short',
    artist: '',
    words: '',
    made: 1,
    by: 'record',
    bpm: 150,
    cut: 4,
    bars: 1,
    syllables: [0, 3, 6, 8, 14].map((slot, i) => ({ slot, off: offs[i]! })),
  };
  await withDocs(page, [{ kind: 'flow', id: 'short', data: short }]);
  await page.goto('./#/flow/on/short');
  await expect(sheet(page)).toBeVisible();
  // One bar is not cut up any further.
  await expect(page.getByTestId('part-all')).toHaveCount(0);
  await sounded(page);
  await page.getByTestId('hear-flow').click();
  near((await slotsOfTaps()).times, inTime([0, 3, 6, 8, 14], 150));
  await expect(hear).toHaveAttribute('data-on', 'yes');
  await expect(hear).toHaveAttribute('data-on', 'no', { timeout: 4000 });
  await page.getByTestId('hear-tapped').check();
  // Played at 60 per cent a hand is as much later as everything else is.
  await page.getByTestId('speed-60').click();
  await sounded(page);
  await page.getByTestId('hear-flow').click();
  near(
    (await slotsOfTaps()).times,
    inTime([0, 3, 6, 8, 14], 90).map((t, i) => t + offs[i]! / 1000 / 0.6),
  );
  await page.getByTestId('slot-3').click();
  await expect(page.getByTestId('flow-picked')).toContainText(
    'Tapped 8 thousandths of a second before it.',
  );
});

test('a flow is tapped back: slowly at first, faster once it holds, and the best go is kept', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await installEar(page);
  await openFresh(page);
  // Fast, so that it is over soon.
  await withDocs(page, [
    { kind: 'flow', id: 'fast', data: { ...EXAMPLE, title: 'Fast', bpm: 160, made: 1 } },
  ]);
  await page.goto('./#/flow/on/fast');
  await page.getByTestId('to-tap-back').click();
  const says = page.getByTestId('flow-result');
  await expect(tapPage(page)).toHaveAttribute('data-phase', 'ready');
  // Two bars at a time, and slowly: that is where it begins.
  await expect(page.getByTestId('part-0')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('speed-60')).toHaveAttribute('aria-pressed', 'true');
  await expect(tapPage(page)).toHaveAttribute('data-bpm', '96');
  const first = SHOWN.filter((slot) => slot < 32);
  expect(await onsetsOf(page)).toEqual(inTime(first, 96).map((t) => Math.round(1000 * t)));

  const off = uneven(9, 26);
  const run = async (hits: (i: number) => boolean = () => true) => {
    const onsets = await onsetsOf(page);
    await page.getByTestId('start-run').click();
    await expect(tapPage(page)).toHaveAttribute('data-phase', 'count');
    await perform(
      page,
      'flow-tap',
      onsets.flatMap((at, i): TimedAction[] =>
        hits(i) ? [{ at: at + 10 + off(), kind: 'press', press: i % 2 ? 'j' : 'f' }] : [],
      ),
    );
    await expect(says).toBeVisible();
  };
  await sounded(page);
  await run();
  await expect(says).toContainText('26 of 26');
  await expect(says).toHaveAttribute('data-holds', 'yes');
  // The drums came in on the first beat, after a bar of clicks, and stopped with the last bar.
  const { rounds, tones, taps, clicks } = await sounded(page);
  expect(rounds).toHaveLength(1);
  near([rounds[0]!.until - rounds[0]!.at], [480 / 96]);
  expect(clicks).toHaveLength(4);
  near([rounds[0]!.at - clicks[0]!], [240 / 96]);
  // What is to be tapped is not played: only what says at the end that it went well.
  expect(taps).toEqual([]);
  expect(tones.every(({ at }) => at >= rounds[0]!.until)).toBe(true);

  await page.getByTestId('go-faster').click();
  await expect(tapPage(page)).toHaveAttribute('data-bpm', '120');
  await expect(tapPage(page)).toHaveAttribute('data-phase', 'ready');
  // Half of them missing: it says so, and offers the same speed again.
  await run((i) => i % 2 === 0);
  await expect(says).toContainText('13 of 26');
  await expect(says).toContainText('Once more at this speed');
  await expect(page.getByTestId('go-faster')).toHaveCount(0);
  await page.getByTestId('once-more').click();
  await expect(tapPage(page)).toHaveAttribute('data-bpm', '120');
  // A part of it is no go at the whole.
  await expect.poll(async () => (await kept(page))?.best).toBeUndefined();

  // Every bar, as fast as it is.
  await page.getByTestId('part-all').click();
  await page.getByTestId('speed-100').click();
  await run((i) => i !== 7);
  await expect(says).toContainText('51 of 52');
  await expect(says).toContainText('That is the whole flow, as fast as it goes.');
  await expect
    .poll(async () => (await kept(page))?.best)
    .toMatchObject({
      percent: 100,
      hits: 51,
      of: 52,
    });
  // A worse go changes nothing about the best one.
  await page.getByTestId('once-more').click();
  await run((i) => i % 2 === 1);
  await expect(says).toContainText('26 of 52');
  await page.getByTestId('page-back').click();
  const best = page.getByText('Your best so far: 51 of 52 syllables in time, at 100 per cent');
  await expect(best).toBeVisible();
  // A new title does not change what was tapped, and neither does a stress. Another rhythm does.
  await page.getByTestId('flow-title').fill('Faster');
  await page.getByTestId('slot-5').click();
  await page.getByTestId('syllable-stress').click();
  await expect(best).toBeVisible();
  await page.getByTestId('syllable-remove').click();
  await expect(best).toHaveCount(0);
});

test('before it is tapped back it can be heard, and a run can be broken off', async ({ page }) => {
  await installEar(page);
  await openFresh(page);
  await page.goto('./#/flow/on/example/tap');
  await expect(tapPage(page)).toHaveAttribute('data-phase', 'ready');
  await page.getByTestId('part-2').click();
  await page.getByTestId('speed-100').click();
  await sounded(page);
  await page.getByTestId('hear-run').click();
  await expect(tapPage(page)).toHaveAttribute('data-demo', 'yes');
  const { taps, rounds } = await nextPiece(page);
  const last = SHOWN.filter((slot) => slot >= 32).map((slot) => slot - 32);
  near(
    taps.map(({ at }) => at - rounds[0]!.at),
    inTime(last, 88),
  );
  // The note that sounds is marked, and later on another one.
  const marked = () =>
    page
      .getByTestId('flow-notes')
      .locator('.abcjs-note')
      .evaluateAll((all) => all.findIndex((el) => el.classList.contains('n-current')));
  await expect.poll(marked).toBeGreaterThan(0);
  const one = await marked();
  await expect.poll(marked).toBeGreaterThan(one);
  // It only shows how it goes: nothing is judged. And it can be stopped.
  await page.getByTestId('tap-stop').click();
  await expect(tapPage(page)).toHaveAttribute('data-phase', 'ready');
  await expect(page.getByTestId('flow-result')).toHaveCount(0);

  await sounded(page);
  await page.getByTestId('start-run').click();
  await expect(tapPage(page)).toHaveAttribute('data-phase', 'play', { timeout: 8000 });
  await page.getByTestId('tap-stop').click();
  await expect(tapPage(page)).toHaveAttribute('data-phase', 'ready');
  const broken = await sounded(page);
  expect(broken.rounds[0]!.until - broken.rounds[0]!.at).toBeLessThan(5);
  // A part without a syllable has nothing to be tapped.
  const empty: Flow = {
    ...EXAMPLE,
    made: 1,
    syllables: EXAMPLE.syllables.filter(({ slot }) => slot < 32),
  };
  await withDocs(page, [{ kind: 'flow', id: 'half', data: empty }]);
  await page.goto('./#/flow/on/half/tap');
  await page.getByTestId('part-2').click();
  await expect(page.getByTestId('start-run')).toBeDisabled();
  await expect(tapPage(page)).toContainText('There is no syllable in these bars.');
  // And an address that leads nowhere says so.
  await page.goto('./#/flow/on/nowhere/tap');
  await expect(page.getByTestId('no-flow')).toBeVisible();
  await page.goto('./#/flow/on/nowhere');
  await expect(page.getByTestId('no-flow')).toContainText('There is no such flow on this device.');
});

test('the lab is found from the first page, from Listen, and from its lesson', async ({ page }) => {
  await openFresh(page);
  await page.getByTestId('to-flow').click();
  await expect(page.getByTestId('flow')).toBeVisible();
  await page.getByTestId('to-flow-lesson').click();
  // The lesson’s last step says what to do now, and leads there.
  const step = page.getByTestId('lesson');
  await expect(step).toBeVisible();
  const place = page.getByTestId('to-place');
  for (let i = 0; i < 12 && !(await place.isVisible()); i += 1) {
    const guess = page.getByTestId('guess-skip');
    await ((await guess.isVisible()) ? guess : page.getByTestId('go-on')).click();
  }
  await expect(place).toHaveText('Go there: Rap flow lab');
  await place.click();
  await expect(page.getByTestId('flow')).toBeVisible();
  await page.goto('./#/listen');
  await page.getByTestId('to-flow').click();
  await expect(page.getByTestId('flow')).toBeVisible();
  // It is one of the parts of the app, and no longer one that is still to come.
  await page.goto('./#/roadmap');
  await expect(page.locator('a[href="#/flow"]').first()).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 664 } });

  test('both pads lie under the thumbs, a bar takes two rows, and nothing hangs over the side', async ({
    page,
  }) => {
    await openFresh(page);
    await page.goto('./#/flow');
    expect(await offTheSide(page)).toEqual([]);
    await page.goto('./#/flow/record');
    await stage(page, 'beat');
    expect(await offTheSide(page)).toEqual([]);
    const box = async (id: string) => (await page.getByTestId(id).boundingBox())!;
    const lies = await box('pad-beat');
    await beginIn(page, 200);
    await perform(page, 'flow-take', [
      ...beats(0, 8).map(({ at }) => ({ at, kind: 'tap' as const, pad: 'pad-beat' })),
    ]);
    await stage(page, 'known');
    // What is said over it has changed, and grown. The pad has not moved under the finger.
    expect(await box('pad-beat')).toEqual(lies);
    await expect(page.getByTestId('flow-reach')).toContainText('with two thumbs');
    await expect(page.locator('.for-keys, .flow-pads kbd').first()).toBeHidden();
    for (const id of ['pad-beat', 'pad-syllable']) {
      const { x, y, width, height } = await box(id);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(390);
      expect(y + height).toBeLessThanOrEqual(664);
      // Two thumbs find room on it, each from its own side.
      expect(width).toBeGreaterThan(300);
      expect(height).toBeGreaterThan(id === 'pad-syllable' ? 100 : 70);
    }
    // Pressing a pad with a finger is one tap, not two.
    const before = Number(await take(page).getAttribute('data-beats'));
    await page.getByTestId('pad-beat').tap();
    await expect(take(page)).toHaveAttribute('data-beats', String(before + 1));

    await page.goto('./#/flow/on/example');
    await expect(sheet(page)).toBeVisible();
    expect(await offTheSide(page)).toEqual([]);
    const [first, eighth, ninth] = [await box('slot-0'), await box('slot-7'), await box('slot-8')];
    expect(eighth.y).toBeCloseTo(first.y, 0);
    expect(ninth.y).toBeGreaterThan(first.y + first.height - 1);
    expect(ninth.x).toBeCloseTo(first.x, 0);
    // A finger can meet a slot, and what is done with it stands beside it.
    expect(first.width).toBeGreaterThan(30);
    expect(first.height).toBeGreaterThan(34);
    await page.getByTestId('slot-4').tap();
    await expect(page.getByTestId('flow-picked')).toContainText('Bar 1, 2');
    expect(await offTheSide(page)).toEqual([]);
    // The buttons for it are held at the foot of the screen, and never over the slot that was pressed.
    const isInView = (slot: number) =>
      page.getByTestId(`slot-${slot}`).evaluate((el) => {
        const { left, top, width, height } = el.getBoundingClientRect();
        const there = [0.1, 0.9].map((y) =>
          document.elementFromPoint(left + width / 2, top + y * height),
        );
        return there.every((found) => el.contains(found));
      });
    await expect.poll(() => isInView(4)).toBe(true);
    // All of it, but for the fraction of a pixel that letters of another width can add.
    const isWhole = { ratio: 0.99 };
    await expect(page.getByTestId('flow-tools')).toBeInViewport(isWhole);
    await page.getByTestId('slot-4').evaluate((el) => el.scrollIntoView());
    await page.getByTestId('slot-59').evaluate((el) => (el as HTMLElement).click());
    await expect(page.getByTestId('flow-picked')).toContainText('Bar 4, 3 a');
    await expect.poll(() => isInView(59)).toBe(true);
    await expect(page.getByTestId('flow-tools')).toBeInViewport(isWhole);
    // Half a bar on a line of notes, so that they can be read.
    await expect(page.getByTestId('flow-notes')).toHaveAttribute('data-bars-a-line', '0.5');
    await expect(page.getByTestId('flow-notes').locator('svg')).toBeVisible();

    await page.goto('./#/flow/on/example/tap');
    await expect(tapPage(page)).toHaveAttribute('data-phase', 'ready');
    expect(await offTheSide(page)).toEqual([]);
    await page.getByTestId('start-run').tap();
    await expect(tapPage(page)).toHaveAttribute('data-phase', 'play', { timeout: 10_000 });
    const pad = await box('tap-pad');
    expect(pad.y + pad.height).toBeLessThanOrEqual(664);
    // The notes that sound are in view, above the pad.
    const note = (await page.locator('.n-current').first().boundingBox())!;
    expect(note.y).toBeGreaterThan(0);
    expect(note.y + note.height).toBeLessThan(pad.y);
    await page.getByTestId('tap-stop').tap();
  });
});
