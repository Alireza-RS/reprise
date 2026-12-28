// The home page: what is planned for today, and a door to every part of the
// app. What stands beside the doors comes from the practice record, so these
// tests write a small record by hand and read them. Then the way through:
// every door, what opens over the page, and the way back.

import { expect, test, type Page } from '@playwright/test';
import { LOOKS } from '../src/app/looks';
import { HANDS_SETS } from '../src/content/hands';
import { LESSONS } from '../src/content/lessons';
import { SECTIONS } from '../src/content/places';
import { RHYTHM_SETS } from '../src/content/rhythms';
import { dayAfter } from '../src/engine/schedule/scheduler';
import { installClock, openFresh, storedEvents, wear, withLog, type StoredEvent } from './helpers';
import { installWeb } from './web';

/** A Wednesday. On the Sunday before it the clocks went forward. */
const TODAY = '2027-03-31';
const NOON = new Date(2027, 2, 31, 12);

/**
 * Two weeks of practice. Last week: sessions on Monday, Wednesday and Friday.
 * This week: a session on Monday, and a rhythm tapped on Tuesday outside one.
 */
function smallLog(): StoredEvent[] {
  const events: StoredEvent[] = [];
  const add = (back: number, type: string, data: Record<string, unknown>) => {
    const day = dayAfter(TODAY, -back);
    const [y, m, d] = day.split('-').map(Number) as [number, number, number];
    const n = events.length;
    events.push({
      id: `hand-${n}`,
      deviceId: 'by-hand',
      t: new Date(y, m - 1, d, 12, 0, n).getTime(),
      type,
      data: { ...data, ...(type === 'lesson' ? {} : { day }) },
    });
  };
  const tried = (back: number, skill: string, correct = true) =>
    add(back, 'attempt', { skill, drill: 'by-hand', correct, ms: 2000 });
  for (const back of [9, 7, 5, 2]) {
    tried(back, 'reading.treble.60');
    tried(back, 'keys.treble.60', back !== 7);
    if (back < 9) tried(back, 'song.stepping-stones.notes.1-2');
    if (back === 2) {
      tried(back, 'keys.treble.62', false);
      for (const step of [1, 2]) add(back, 'lesson', { lesson: 'staff', step });
    }
    add(back, 'session', { id: `s${back}`, seconds: 240, attempts: 4, right: 4, newSkills: 1 });
  }
  tried(1, 'rhythm.pulse');
  return events;
}

const card = (page: Page) => page.getByTestId('today-card');
const door = (page: Page, path: string) => page.getByTestId(`door-${path}`);

