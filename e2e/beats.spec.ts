// The rap beats as somebody uses them: heard, looked at, taken apart, ironed
// flat, and put under a flow. What sounds is read off what the page gives to the
// browser's sound machine.

import { expect, test, type Page } from '@playwright/test';
import type { Flow } from '../src/engine/flow/flow';
import { GROOVES, grooveOf } from '../src/engine/flow/grooves';
import { installEar, madeAnew, nextPiece, sounded, type Sounded } from './ear';
import { sheet, stage } from './flow';
import { openFresh, storedDocs } from './helpers';

const beats = (page: Page) => page.getByTestId('beats');
const picture = (page: Page) => page.getByTestId('beat-picture');
/** The step that is lit, or -1 where nothing sounds. */
const lit = async (page: Page) => Number((await picture(page).getAttribute('data-at')) || -1);
/** One round is four bars of four beats. */
const roundAt = (bpm: number) => (16 * 60) / bpm;
/** The only thing that is new since the last time: one beat, and nothing else. */
const theBeat = async (page: Page): Promise<Sounded['rounds'][number]> => {
  const { rounds, tones, clicks } = await nextPiece(page);
  expect([tones.length, clicks.length, rounds.length]).toEqual([0, 0, 1]);
  // Drums go round on whole samples, so the sound card hands them on as they were worked out.
  expect(madeAnew(rounds[0]!)).toEqual([]);
  return rounds[0]!;
};
/** How far into its round a beat is at a moment, as a share of it. */
const shareAt = ({ at, from, seconds }: Sounded['rounds'][number], t: number) =>
  ((t - at + from) / seconds) % 1;

test('a beat is heard and seen, and changed while it plays: it goes on from where it is', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await installEar(page);
  await openFresh(page);
  await page.getByTestId('to-flow').click();
  for (const id of GROOVES)
    await expect(page.getByTestId(`beat-tile-${id}`)).toContainText(grooveOf(id).called);
  await page.getByTestId('beat-tile-trap').click();
  await expect(beats(page)).toHaveAttribute('data-beat', 'trap');
  await expect(page.getByTestId('beat-told')).toHaveText(grooveOf('trap').told);
  await expect(page.getByTestId('beat-trap')).toHaveAttribute('aria-pressed', 'true');

  // Nothing sounds before it is asked for, and nothing is lit.
  expect((await sounded(page)).rounds).toEqual([]);
  expect(await lit(page)).toBe(-1);
  await page.getByTestId('beat-play').click();
  await expect(beats(page)).toHaveAttribute('data-on', 'yes');
  const first = await theBeat(page);
  expect(first.seconds).toBeCloseTo(roundAt(70), 3);
  expect([first.from, first.until]).toEqual([0, Infinity]);
  expect(first.level).toBeGreaterThan(0.05);
  // The light runs, and the picture shows the bar it runs in.
  await expect.poll(() => lit(page)).toBeGreaterThan(17);
  await expect(page.getByTestId('beat-bar-2')).toHaveAttribute('aria-pressed', 'true');
  await expect(picture(page).locator('.beat-running').first()).toBeVisible();

  // Without the bass it is another sound, and goes on in the same place.
  await page.getByTestId('lane-bass').click();
  const thin = await theBeat(page);
  expect(thin.seconds).toBeCloseTo(first.seconds, 6);
  expect(thin.from / thin.seconds).toBeCloseTo(shareAt(first, thin.at), 2);
  expect(thin.level).toBeLessThan(0.93 * first.level);
  await expect(page.getByTestId('lane-bass')).toHaveAttribute('aria-pressed', 'false');
  await expect(picture(page).locator('[data-lane="Bass"] path')).toHaveCount(0);

  // Another beat has its own speed. It takes over at the same place of its round, and the bass stays out.
  await page.getByTestId('beat-old').click();
  const old = await theBeat(page);
  expect(old.seconds).toBeCloseTo(roundAt(104), 3);
  expect(old.from / old.seconds).toBeCloseTo(shareAt(thin, old.at), 2);
  await expect(page.getByTestId('lane-bass')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('beat-told')).toHaveText(grooveOf('old').told);

  // So does another speed.
  await page.getByTestId('beat-tempo').fill('80');
  const slow = await theBeat(page);
  expect(slow.seconds).toBeCloseTo(roundAt(80), 3);
  expect(slow.from / slow.seconds).toBeCloseTo(shareAt(old, slow.at), 2);

  await page.getByTestId('beat-stop').click();
  await expect(beats(page)).toHaveAttribute('data-on', 'no');
  await expect(page.getByTestId('beat-play')).toBeVisible();
  expect(await lit(page)).toBe(-1);
  // What is changed now makes no sound.
  await page.getByTestId('lane-bass').click();
  await page.getByTestId('beat-boombap').click();
  await page.waitForTimeout(500);
  expect((await sounded(page)).rounds).toEqual([]);

  // The choice is kept, and waits where a verse is rapped over it.
  await page.getByTestId('lane-keys').click();
  // It has to be written before the page goes.
  const keptOut = async () =>
    (await storedDocs(page, 'settings')).map(
      (doc) => (doc.data as { beat?: { without: string[] } }).beat?.without,
    );
  await expect.poll(keptOut).toContainEqual(['Keys']);
  await page.reload();
  await expect(beats(page)).toBeVisible();
  await expect(page.getByTestId('lane-keys')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('lane-bass')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('beat-west').click();
  await page.getByTestId('beats-to-drums').click();
  await stage(page, 'ready');
  await expect(page.getByTestId('beat-west')).toHaveAttribute('aria-pressed', 'true');
  await expect(picture(page).locator('[data-lane="Keys"]')).toHaveClass(/out/);
});

