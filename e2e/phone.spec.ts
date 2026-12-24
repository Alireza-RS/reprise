// A phone in the hand. What is pressed in a drill is on the screen from the
// moment the drill opens, the notes stand above it where they can be read, and
// nothing a finger may be on moves until the drill is over.

import { expect, test, type Page } from '@playwright/test';
import {
  answerDrill,
  choose,
  chunkNotes,
  keptSettings,
  openFresh,
  perform,
  skillTimeline,
  type TimedAction,
} from './helpers';

test.use({ isMobile: true, hasTouch: true });

/** Phones, by width and height as the page sees them, and the size of the letters in percent. */
const PHONES = [
  [390, 664, 100],
  [360, 640, 100],
  [360, 640, 140],
] as const;

/** Not every phone has the same letters: on the first of these they are wider. */
const WIDE = '* { letter-spacing: 0.08em; }';

const TUNE = 'song.small-waltz';

async function onPhone(
  page: Page,
  [width, height, textSize]: readonly [width: number, height: number, textSize: number],
) {
  await page.setViewportSize({ width, height });
  await openFresh(page);
  // Settings outlive a fresh start, those of the phone before this one too.
  if (((await keptSettings(page)).textSize ?? 100) !== textSize) await choose(page, { textSize });
  if (width === PHONES[0][0]) await page.addStyleTag({ content: WIDE });
}

/**
 * How much of an element can be seen and pressed: the share of it that lies
 * on the screen, and whether a finger on its middle would meet it.
 */
async function within(page: Page, testId: string) {
  return page.getByTestId(testId).evaluate((el) => {
    const box = el.getBoundingClientRect();
    const seen = Math.min(box.bottom, innerHeight) - Math.max(box.top, 0);
    const middle = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return { share: Math.max(0, seen) / box.height, met: el.contains(middle) };
  });
}

interface Watched {
  /** How far what is pressed moved up or down while it was watched, in pixels. */
  moved: number;
  /** How far the lights that show the beat moved from side to side. */
  swayed: number;
  /** How many frames had a note to play marked in the notes. */
  marked: number;
  /** The longest time in a row in which that note could not be seen, in milliseconds. */
  blind: number;
}

/** Watches a drill from inside the page, frame by frame, until `watched` is asked for. */
function watch(page: Page, pressed: string): Promise<void> {
  return page.evaluate((selector) => {
    const tops: number[] = [];
    const lefts: number[] = [];
    let [marked, blind, since, going] = [0, 0, NaN, true];
    const look = () => {
      if (!going) return;
      const dock = document.querySelector('.dock');
      const key = document.querySelector(selector);
      if (key) tops.push(key.getBoundingClientRect().top);
      const lights = document.querySelector('.dock .beat-lights');
      if (lights) lefts.push(lights.getBoundingClientRect().left);
      const cue = document.querySelector('.notation .n-cue-current');
      if (cue && dock) {
        marked += 1;
        const box = cue.getBoundingClientRect();
        const strip = cue.closest('.notation')!.getBoundingClientRect();
        const shows =
          box.top >= Math.max(0, strip.top) - 1 &&
          box.bottom <= Math.min(strip.bottom, dock.getBoundingClientRect().top) + 1;
        const now = performance.now();
        if (shows) since = NaN;
        else {
          if (Number.isNaN(since)) since = now;
          blind = Math.max(blind, now - since);
        }
      }
      requestAnimationFrame(look);
    };
    look();
    const span = (list: number[]) => (list.length ? Math.max(...list) - Math.min(...list) : 0);
    (window as unknown as { __watched: () => Watched }).__watched = () => {
      going = false;
      return { moved: span(tops), swayed: span(lefts), marked, blind };
    };
  }, pressed);
}

const watched = (page: Page) =>
  page.evaluate(() => (window as unknown as { __watched: () => Watched }).__watched());

/** The verdict and the way on, once the drill is over. */
async function verdictShows(page: Page, where: string) {
  await expect(page.getByTestId('outcome'), where).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.verdict'), where).toBeInViewport({ ratio: 0.9 });
  await expect(page.getByTestId('next'), where).toBeInViewport({ ratio: 1 });
  expect((await within(page, 'next')).met, where).toBe(true);
}

