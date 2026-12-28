// What goes round among the songs: a beat with a switch for each instrument,
// also while it plays, words spoken over one of them, and a sound file of the
// learner's own. And the words of any song as they come, in the search as well.

import { expect, test, type Page } from '@playwright/test';
import type { OwnBeat } from '../src/engine/beats/beats';
import { installEar, madeAnew, sounded, type Sounded } from './ear';
import { openFresh, storedDocs, withDocs } from './helpers';
import { madeUpBeat, madeUpFlow } from './madeup';
import { wavOf } from './records';
import { installRoom, recordedSound, recordStart } from './room';

const bar = (page: Page) => page.getByTestId('now-playing');
const button = (page: Page) => page.getByTestId('play-round');

/** Has whatever the page shows played, and gives what the sound card was handed for it: so many recordings, all from the same moment on. */
async function started(page: Page, layers: number): Promise<Sounded['rounds']> {
  let going: Sounded['rounds'] = [];
  await expect(async () => {
    const { rounds } = await sounded(page);
    going = [...going, ...rounds].filter(({ until }) => until === Infinity);
    expect(going).toHaveLength(layers);
  }).toPass();
  expect(new Set(going.map(({ at }) => at)).size).toBe(1);
  // One that is handed over too late begins late, and is out of step with the others for good.
  for (const { made, at } of going) expect(made).toBeLessThan(at);
  return going;
}

/** How loud the page is for a while. */
async function loudFor(page: Page, ms: number): Promise<number> {
  await recordStart(page);
  await page.waitForTimeout(ms);
  return (await recordedSound(page)).peak;
}

test('a beat goes round, each of its instruments can be switched off while it plays, and it stays while the page changes', async ({
  page,
}) => {
  await installRoom(page, { gain: 0 });
  await installEar(page);
  await openFresh(page);
  await page.goto('./#/songs');
  await page.getByTestId('beat-dark-trap').click();
  await expect(page.getByTestId('beat')).toContainText('70 beats a minute');
  // A switch can be used before it plays, and holds.
  await page.getByTestId('part-flute').click();
  await button(page).click();
  for (const round of await started(page, 8)) {
    // Its own recordings are heard as they are: the sound card makes no sample of them anew.
    expect(madeAnew(round)).toEqual([]);
    expect(round.seconds - round.start).toBeCloseTo((32 * 60) / 70, 3);
  }
  await expect(bar(page).getByTestId('part-flute')).toHaveAttribute('aria-pressed', 'false');
  await expect(bar(page).getByTestId('lit').first()).toBeVisible();
  expect(await loudFor(page, 1200)).toBeGreaterThan(0.1);
  // With all of them off it goes on without a sound, and none of them lights up. The first that is on again is heard at once.
  await page.getByTestId('parts-none').click();
  await expect(bar(page).getByTestId('lit')).toHaveCount(0);
  await page.waitForTimeout(200);
  expect(await loudFor(page, 800)).toBeLessThan(1e-4);
  await page.getByTestId('part-hats').click();
  expect(await loudFor(page, 1200)).toBeGreaterThan(0.005);

  await page.goto('./#/about');
  await expect(page.getByTestId('now-title')).toHaveText('Dark trap');
  expect((await sounded(page)).rounds).toEqual([]);
  await page.getByTestId('now-stop').click();
  await expect(bar(page)).toHaveCount(0);
  // It is remembered who was off.
  await page.goto('./#/beat/dark-trap');
  await expect(page.getByTestId('part-hats')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('part-kick')).toHaveAttribute('aria-pressed', 'false');
});