test('ironed flat the strokes stand on their steps, all as high as each other', async ({
  page,
}) => {
  await installEar(page);
  await openFresh(page);
  await page.goto('./#/flow/beats/boombap');
  await expect(beats(page)).toBeVisible();
  const strokes = () =>
    picture(page)
      .locator('[data-lane="Hi-hat"] rect:not(.beat-running)')
      .evaluateAll((all) =>
        all.map((one) => ({
          // Ten to a step.
          x: Number(one.getAttribute('x')) % 10,
          high: Number(one.getAttribute('height')),
        })),
      );
  const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
  const uneven = await strokes();
  expect(uneven.length).toBeGreaterThan(6);
  expect(spread(uneven.map(({ high }) => high))).toBeGreaterThan(5);
  await page.getByTestId('beat-play').click();
  const alive = await theBeat(page);

  await page.getByTestId('beat-even').check();
  const even = await theBeat(page);
  expect(even.level).not.toBeCloseTo(alive.level, 4);
  await expect
    .poll(async () => spread((await strokes()).map(({ high }) => high)))
    .toBeLessThan(0.01);
  await page.getByTestId('beat-straight').check();
  const flat = await theBeat(page);
  expect(flat.seconds).toBeCloseTo(alive.seconds, 6);
  await expect.poll(async () => spread((await strokes()).map(({ x }) => x))).toBeLessThan(0.01);
  // And back again: it is the beat it was.
  await page.getByTestId('beat-even').uncheck();
  await theBeat(page);
  await page.getByTestId('beat-straight').uncheck();
  expect((await theBeat(page)).level).toBeCloseTo(alive.level, 9);
  // While it plays the picture shows the bar that is heard, and the first one when it stops.
  await page.getByTestId('beat-stop').click();
  await expect.poll(strokes).toEqual(uneven);
  // Leaving the page leaves no beat behind.
  await page.getByTestId('beat-play').click();
  await expect(beats(page)).toHaveAttribute('data-on', 'yes');
  await page.getByTestId('page-home').click();
  await expect(page.getByTestId('home')).toBeVisible();
  expect((await theBeat(page)).until).toBeLessThan(Infinity);
});