test('the doors say what the record says', async ({ page }) => {
  await installClock(page);
  await openFresh(page);
  await withLog(page, smallLog(), NOON);

  // Days remembered, worked out by hand. Reading C: 1 + 2 + 2 + 3. Its key: 1, a miss, then 1 + 3.
  // The song's opening: 1 + 2 + 3. The rhythm: 1.
  await expect(page.getByTestId('points')).toHaveText(/^20\s*days remembered$/);

  // The week: a tick for Monday's session, a dot for Tuesday, today still open.
  const now = (path: string) => door(page, path).locator('.door-now');
  await expect(now('week')).toHaveText('1 of 3');
  const boxes = page.getByTestId('part-progress').locator('.day-box');
  expect(await boxes.evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset.done))) //
    .toEqual(['yes', 'some', 'no', 'no', 'no', 'no', 'no']);
  await expect(boxes.nth(2)).toHaveClass(/today/);
  await expect(boxes.nth(2)).toHaveAttribute('data-day', TODAY);

  // The song: one part of five by its notes.
  const song = page.getByTestId('song-card-link');
  await expect(song).toContainText('Stepping Stones');
  await expect(song).toContainText('Next come bars 3 to 4. 1 of 5 parts are yours.');
  // Its own page says how far it has come, and what being fresh means: it was played two days ago and
  // is due in three more, so it is two fifths of the way to half gone.
  await song.click();
  const stands = page.getByTestId('song-stands');
  await expect(stands.locator('.gauge')).toHaveText([/1 of 5/, /0 of 5/, /80%/]);
  await expect(stands).toContainText('half');
  await page.goBack();

  // What has stuck: known out of met. The line under a door is as long as its numbers say.
  await expect(now('stuck')).toHaveText('4 of 5');
  const drawn = await door(page, 'stuck').evaluate((el) => {
    const { paddingLeft, paddingRight, width } = getComputedStyle(el);
    const line = el.querySelector('.door-share')!.getBoundingClientRect().width;
    return line / (parseFloat(width) - parseFloat(paddingLeft) - parseFloat(paddingRight));
  });
  expect(drawn).toBeCloseTo(0.8, 1);

  // No lesson has been read to its end, so its door says how many there are. One rhythm is known.
  await expect(now('why')).toHaveText(String(LESSONS.length));
  await expect(now('time')).toHaveText(`1 of ${RHYTHM_SETS.length + HANDS_SETS.length}`);
  // Nothing has been sung yet, and nothing is counted there. What is behind the door stands there all the same.
  await expect(now('voice')).toHaveCount(0);
  await expect(door(page, 'voice')).toContainText('Find your range');

  // Today: what is due comes back first. The rhythm of yesterday and the two keys are due.
  await expect(page.getByTestId('due-line')).toContainText('3 things to bring back');

  // The same numbers, taken apart, on the sheets.
  await page.goto('./#/week');
  const rows = page.getByTestId('week-row');
  await expect(rows).toHaveCount(2);
  expect(await rows.evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset.full))) //
    .toEqual(['no', 'yes']);
  const week = page.getByTestId('sheet-week');
  await expect(week).toContainText(
    '1 session this week, and 1 full week so far. 3 sessions make a full week, on any days.',
  );
  await expect(week.locator('ul.plain li')).toHaveText([
    'Monday: 1 session, 3 right of 4 tries, 1 new, 9 days remembered.',
    'Tuesday: 1 right of 1 try, 1 new, 1 day remembered.',
  ]);
  await page.goto('./#/stuck');
  await expect(page.getByTestId('held-days')).toHaveText('20');
  // Area by area, and only those that were met.
  const areas = page.getByTestId('sheet-stuck').locator('.gauge');
  await expect(areas).toHaveCount(4);
  await expect(areas.filter({ hasText: '1 known of 2 met' })).toHaveCount(1);
  await expect(areas.filter({ hasText: '1 known of 1 met' })).toHaveCount(3);
  // Five things on the ladder, by how long each waits now. Longest wait on top.
  expect(
    await page
      .getByTestId('ladder')
      .locator('li')
      .evaluateAll((all) => all.map((el) => Number(el.dataset.count))),
  ).toEqual([0, 0, 0, 0, 2, 0, 3]);
});

test('every part of the app has a door here, pressed anywhere on its line, and the page behind it is called the same', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await openFresh(page);
  const wanted = SECTIONS.flatMap(({ places }) => places);
  const shown = await page
    .locator('.board-grid .doors .door')
    .evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset.testid));
  expect(shown).toEqual(wanted.map(({ path }) => `door-${path}`));
  for (const { path, name, farsi, says } of wanted) {
    const line = door(page, path);
    await expect(line).toContainText(name);
    await expect(line).toContainText(says);
    // Not on its words: near the corner of its line.
    const box = (await line.boundingBox())!;
    await line.click({ position: { x: box.width - 6, y: box.height - 6 } });
    await expect(page, name).toHaveURL(new RegExp(`#/${path}$`));
    // (Over the home page lie the sheets of the last part. Their title is the only other one.)
    const title = page.locator('.sheet h1, main:not([inert]) h1');
    if (farsi) await expect(title).toHaveAccessibleName(farsi);
    else await expect(title, path).toHaveText(name);
    await page.goBack();
    await expect(page).toHaveURL(/#\/$|\/reprise\/$/);
    await expect(page.locator('.sheet')).toHaveCount(0);
  }
  // What has no line of its own among them.
  for (const [testId, there] of [
    ['song-card-link', 'song'],
    ['today-card-link', 'sheet-today'],
    ['link-setup', 'setup'],
    ['link-settings', 'settings'],
    ['start-session', 'session'],
  ] as const) {
    await page.getByTestId(testId).click();
    await expect(page.getByTestId(there), testId).toBeVisible();
    await page.goto('./#/');
    await expect(page.getByTestId('home')).toBeVisible();
  }
});