test('the buttons at the top of a page keep to one row and to the size of a finger, whatever the page before is called', async ({
  page,
}) => {
  for (const phone of [[320, 568, 100], [320, 568, 140], ...PHONES] as const) {
    await onPhone(page, phone);
    if (phone[0] !== PHONES[0][0]) await page.addStyleTag({ content: WIDE });
    for (const from of ['setup', 'listen', 'roadmap', 'settings']) {
      const where = `from ${from} on ${phone.join(' by ')}`;
      for (const [path, name] of [
        ['', 'home'],
        [from, from],
        ['about', 'about'],
      ]) {
        await page.goto(`./#/${path}`);
        await expect(page.getByTestId(name!), where).toBeVisible();
      }
      const buttons = await page
        .locator('.page-row :is(.back, .corner)')
        .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
      expect(buttons.length, where).toBe(4);
      const tops = buttons.map((box) => Math.round(box.top));
      expect(Math.max(...tops) - Math.min(...tops), where).toBe(0);
      for (const box of buttons) {
        expect(Math.min(box.width, box.height), where).toBeGreaterThanOrEqual(44);
        expect(box.right, where).toBeLessThanOrEqual(phone[0]);
      }
      // In order, with room between them, and with the name whole.
      const sides = buttons.sort((a, b) => a.left - b.left);
      for (const [i, box] of sides.entries())
        if (i > 0) expect(box.left - sides[i - 1]!.right, where).toBeGreaterThan(4);
      const isCut = await page
        .locator('.back-to')
        // With the largest letters the name is only there to be read out.
        .evaluate((el) => el.clientWidth > 1 && el.scrollWidth > el.clientWidth);
      expect(isCut, where).toBe(false);
    }
  }
});

test('every drill opens at its beginning, with what is pressed on the screen', async ({ page }) => {
  for (const phone of PHONES) {
    await onPhone(page, phone);
    for (const [path, ...pressed] of [
      ['rhythm.pulse', 'start-run', 'hear-run'],
      [`${TUNE}.time.0-4`, 'start-run', 'hear-run', 'key-60'],
      // It opens with a word about the cable. In the largest letters that leaves room for Start alone.
      [`${TUNE}.chords.0-4`, 'start-run', ...(phone[2] > 100 ? [] : ['hear-run'])],
      [`${TUNE}.notes.0-4`, 'listen', 'key-60'],
    ]) {
      const where = `${path} on ${phone.join(' by ')}`;
      // From far down another page.
      await page.goto('./#/roadmap');
      await page.evaluate(() => window.scrollTo(0, 900));
      await page.goto(`./#/practise/${path}`);
      await expect(page.locator('.drill'), where).toBeVisible();
      await expect(page.locator('.notation svg').first(), where).toBeVisible();
      expect(await page.evaluate(() => window.scrollY), where).toBe(0);
      await expect(page.locator('.drill-top'), where).toBeInViewport({ ratio: 1 });
      for (const id of pressed)
        expect(await within(page, id), `${id}, ${where}`).toEqual({ share: 1, met: true });
    }
  }
});

test('in a session, each new thing begins at its own top, however far down the one before it was read', async ({
  page,
}) => {
  await onPhone(page, [360, 640, 100]);
  await page.getByTestId('start-session').tap();
  const drill = page.getByTestId('drill');
  let longer = 0;
  for (let i = 0; i < 6; i += 1) {
    await expect(drill).toBeVisible();
    expect(await page.evaluate(() => window.scrollY), `at the start of number ${i + 1}`).toBe(0);
    const [skill, kind] = await Promise.all(
      ['data-skill', 'data-drill'].map((name) => drill.getAttribute(name)),
    );
    const asked = await answerDrill(page, skill!, kind!, false);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    if (await page.evaluate(() => window.scrollY > 40)) longer += 1;
    // The way on, before the app takes it by itself.
    if (asked) await page.getByTestId('next').click();
    await expect(page.getByTestId('outcome')).toHaveCount(0);
  }
  expect(longer).toBeGreaterThan(2);
});