test('a flow keeps the beat that is put under it, and it is heard over that one', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await installEar(page);
  await openFresh(page);
  await page.goto('./#/flow/on/example');
  await expect(sheet(page)).toBeVisible();
  const hear = page.getByTestId('flow-hear');
  // The example comes over the recorded beat that was written for it. A drum pattern is one press away.
  await expect(page.getByTestId('loop-skip-the-one')).toHaveAttribute('aria-pressed', 'true');
  await expect(hear.getByTestId('beat-picture')).toHaveCount(0);
  await page.getByTestId('beat-boombap').click();
  await expect(hear.getByTestId('beat-picture')).toHaveAttribute('data-beat', 'boombap');
  await page.getByTestId('hear-flow').click();
  const before = (await nextPiece(page)).rounds[0]!;
  // Another beat stops what sounds, is kept with the flow, and is what is heard from then on.
  await page.getByTestId('beat-drill').click();
  await expect(hear).toHaveAttribute('data-on', 'no', { timeout: 1500 });
  await expect(hear.getByTestId('beat-picture')).toHaveAttribute('data-beat', 'drill');
  await expect
    .poll(async () => ((await storedDocs(page, 'flow'))[0]?.data as Flow | undefined)?.beat)
    .toBe('drill');
  await sounded(page);
  await page.getByTestId('hear-flow').click();
  const after = (await nextPiece(page)).rounds[0]!;
  expect(after.level).not.toBeCloseTo(before.level, 3);
  // The light in the picture of the beat goes along with the one in the grid.
  await expect.poll(() => lit(page)).toBeGreaterThan(3);
  await page.reload();
  await expect(hear.getByTestId('beat-picture')).toHaveAttribute('data-beat', 'drill');
  await page.getByTestId('hear-drums').uncheck();
  await expect(hear.getByTestId('beat-picture')).toHaveCount(0);
  await page.getByTestId('hear-drums').check();
  await page.getByTestId('to-beats').click();
  await expect(beats(page)).toBeVisible();
});

test('before a verse is rapped the beat can be listened to, and starting begins it anew', async ({
  page,
}) => {
  await installEar(page);
  await openFresh(page);
  await page.goto('./#/flow/drums');
  await stage(page, 'ready');
  await page.getByTestId('flow-preview').click();
  await expect(page.getByTestId('flow-preview')).toHaveText('Stop the beat');
  const boombap = await theBeat(page);
  expect(boombap.seconds).toBeCloseTo(roundAt(90), 3);
  await page.getByTestId('beat-west').click();
  const west = await theBeat(page);
  expect(west.seconds).toBeCloseTo(roundAt(95), 3);
  await expect(page.locator('.flow-tempo')).toContainText('95 beats a minute');
  await page.getByTestId('flow-start').click();
  await stage(page, 'known');
  const rapped = await theBeat(page);
  expect([rapped.from, rapped.seconds]).toEqual([0, west.seconds]);
  await expect(page.getByTestId('flow-take')).toHaveAttribute('data-bpm', '95.00');
  await page.getByTestId('flow-over').click();
  await stage(page, 'ready');
  await expect(page.getByTestId('flow-preview')).toHaveText('Only hear the beat');
});

test.describe('without a connection', () => {
  // The copy the browser keeps of the whole app would answer in the place of the site.
  test.use({ serviceWorkers: 'block' });

  test('where the sounds cannot be fetched the page says so, and a second try fetches them', async ({
    page,
  }) => {
    await installEar(page);
    await openFresh(page);
    const sounds = /\/assets\/sounds-.*\.js/;
    await page.route(sounds, (route) => route.abort());
    await page.goto('./#/flow/drums');
    await stage(page, 'ready');
    await expect(page.getByTestId('no-beat')).toHaveCount(0);
    await page.getByTestId('flow-start').click();
    await expect(page.getByTestId('no-beat')).toContainText('could not be fetched');
    await stage(page, 'ready');
    // A flow is heard without its beat, and tapped back to a metronome.
    await page.goto('./#/flow/on/example');
    await expect(sheet(page)).toBeVisible();
    await page.getByTestId('beat-boombap').click();
    await page.getByTestId('rap-it').click();
    await expect(page.getByTestId('no-beat')).toBeVisible();
    await expect(page.getByTestId('flow-hear')).toHaveAttribute('data-on', 'no');
    await page.getByTestId('hear-flow').click();
    const bare = await nextPiece(page);
    expect(bare.rounds).toEqual([]);
    expect(bare.taps.length).toBeGreaterThan(40);
    await page.getByTestId('hear-stop').click();

    await page.unroute(sounds);
    await sounded(page);
    await page.getByTestId('hear-flow').click();
    await expect.poll(async () => (await sounded(page)).rounds.length).toBe(1);
    await expect(page.getByTestId('no-beat')).toHaveCount(0);
  });
});