test('a song is a name typed into the first page away', async ({ page }) => {
  await installWeb(page);
  await openFresh(page);
  await page.getByTestId('find-box').fill('greensleeves');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/add\/greensleeves$/);
  await expect(page.getByTestId('which-song')).toHaveValue('greensleeves');
  await expect(page.getByTestId('results')).toContainText('Greensleeves');
});

test('what opens over the board closes again in every usual way, and the board is as it was left', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await installClock(page);
  await openFresh(page);
  await withLog(page, smallLog(), NOON);
  const link = door(page, 'stuck');
  const sheet = page.getByTestId('sheet-stuck');
  const scrolled = () => page.evaluate(() => Math.round(window.scrollY));

  const ways: Record<string, () => Promise<unknown>> = {
    'its button': () => page.getByTestId('sheet-close').click(),
    'the Escape key': () => page.keyboard.press('Escape'),
    'the back button': () => page.goBack(),
  };
  for (const [name, close] of Object.entries(ways)) {
    await link.click();
    await expect(sheet, name).toBeVisible();
    // The board stays where it was. The sheet starts at its own top, and what lies under it cannot be reached.
    const before = await scrolled();
    expect(before).toBeGreaterThan(300);
    expect(await page.locator('.sheet-over').evaluate((el) => el.scrollTop)).toBe(0);
    await expect(sheet).toBeFocused();
    await expect(page.getByTestId('home')).toHaveAttribute('inert', /.*/);
    await close();
    await expect(sheet, name).toHaveCount(0);
    await expect(page.getByTestId('home')).not.toHaveAttribute('inert', /.*/);
    // Back at the door it came out of, and at the same place on the page.
    await expect(link, name).toBeFocused();
    expect(Math.abs((await scrolled()) - before), name).toBeLessThanOrEqual(2);
  }

  // Beside the sheet, where the screen is wide enough to have a beside.
  await page.setViewportSize({ width: 1200, height: 800 });
  await link.click();
  await sheet.click({ position: { x: 200, y: 200 } });
  await expect(sheet).toBeVisible();
  await page.mouse.click(40, 400);
  await expect(sheet).toHaveCount(0);

  // Once it is closed the back button leads away from the board, and not into the sheet again.
  await page.goto('./#/songs');
  await page.goto('./#/');
  await door(page, 'week').click();
  await page.getByTestId('sheet-close').click();
  await expect(page.getByTestId('sheet-week')).toHaveCount(0);
  await page.goBack();
  await expect(page.getByTestId('songs')).toBeVisible();

  // Its address can be opened by itself. Then closing it shows the board.
  await page.goto('./#/today');
  await page.reload();
  await expect(page.getByTestId('sheet-today')).toBeVisible();
  await page.getByTestId('sheet-close').click();
  await expect(page.getByTestId('home')).toBeVisible();
  await expect(page.getByTestId('sheet-today')).toHaveCount(0);
});

test('today’s session is laid out before it starts, and is what then comes', async ({ page }) => {
  await installClock(page);
  await openFresh(page);
  await withLog(page, smallLog(), NOON);
  await page.getByTestId('today-card-link').click();
  const sheet = page.getByTestId('sheet-today');
  await expect(sheet).toContainText('3 things to bring back, then something new.');
  // Every part says what is in it, by name, and why it is there.
  const parts = await sheet.locator('.steps > li').evaluateAll((all) =>
    all.map((li) => ({
      id: (li as HTMLElement).dataset.testid,
      names: [...li.querySelectorAll('.names li')].map((n) => n.textContent),
      why: li.querySelector('p')!.textContent!.length,
    })),
  );
  expect(parts.map((part) => part.id)).toEqual(expect.arrayContaining(['part-review', 'part-new']));
  for (const part of parts) {
    expect(part.names.length, part.id).toBeGreaterThan(0);
    expect(part.why, part.id).toBeGreaterThan(40);
  }
  // The bars on the card are the same parts, and together they fill the session.
  const shares = await card(page)
    .locator('.gauge')
    .evaluateAll((all) => all.map((el) => Number((el as HTMLElement).dataset.share)));
  expect(shares.length).toBe(parts.length);
  expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 1);

  // (Not which notes will be asked for: their names are the answers.)
  const names = parts.flatMap((part) => part.names);
  expect(names).toContain('Find 2 notes on the keys');
  expect(names.join()).not.toMatch(/\b[A-G]\d\b/);

  await page.getByTestId('sheet-start').click();
  await expect(page.getByTestId('session')).toBeVisible();
  const first = names[0]!.replace(/\d+ notes/, 'a note');
  await expect(page.locator('.drill-top')).toContainText(first);
});