test('while the beat runs, the notes stand above the keys and the keys stay under the fingers', async ({
  page,
}) => {
  test.setTimeout(120_000);
  for (const phone of PHONES) {
    const where = phone.join(' by ');
    await onPhone(page, phone);
    await page.goto(`./#/practise/${TUNE}.time.0-4`);
    const drill = page.getByTestId('drill-play-time');
    await expect(page.locator('.notation svg').first()).toBeVisible();
    const timeline = skillTimeline(
      `${TUNE}.time.0-4`,
      Number(await drill.getAttribute('data-bpm')),
    );
    await watch(page, '[data-testid="key-60"]');
    await page.getByTestId('start-run').tap();
    const actions: TimedAction[] = timeline.onsets.map((onset) => ({
      at: onset.ms,
      kind: 'key',
      midi: onset.midi!,
    }));
    await perform(page, 'drill-play-time', actions.slice(0, -1));
    const seen = await watched(page);
    expect(seen.marked, where).toBeGreaterThan(60);
    expect(seen.moved, where).toBeLessThanOrEqual(1);
    // From counting in to playing, the word beside the lights changes and the lights stay.
    expect(seen.swayed, where).toBeLessThan(0.1);
    expect(seen.blind, where).toBeLessThan(700);
    await perform(page, 'drill-play-time', actions.slice(-1));
    await verdictShows(page, where);
  }
});

test('in a tune that waits for each note, the note to play is in sight every time', async ({
  page,
}) => {
  for (const phone of PHONES) {
    const where = phone.join(' by ');
    await onPhone(page, phone);
    // A whole tune at once: more lines of notes than there is room for.
    const skill = 'song.five-finger-walk.notes.1-16';
    await page.goto(`./#/practise/${skill}`);
    await expect(page.locator('.notation svg').first(), where).toBeVisible();
    const more = await page
      .locator('.notation')
      .first()
      .evaluate((el) => el.scrollHeight - el.clientHeight);
    expect(more, where).toBeGreaterThan(40);
    const notes = chunkNotes(skill);
    await watch(page, '.dock .keys');
    // A wrong key first: what is said about it takes no room away from the notes.
    const dockTop = () => page.locator('.dock').evaluate((el) => el.getBoundingClientRect().top);
    const before = await dockTop();
    await page.getByTestId(`key-${notes[0]! === 71 ? 69 : 71}`).tap();
    await expect(page.getByTestId('slip'), where).toBeVisible();
    if (phone[2] === 100) expect(await dockTop(), where).toBe(before);
    for (const midi of notes.slice(0, -1)) {
      await page.getByTestId(`key-${midi}`).tap();
      await page.waitForTimeout(60);
    }
    const seen = await watched(page);
    expect(seen.marked, where).toBeGreaterThan(60);
    expect(seen.moved, where).toBeLessThanOrEqual(1);
    expect(seen.blind, where).toBeLessThan(700);
    await page.getByTestId(`key-${notes.at(-1)!}`).tap();
    await verdictShows(page, where);
  }
});

test('the pad for tapping a rhythm appears under the thumb and stays there', async ({ page }) => {
  for (const phone of PHONES) {
    const where = phone.join(' by ');
    await onPhone(page, phone);
    await page.goto('./#/practise/rhythm.pulse');
    await expect(page.locator('.notation svg').first()).toBeVisible();
    await watch(page, '[data-testid="tap-pad"]');
    await page.getByTestId('start-run').tap();
    await expect(page.getByTestId('tap-pad')).toBeVisible();
    expect(await within(page, 'tap-pad'), where).toEqual({ share: 1, met: true });
    // Through the count-in and well into the rhythm.
    await expect(page.locator('.notation .n-cue-current'), where).toHaveCount(1);
    await page.waitForTimeout(1200);
    const seen = await watched(page);
    expect(seen.moved, where).toBeLessThanOrEqual(1);
    expect(seen.swayed, where).toBeLessThan(0.1);
    expect(seen.blind, where).toBeLessThan(700);
  }
});