test('the line and the lights go by what is heard, on a device whose sound comes late', async ({
  page,
}) => {
  const LATE = 0.3;
  await page.addInitScript((late) => {
    Object.defineProperty(AudioContext.prototype, 'outputLatency', { get: () => late });
  }, LATE);
  await installRoom(page, { gain: 0 });
  await installEar(page);
  await openFresh(page);
  await page.goto('./#/beat/dark-trap');
  await button(page).click();
  const [{ at: begun }] = (await started(page, 8)) as [Sounded['rounds'][number]];
  // Each time a stroke lights up: where the stroke, the line and the sound are, in seconds.
  const seen = await bar(page).evaluate(
    async (box, long) => {
      const w = window as unknown as { __audioNow: () => number };
      const row = box.querySelector('[data-testid="part-hats"]')!.closest('.part-row')!;
      const line = box.querySelector<HTMLElement>('.rows-now i')!;
      const all: { stroke: number; line: number; made: number }[] = [];
      let before = NaN;
      const until = performance.now() + 3000;
      while (performance.now() < until) {
        await new Promise((done) => requestAnimationFrame(done));
        const newest = /.*M([\d.]+)/.exec(row.querySelector('.part-lit')?.getAttribute('d') ?? '');
        if (!newest || Number(newest[1]) === before) continue;
        before = Number(newest[1]);
        const page = row.querySelector('.part-bars')!.getAttribute('d')!.match(/M/g)!.length * long;
        const share = Number(/\(([\d.]+)%/.exec(line.style.transform)![1]) / 100;
        all.push({
          stroke: (before / 1000) * page,
          line: share * page,
          made: w.__audioNow() % page,
        });
      }
      return all;
    },
    (4 * 60) / 70,
  );
  expect(seen.length).toBeGreaterThan(5);
  // (The first may have been alight for a while when it was looked for.)
  for (const { stroke, line, made } of seen.slice(1)) {
    expect(line - stroke).toBeGreaterThan(-0.01);
    expect(line - stroke).toBeLessThan(0.06);
    expect(Math.abs(made - begun - line - LATE)).toBeLessThan(0.05);
  }
});

test('a verse of an earlier version is among the songs, lights up over its beat, and can be changed, removed and put back', async ({
  page,
}) => {
  await installEar(page);
  await openFresh(page);
  await withDocs(page, [
    { kind: 'flow', id: 'a', data: madeUpFlow(12, { beat: 'dark-trap', bpm: 70 }) },
  ]);
  // Its old address leads to it.
  await page.goto('./#/flow/on/a');
  await expect(page).toHaveURL(/#\/song\/flow-a$/);
  await expect(page.getByTestId('verse')).toContainText('Nobody Inparticular');
  await expect(page.getByTestId('under-dark-trap')).toHaveAttribute('aria-pressed', 'true');
  await button(page).click();
  await started(page, 8);
  // Its first two bars begin with "glass", and a word of two syllables comes later.
  await expect(page.getByTestId('word-now')).toHaveText(/glass|win|dow/);
  await expect(page.getByTestId('words')).toHaveAttribute('data-row', '1', { timeout: 6000 });
  // Another beat under it plays at once.
  await page.getByTestId('under-hard-piano').click();
  await started(page, 7);
  await expect(page.getByTestId('verse')).toContainText('percent slower than it was recorded');
  expect((await storedDocs(page, 'flow')).map(({ id }) => id)).toEqual(['a']);

  await page.getByTestId('remove-song').click();
  await page.getByTestId('confirm-remove').click();
  await expect(page.getByTestId('songs')).toBeVisible();
  await expect(bar(page)).toHaveCount(0);
  await expect(page.getByTestId('song-flow-a')).toHaveCount(0);
  await page.getByTestId('put-back').click();
  await page.getByTestId('song-flow-a').click();
  await expect(page.getByTestId('under-hard-piano')).toHaveAttribute('aria-pressed', 'true');
  // The one that comes with the app is there too, and its notes can be changed like those of any song.
  await page.goto('./#/song/flow-example');
  await expect(page.getByTestId('verse')).toContainText('Skip the one');
  await page.getByTestId('change-notes').click();
  await expect(page.getByTestId('editor')).toHaveAttribute('data-notes', 'yes');
});

test('a sound file of your own goes round from its first bar line to its last, and goes again with its file', async ({
  page,
}) => {
  await installEar(page);
  await openFresh(page);
  await page.goto('./#/bring');
  const file = page.getByTestId('beat-file');
  await file.setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('These are words, not sound.'),
  });
  await expect(page.getByTestId('beat-said')).toContainText('could not be read as sound');
  // Eight bars at 100, cut to the sample: all of the file goes round.
  await file.setInputFiles({
    name: 'my_first beat.wav',
    mimeType: 'audio/wav',
    buffer: wavOf(madeUpBeat(100), 22_050),
  });
  await expect(page.getByTestId('beat')).toContainText('100 beats a minute', { timeout: 30_000 });
  await expect(page.getByTestId('beat-title')).toHaveValue('My first beat');
  await button(page).click();
  const [round] = await started(page, 1);
  expect(madeAnew(round!)).toEqual([]);
  expect([round!.start, round!.seconds, round!.from]).toEqual([0, 19.2, 0]);
  await page.getByTestId('now-stop').click();
  const [doc] = await storedDocs(page, 'beat');
  expect(doc!.data as OwnBeat).toMatchObject({ title: 'My first beat', bpm: 100, first: 0 });

  await page.getByTestId('beat-title').fill('Glass and rain');
  await page.getByTestId('beat-title').press('Enter');
  await page.goto('./#/songs');
  await expect(page.getByTestId(`beat-own-${doc!.id}`)).toContainText('Glass and rain');
  await page.getByTestId(`beat-own-${doc!.id}`).click();
  await page.getByTestId('remove-song').click();
  await page.getByTestId('confirm-remove').click();
  await expect(page.getByTestId('beats-card')).not.toContainText('Glass and rain');
  expect(await storedDocs(page, 'beat')).toEqual([]);
});