test('a new learner’s board has one thing to press, on the first screen of a phone and of a small laptop', async ({
  page,
}) => {
  for (const [width, height] of [
    [360, 640],
    [390, 664],
    [1280, 640],
  ] as const) {
    await page.setViewportSize({ width, height });
    await openFresh(page);
    await expect(card(page).locator('h2')).toHaveText('Your first session');
    const start = (await page.getByTestId('start-session').boundingBox())!;
    expect(start.y + start.height, `Start at ${width} by ${height}`).toBeLessThanOrEqual(height);
  }
  // Nothing is counted yet, and nothing pretends to be.
  await expect(page.getByTestId('points')).toHaveCount(0);
  await expect(door(page, 'week').locator('.door-now')).toHaveText('0 of 3');
  for (const path of ['stuck', 'guitar', 'time', 'voice', 'ear', 'listen'])
    await expect(door(page, path).locator('.door-now'), path).toHaveCount(0);
  await expect(page.getByTestId('song-card-link')).toContainText('It starts with bars 1 to 2.');
  // Looking around writes nothing into the record.
  for (const sheet of ['today', 'week', 'stuck']) {
    await page.goto(`./#/${sheet}`);
    await expect(page.getByTestId(`sheet-${sheet}`)).toBeVisible();
  }
  expect(await storedEvents(page)).toEqual([]);
});

/**
 * How clearly the arrow of a button stands out from the button, read from the
 * picture on the screen: its contrast, and how large it is.
 */
async function arrowOn(page: Page, testId: string) {
  const button = page.getByTestId(testId);
  // Where the word ends: the arrow is all there is to the right of it.
  const from = await button.evaluate((el) => {
    const word = document.createRange();
    word.selectNodeContents(el);
    return word.getBoundingClientRect().right - el.getBoundingClientRect().left;
  });
  const picture = (await button.screenshot({ animations: 'disabled' })).toString('base64');
  return page.evaluate(
    async ({ data, left }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = new OffscreenCanvas(image.width, image.height);
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);
      const light = (x: number, y: number) => {
        const [r, g, b] = [...context.getImageData(x, y, 1, 1).data].map((value) => {
          const c = value / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const ground = light(Math.round(left / 2 / 4), Math.round(image.height / 2));
      let best = 1;
      const [xs, ys]: [number[], number[]] = [[], []];
      for (let x = Math.ceil(left) + 1; x < image.width - 4; x += 1)
        for (let y = 4; y < image.height - 4; y += 1) {
          const ratio = contrast(light(x, y), ground);
          best = Math.max(best, ratio);
          if (ratio >= 4.5) {
            xs.push(x);
            ys.push(y);
          }
        }
      const span = (list: number[]) =>
        list.length ? Math.max(...list) - Math.min(...list) + 1 : 0;
      return { contrast: best, width: span(xs), height: span(ys) };
    },
    { data: picture, left: from },
  );
}

test('the arrow on Start is as clear as the word, in the light and in the dark', async ({
  page,
}) => {
  await openFresh(page);
  for (const look of LOOKS.filter(({ family }) => family === 'folio')) {
    await wear(page, look.id);
    for (const [path, button] of [
      ['', 'start-session'],
      ['practise/rhythm.pulse', 'start-run'],
      ['time', 'metro-toggle'],
    ] as const) {
      await page.goto(`./#/${path}`);
      await expect(page.getByTestId(button)).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const arrow = await arrowOn(page, button);
      const where = `${look.name}, ${path || 'the board'}`;
      expect(arrow.contrast, where).toBeGreaterThan(7);
      expect(arrow.width, where).toBeGreaterThanOrEqual(24);
      expect(arrow.height, where).toBeGreaterThanOrEqual(13);
    }
  }
});
