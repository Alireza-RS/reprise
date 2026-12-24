// The home page: a board of cards. What the cards say comes from the practice
// record, so these tests write a small record by hand and read the cards. Then
// the way through the board: every card, what opens over it, and the way back.

import { expect, test, type Page } from '@playwright/test';
import { LOOKS } from '../src/app/looks';
import { LESSONS } from '../src/content/lessons';
import { RHYTHM_SETS } from '../src/content/rhythms';
import { dayAfter } from '../src/engine/schedule/scheduler';
import { installClock, openFresh, storedEvents, wear, withLog, type StoredEvent } from './helpers';
import { withPrefs, withRange } from './voice';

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

const card = (page: Page, name: string) => page.getByTestId(`${name}-card`);

test('the cards say what the record says', async ({ page }) => {
  await installClock(page);
  await openFresh(page);
  await withLog(page, smallLog(), NOON);

  // Days remembered, worked out by hand. Reading C: 1 + 2 + 2 + 3. Its key: 1, a miss, then 1 + 3.
  // The song's opening: 1 + 2 + 3. The rhythm: 1.
  await expect(page.getByTestId('points')).toHaveText(/^20\s*days remembered$/);

  // The week: a tick for Monday's session, a dot for Tuesday, today still open.
  await expect(card(page, 'week').locator('h2')).toHaveText('1 of 3 sessions');
  await expect(page.getByTestId('week-line')).toHaveText(
    '1 session this week. Three make a full week, on any days. Full weeks so far: 1.',
  );
  const boxes = card(page, 'week').locator('.day-box');
  expect(await boxes.evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset.done))) //
    .toEqual(['yes', 'some', 'no', 'no', 'no', 'no', 'no']);
  await expect(boxes.nth(2)).toHaveClass(/today/);
  await expect(boxes.nth(2)).toHaveAttribute('data-day', TODAY);

  // The song: one part of five by its notes, none in time. Played two days ago and due in three more,
  // so two fifths of the way to half gone.
  await expect(card(page, 'song').locator('h2')).toHaveText('Stepping Stones');
  await expect(card(page, 'song')).toContainText('Next come bars 3 to 4.');
  const bar = (name: string) => card(page, 'song').locator('.gauge', { hasText: name });
  await expect(bar('Note by note')).toContainText('1 of 5');
  await expect(bar('Note by note')).toHaveAttribute('data-share', '0.200');
  await expect(bar('In time')).toHaveAttribute('data-share', '0.000');
  await expect(page.getByTestId('song-fresh')).toContainText('80%');
  // A bar is as long as its number says.
  const drawnShare = (name: string) =>
    bar(name)
      .locator('.gauge-track')
      .evaluate((track) => {
        const fill = track.querySelector('i')!.getBoundingClientRect().width;
        return fill / track.getBoundingClientRect().width;
      });
  expect(await drawnShare('Note by note')).toBeCloseTo(0.2, 2);
  expect(await drawnShare('Fresh')).toBeCloseTo(0.8, 2);

  // The tune's own page says the same, and what being fresh means.
  await card(page, 'song').click();
  const stands = page.getByTestId('song-stands');
  await expect(stands.locator('.gauge')).toHaveText([/1 of 5/, /0 of 5/, /80%/]);
  await expect(stands).toContainText('half');
  await page.goBack();

  // What has stuck: known out of met, area by area, and only areas that were met.
  const stuck = (area: string) => page.getByTestId(`stuck-${area}`);
  await expect(stuck('song')).toContainText('1 of 1');
  await expect(stuck('reading')).toContainText('1 of 1');
  await expect(stuck('keys')).toContainText('1 of 2');
  await expect(stuck('rhythm')).toContainText('1 of 1');
  await expect(card(page, 'stuck').locator('.gauge')).toHaveCount(4);

  // The lesson that was begun, and where it was left.
  const staff = LESSONS.find((lesson) => lesson.id === 'staff')!;
  await expect(card(page, 'why').locator('h2')).toHaveText(staff.title);
  await expect(card(page, 'why')).toContainText(`2 of ${staff.steps.length} steps`);
  await expect(card(page, 'why')).toContainText(`0 of ${LESSONS.length}`);
  await expect(card(page, 'time')).toContainText(`1 of ${RHYTHM_SETS.length}`);

  // Nothing has been sung yet, and there is the way to begin.
  const voice = card(page, 'voice');
  await expect(voice).toContainText('Find your range');
  await expect(voice.locator('.gauge')).toHaveText([/Exercises 0 of 6/, /Your song, sung 0 of 5/]);

  // Today: what is due comes back first. The rhythm of yesterday and the two keys are due.
  await expect(page.getByTestId('due-line')).toContainText('3 things to bring back');

  // The same numbers, taken apart, on the sheets.
  await page.goto('./#/week');
  const rows = page.getByTestId('week-row');
  await expect(rows).toHaveCount(2);
  expect(await rows.evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset.full))) //
    .toEqual(['no', 'yes']);
  const days = page.getByTestId('sheet-week').locator('ul.plain li');
  await expect(days).toHaveText([
    'Monday: 1 session, 3 right of 4 tries, 1 new, 9 days remembered.',
    'Tuesday: 1 right of 1 try, 1 new, 1 day remembered.',
  ]);
  await page.goto('./#/stuck');
  await expect(page.getByTestId('held-days')).toHaveText('20');
  // Five things on the ladder, by how long each waits now. Longest wait on top.
  expect(
    await page
      .getByTestId('ladder')
      .locator('li')
      .evaluateAll((all) => all.map((el) => Number(el.dataset.count))),
  ).toEqual([0, 0, 0, 0, 2, 0, 3]);
});