test.describe('on a line that fails', () => {
  test.use({ serviceWorkers: 'block' });
  test('a beat whose sound cannot be fetched says so, and plays when it is asked for again', async ({
    page,
  }) => {
    await installEar(page);
    await openFresh(page);
    const oneOfThem = /skip-the-one-bass/;
    await page.route(oneOfThem, (route) => route.abort());
    await page.goto('./#/beat/skip-the-one');
    await button(page).click();
    await expect(page.getByTestId('sounds-line')).toContainText('Press play once more');
    expect((await sounded(page)).rounds).toEqual([]);
    await page.unroute(oneOfThem);
    await page.getByTestId('now-pause').click();
    await started(page, 6);
    await expect(page.getByTestId('sounds-line')).toHaveCount(0);
  });
});

const SUNG = `X:1
T:Slow hands
C:Nobody Inparticular
M:3/4
L:1/4
Q:1/4=160
K:G
D | G2 B/G/ | B2 A | G2 E | D2 D |
w: Oh win- dow_ glass, and riv- er stone, the
G2 B/G/ | B2 A | d3- | d2 B |
w: morn- ing_ comes, and I am__ still
d2 B/G/ | B2 A | G2 E | D2 D |
w: here a-_ lone, a light goes out, a
G2 B/G/ | B2 A | G3- | G2 |]
w: door swings_ wide, and I__
`;

test('the words of a sung song light up as they come: under the notes before it is added, and in a picture of their own after', async ({
  page,
}) => {
  await openFresh(page);
  await page.goto('./#/bring');
  await page.getByTestId('song-file').setInputFiles({
    name: 'slow-hands.abc',
    mimeType: 'text/plain',
    buffer: Buffer.from(SUNG),
  });
  const notes = page.getByTestId('sheet-offer').locator('.notation');
  await expect(notes).toContainText('stone');
  await page.getByTestId('now-pause').click();
  await expect(notes.locator('.n-lit').first()).toHaveText(/\w/);
  await page.getByTestId('add-practise').click();
  const words = page.getByTestId('words');
  await expect(words).toContainText('stone');
  await page.getByTestId('play-song').click();
  await expect(words).toHaveAttribute('data-live', 'yes');
  await expect(words.getByTestId('word-now')).toHaveText(/\w/);
  await expect(words).toHaveAttribute('data-row', '1', { timeout: 10_000 });
  // A line of it that is pressed is where it goes on.
  await words.getByTestId('words-row').last().click();
  await expect(words).toHaveAttribute('data-row', '2');
});