test('the card for the voice says where it is at home, what is known, and nothing about a guitar’s tune', async ({
  page,
}) => {
  await installClock(page);
  await openFresh(page);
  const sung = ['voice.match', 'voice.steady', 'song.stepping-stones.sing.1-2'].flatMap(
    (skill, i) =>
      [3, 2, 1].map((back) => ({
        id: `sung-${i}-${back}`,
        deviceId: 'by-hand',
        t: NOON.getTime() - back * 86_400_000 + i * 1000,
        type: 'attempt',
        data: { skill, drill: 'by-hand', correct: true, ms: 9000, day: dayAfter(TODAY, -back) },
      })),
  );
  await withLog(page, [...smallLog(), ...sung], NOON);
  await withRange(page, 45, 62);
  const voice = card(page, 'voice');
  await expect(voice).toContainText('Easy for you from A2 to D4.');
  await expect(voice.locator('.gauge')).toHaveText([/Exercises 2 of 6/, /Your song, sung 1 of 5/]);

  // A tune for the guitar is played and not sung: there the card speaks of the exercises only.
  await withPrefs(page, { songId: 'open-strings' });
  await expect(card(page, 'song')).toBeVisible();
  await expect(voice.locator('.gauge')).toHaveText([/Exercises 2 of 6/]);
});

test('every card leads to its part of the app, wherever on the card it is pressed', async ({
  page,
}) => {
  await installClock(page);
  await openFresh(page);
  await withLog(page, smallLog(), NOON);
  for (const [name, path, there] of [
    ['song', 'song/stepping-stones', 'song'],
    ['why', 'why/staff', 'why-screen'],
    ['time', 'time', 'time'],
    ['voice', 'voice', 'voice'],
    ['listen', 'listen', 'listen'],
    ['songs', 'songs', 'songs'],
    ['roadmap', 'roadmap', 'roadmap'],
    ['today', 'today', 'sheet-today'],
    ['week', 'week', 'sheet-week'],
    ['stuck', 'stuck', 'sheet-stuck'],
  ] as const) {
    // Not on the words of the title: near the corner, and for the week on one of its boxes.
    const all = (await card(page, name).boundingBox())!;
    const box = await card(page, 'week').locator('.day-box').nth(1).boundingBox();
    const at =
      name === 'week'
        ? { x: box!.x - all.x + box!.width / 2, y: box!.y - all.y + box!.height / 2 }
        : { x: all.width - 9, y: all.height - 9 };
    await card(page, name).click({ position: at });
    await expect(page, name).toHaveURL(new RegExp(`#/${path}$`));
    await expect(page.getByTestId(there), name).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/#\/$|\/reprise\/$/);
    await expect(page.locator('.sheet')).toHaveCount(0);
  }
  // The two things that can be pressed inside a card lie above its link.
  await page.getByTestId('why-all').click();
  await expect(page).toHaveURL(/#\/why$/);
  await page.goBack();
  await page.getByTestId('points').click();
  await expect(page.getByTestId('sheet-stuck')).toBeVisible();
  await page.goBack();
  await page.getByTestId('start-session').click();
  await expect(page.getByTestId('session')).toBeVisible();
});

test('what opens over the board closes again in every usual way, and the board is as it was left', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await installClock(page);
  await openFresh(page);
  await withLog(page, smallLog(), NOON);
  const link = page.getByTestId('stuck-card-link');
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
    // Back at the card it came out of, and at the same place on the page.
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
  await page.getByTestId('week-card-link').click();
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
  const shares = await card(page, 'today')
    .locator('.gauge')
    .evaluateAll((all) => all.map((el) => Number((el as HTMLElement).dataset.share)));
  expect(shares.length).toBe(parts.length);
  expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 1);

  await page.getByTestId('sheet-start').click();
  await expect(page.getByTestId('session')).toBeVisible();
  await expect(page.locator('.drill-top')).toContainText(parts[0]!.names[0]!);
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
    await expect(card(page, 'today').locator('h2')).toHaveText('Your first session');
    const start = (await page.getByTestId('start-session').boundingBox())!;
    expect(start.y + start.height, `Start at ${width} by ${height}`).toBeLessThanOrEqual(height);
  }
  // Nothing is counted yet, and nothing pretends to be.
  await expect(page.getByTestId('points')).toHaveCount(0);
  await expect(page.getByTestId('week-line')).toHaveCount(0);
  await expect(card(page, 'week').locator('h2')).toHaveText('0 of 3 sessions');
  await expect(card(page, 'stuck')).toContainText('Nothing yet.');
  await expect(card(page, 'song')).toContainText('It starts with bars 1 to 2.');
  await expect(page.getByTestId('song-fresh')).toHaveCount(0);
  await expect(card(page, 'why').locator('h2')).toHaveText(LESSONS[0]!.title);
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
