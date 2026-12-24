// What I know: the map that fills in, every song as a mountain with a flag at
// its top, the play-through that puts it up, and the day a month later on
// which it shows what has stayed.

import { expect, test, type Page } from '@playwright/test';
import { LOOKS } from '../src/app/looks';
import { learnerDay } from '../src/engine/schedule/scheduler';
import {
  HandLog,
  installClock,
  openFresh,
  perform,
  runMs,
  skillTimeline,
  storedEvents,
  wear,
  withLog,
  type TimedAction,
} from './helpers';

const MONDAY = new Date(2027, 0, 4);
const field = (page: Page, id: string) => page.locator(`main [data-field="${id}"]`);
const area = (page: Page, id: string) => page.getByTestId(`area-${id}`);
const noteSkills = (...keys: number[]) =>
  keys.flatMap((midi) => [`reading.treble.${midi}`, `keys.treble.${midi}`]);

/** The parts of the shortest tune in the app, in the order they are learned in. */
const ROUND = 'song.morning-round';
const PARTS = ['1-2', '3-4', '1-4'];
const roundParts = (kind: 'notes' | 'time') => PARTS.map((part) => `${ROUND}.${kind}.${part}`);

async function open(page: Page, log: HandLog, day: number) {
  await withLog(page, log.events, log.noon(day));
}

test('the map says what the record says: how full, how sure, what is due and what is missing', async ({
  page,
}) => {
  await installClock(page);
  await openFresh(page);
  await page.goto('./#/skills');
  // Before anything has been tried there is a map already, with nothing filled in.
  await expect(page.getByTestId('skills')).toContainText('Your first session fills the first');
  await expect(area(page, 'keys.treble')).toHaveAttribute('data-says', /^0 of \d+ known$/);
  await expect(page.locator('main .island:not(.legend) [data-field]').first()).toBeVisible();
  expect(await page.locator('main [data-field]:not([data-state="ahead"])').count()).toBe(0);

  // C and D are learned, E has gone wrong and was found to be missing.
  const log = new HandLog(MONDAY).learned(...noteSkills(60, 62));
  log.tried(0, 'keys.treble.64', false).tried(3, 'keys.treble.64', false);
  log.add(3, 'gap', { day: '2027-01-07', skill: 'keys.treble.64', root: 'keys.treble.64' });
  await open(page, log, 5);
  await page.goto('./#/skills');
  const [c, e] = [field(page, 'keys.treble.60'), field(page, 'keys.treble.64')];
  await expect(c).toHaveAttribute('data-state', 'known');
  await expect(c).toHaveAttribute('data-mark', '');
  expect(Number(await c.getAttribute('data-share'))).toBeGreaterThan(0.95);
  await expect(e).toHaveAttribute('data-state', 'met');
  await expect(e).toHaveAttribute('data-mark', 'gap');
  await expect(e).toHaveAccessibleName(
    /^Find E4 on the keys: on the way, \d+%, found to be missing$/,
  );
  // Reading E has not been tried: finding it on the keys says nothing about that.
  await expect(field(page, 'reading.treble.64')).toHaveAttribute('data-state', 'ahead');
  await expect(area(page, 'keys.treble')).toHaveAttribute('data-says', /^2 of \d+ known$/);
  // Each state has a shape of its own, and a list says what the shapes mean.
  await expect(e.locator('.field-mark.gap path')).toHaveCount(1);
  await expect(c.locator('.field-mark')).toHaveCount(0);
  await expect(page.locator('.map-legend li')).toHaveText([
    'not met yet',
    'on the way, as full as the app is sure',
    'known',
    'due again',
    'found to be missing',
  ]);
  const drawn = await page
    .locator('.map-legend svg')
    .evaluateAll((all) => all.map((svg) => svg.innerHTML.replace(/<!--.*?-->/g, '')));
  expect(new Set(drawn).size).toBe(5);

  // As full as the app is sure: the filling of a field reaches as high as its share.
  const height = (at: ReturnType<typeof field>, part: string) =>
    at.locator(part).evaluate((el) => (el as SVGGraphicsElement).getBBox().height);
  const share = Number(await e.getAttribute('data-share'));
  expect((await height(e, '.field-fill')) / (await height(e, '.field-ground'))).toBeCloseTo(
    share,
    1,
  );
  expect((await height(c, '.field-fill')) / (await height(c, '.field-ground'))).toBeGreaterThan(
    0.94,
  );

  // Two weeks later what was learned is due.
  await open(page, log, 20);
  await page.goto('./#/skills');
  await expect(c).toHaveAttribute('data-mark', 'due');
  await expect(e).toHaveAttribute('data-mark', 'gap');
  // An arrow that goes round is about as wide as it is high. An exclamation mark is a line.
  const sign = (at: ReturnType<typeof field>) =>
    at.locator('.field-mark path').evaluate((el) => {
      const { width, height: high } = (el as SVGGraphicsElement).getBBox();
      return width / high;
    });
  expect(await sign(c)).toBeGreaterThan(0.7);
  expect(await sign(e)).toBeLessThan(0.1);

  // A note can be looked up before any song needs it.
  await page.goto('./#/skills/keys.treble.84');
  await expect(page.getByTestId('sheet-skill')).toContainText('Find C6 on the keys');
  // A name that is not on the map is said so, and the map is there all the same.
  await page.goto('./#/skills/keys.treble.999');
  await expect(page.getByTestId('no-such-field')).toBeVisible();
  await expect(c).toBeVisible();
});

test('a field opens over the map: how sure, how it came to be, what lies beneath, why it works; closing it keeps the place', async ({
  page,
}) => {
  await installClock(page);
  await openFresh(page);
  const log = new HandLog(MONDAY).learned(...noteSkills(60, 62));
  log.tried(4, 'keys.treble.62', false);
  await open(page, log, 5);
  await page.goto('./#/skills');
  const D = field(page, 'keys.treble.62');
  await D.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => scrollY);
  await D.click();
  await expect(page).toHaveURL(/#\/skills\/keys\.treble\.62$/);
  const sheet = page.getByTestId('sheet-skill');
  await expect(sheet.locator('h1, h2').first()).toHaveText('Find D4 on the keys');
  await expect(page.getByTestId('skills')).toHaveAttribute('inert', '');
  await expect(D).toHaveClass(/chosen/);
  await expect(page.getByTestId('skill-says')).toHaveText(
    'Known. It went wrong the last time, but one slip does not undo it. It is due again now.',
  );

  // Four tries as a line, right and wrong told by shape; each can be pointed at.
  const chart = page.getByTestId('belief-chart');
  await expect(chart).toHaveAttribute('data-tries', '4');
  await expect(chart.locator('.try.right circle:not(.ring)')).toHaveCount(3);
  await expect(chart.locator('.try.wrong path')).toHaveCount(1);
  // The line begins with what was thought before the first of them.
  expect((await chart.locator('.line').getAttribute('d'))!.split('L')).toHaveLength(5);
  const says = page.getByTestId('belief-says');
  await expect(says).toContainText('Try 4 of 4');
  await expect(says).toContainText('✗ wrong');
  await chart.locator('.try').first().hover();
  await expect(says).toContainText('Try 1 of 4');
  await expect(says).toContainText('✓ right');
  await sheet.locator('h1, h2').first().hover();
  await expect(says).toContainText('Try 4 of 4');

  // What it rests on, and the reason behind it.
  const under = page.getByTestId('rests-on').getByRole('link');
  await expect(under).toHaveText(['Read D4 on the treble staff']);
  await expect(page.getByTestId('rests-on')).toContainText(/: known, 9\d%/);
  await expect(page.getByTestId('carries').getByRole('link').first()).toBeVisible();
  const why = page.getByTestId('field-why');
  await why.locator('summary').first().click();
  await expect(why.getByRole('link', { name: 'The whole lesson' })).toHaveAttribute(
    'href',
    '#/why/keyboard',
  );

  // From one field to the next. A step back leads to the one before, and closing it to the map where it was.
  const title = sheet.locator('h1, h2').first();
  await under.click();
  await expect(title).toHaveText('Read D4 on the treble staff');
  await page.goBack();
  await expect(title).toHaveText('Find D4 on the keys');
  await under.click();
  await expect(title).toHaveText('Read D4 on the treble staff');
  await expect(page.getByTestId('sheet-close')).toHaveText('Close');
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/#\/skills$/);
  expect(Math.abs((await page.evaluate(() => scrollY)) - before)).toBeLessThan(3);

  // Practise it, or look underneath: both lead there.
  await D.click();
  await expect(page.getByTestId('go-keys.treble.62')).toHaveAttribute(
    'href',
    '#/practise/keys.treble.62',
  );
  await page.getByTestId('look-keys.treble.62').click();
  await expect(page.getByTestId('session')).toBeVisible();
  await page.goBack();
  await expect(sheet).toBeVisible();
  // What is known and went right the last time has nothing to look for.
  await page.goto('./#/skills/keys.treble.60');
  await expect(page.getByTestId('go-keys.treble.60')).toBeVisible();
  await expect(page.getByTestId('look-keys.treble.60')).toHaveCount(0);
});

test('of many tries the latest are drawn, of many fields some are named, and a gap found twice is said once', async ({
  page,
}) => {
  await installClock(page);
  await openFresh(page);
  const C = 'reading.treble.60';
  const log = new HandLog(MONDAY);
  for (let i = 0; i < 70; i += 1) log.tried(Math.floor(i / 10), C, i !== 12 && i !== 69);
  for (const day of [1, 3])
    log.add(day, 'gap', { day: learnerDay(log.noon(day)), skill: C, root: C });
  log.tried(6, 'song.five-finger-walk.notes.1-2');
  await open(page, log, 7);
  await page.goto(`./#/skills/${C}`);
  const chart = page.getByTestId('belief-chart');
  await expect(chart).toHaveAttribute('data-tries', '70');
  const drawn = await chart.locator('.try').count();
  expect(drawn).toBeLessThan(70);
  // What was thought before the first of these is not known any more, so the line begins with it.
  expect((await chart.locator('.line').getAttribute('d'))!.split('L')).toHaveLength(drawn);
  await expect(page.getByTestId('belief-says')).toContainText('Try 70 of 70');
  await chart.locator('.try').first().hover();
  await expect(page.getByTestId('belief-says')).toContainText(`Try ${71 - drawn} of 70`);
  // Closed by the first try of two later days. Of the two times it was found the later one is told.
  const gap = page.getByTestId('field-gap');
  await expect(gap).toHaveCount(1);
  await expect(gap).toContainText(/Found to be missing on (7 January|January 7): /);
  // It lies under its key, and that lies under every part of a song that has a C.
  const over = page.getByTestId('carries').locator('li');
  await expect(over).toHaveText(['Find C4 on the keys: not met yet']);
  await over.getByRole('link').click();
  await expect(over.last()).toHaveText(/^and \d+ more$/);
  expect(await over.count()).toBe(9);
});

test('a field that was opened from another page closes to that page', async ({ page }) => {
  await openFresh(page);
  // A song that has not been begun, and is not the one that comes first.
  await page.goto('./#/song/morning-round');
  await page.locator('[data-testid="song-stands"] .field').first().click();
  const sheet = page.getByTestId('sheet-skill');
  await expect(sheet).toContainText('Bars 1 to 2 of Morning Round');
  // Whatever is gone through from there, also a note that no other song on the map needs.
  await page.getByTestId('rests-on').getByRole('link', { name: 'Find G4 on the keys' }).click();
  await expect(sheet.getByRole('heading', { level: 1 })).toHaveText('Find G4 on the keys');
  await expect(page.getByTestId('carries')).toContainText('Bars 1 to 2 of Morning Round');
  await page.reload();
  await expect(page.getByTestId('carries')).toContainText('Bars 1 to 2 of Morning Round');
  await expect(page.getByTestId('sheet-close')).toHaveText('Back to Song');
  await page.getByTestId('sheet-close').click();
  await expect(page.getByTestId('song-stands')).toBeVisible();
  await expect(page).toHaveURL(/#\/song\/morning-round$/);
});

test('the map can be gone over with the keyboard, and read as words', async ({ page }) => {
  await installClock(page);
  await openFresh(page);
  await open(page, new HandLog(MONDAY).learned(...noteSkills(60, 62)), 5);
  await page.goto('./#/skills');
  const island = area(page, 'keys.treble');
  // One stop of the Tab key for each island; the arrows go from field to field as they lie.
  for (const one of await page.locator('main .map-island').all())
    await expect(one.locator('[data-field][tabindex="0"]')).toHaveCount(1);
  await field(page, 'keys.treble.60').focus();
  await page.keyboard.press('ArrowRight');
  await expect(field(page, 'keys.treble.62')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(field(page, 'keys.treble.64')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(field(page, 'keys.treble.62')).toBeFocused();
  await expect(island.locator('[data-field][tabindex="0"]')).toHaveAttribute(
    'data-field',
    'keys.treble.62',
  );
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('sheet-skill')).toContainText('Find D4 on the keys');
  await page.keyboard.press('Escape');

  // The same in words: a line for every field, with what the map shows by its shapes.
  const fields = await island.locator('[data-field]').count();
  await page.getByTestId('map-words').click();
  const list = page.getByTestId('list-keys.treble');
  await expect(list.locator('li')).toHaveCount(fields);
  await expect(list.locator('li').first()).toHaveText(/^Find C4 on the keys: known, 9\d%$/);
  await expect(page.locator('main .map-island svg.island')).toHaveCount(0);
  await list.getByRole('link').first().click();
  await expect(page.getByTestId('sheet-skill')).toContainText('Find C4 on the keys');
  await page.keyboard.press('Escape');
  await page.getByTestId('map-words').click();
  await expect(field(page, 'keys.treble.60')).toBeVisible();
});

test('the map fits a phone, in every look, and its names can be read', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await installClock(page);
  await openFresh(page);
  const log = new HandLog(MONDAY).learned(...noteSkills(60, 62, 64, 65, 67));
  log.tried(4, 'keys.treble.64', false).tried(4, 'keys.treble.64', false);
  log.add(4, 'gap', { day: '2027-01-08', skill: 'keys.treble.64', root: 'keys.treble.64' });
  await open(page, log, 20);
  const over = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
  for (const { id } of LOOKS) {
    await wear(page, id);
    await page.goto('./#/skills');
    await expect(field(page, 'keys.treble.60')).toBeVisible();
    expect(await over(), id).toBeLessThanOrEqual(0);
    // Dark on light or light on dark: a name stands out from its field, however full that is.
    const names = await page.locator('main .field text').evaluateAll((all) =>
      all.map((el) => {
        const about = (node: Element, what: 'fill' | 'stroke') => {
          const [r, g, b] = getComputedStyle(node)
            [what].match(/[\d.]+/g)!
            .map(Number);
          const part = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
          return 0.2126 * part(r! / 255) + 0.7152 * part(g! / 255) + 0.0722 * part(b! / 255);
        };
        const field = el.closest('.field')!;
        const ink = about(el, 'fill');
        const under = field.matches('.known, [data-state="known"]')
          ? about(field.querySelector('.field-fill')!, 'fill')
          : about(field.querySelector('.field-ground')!, 'fill');
        return (Math.max(ink, under) + 0.05) / (Math.min(ink, under) + 0.05);
      }),
    );
    expect(names.length).toBeGreaterThan(20);
    expect(Math.min(...names), id).toBeGreaterThan(3);
    // What is known stands out from what is only on the way, on the map as in the list of its signs.
    const fill = (which: string) =>
      page
        .locator(`main ${which} .field-fill`)
        .first()
        .evaluate((el) => getComputedStyle(el).fill);
    const known = await fill('[data-state="known"]');
    expect(await fill('.map-legend .known'), id).toBe(known);
    expect(await fill('.map-legend .met'), id).not.toBe(known);
  }
  await page.goto('./#/skills/keys.treble.64');
  await expect(page.getByTestId('field-gap')).toHaveAttribute('data-open', 'yes');
  expect(await over()).toBeLessThanOrEqual(0);
});

test('a song is a way up: where the learner is on it, on its page, on the board and on the map', async ({
  page,
}) => {
  await installClock(page);
  await openFresh(page);
  const line = page.getByTestId('quest-line');
  const next = page.getByTestId('quest-next');
  const stands = async (log: HandLog, day: number) => {
    await open(page, log, day);
    await page.goto('./#/song/morning-round');
    await expect(page.getByTestId('song-stands').locator('.island')).toBeVisible();
  };
  await page.goto('./#/song/morning-round');
  await expect(line).toContainText('Each field is a part of the song');
  await expect(next).toHaveText('Begin with bars 1 to 2');
  await expect(next).toHaveAttribute('href', `#/practise/${ROUND}.notes.1-2`);
  // The top can be tried at any time. Nothing is locked.
  await expect(page.getByTestId('quest-through')).toHaveText('Play all of it now');

  const log = new HandLog(MONDAY).learned(`${ROUND}.notes.1-2`);
  await stands(log, 3);
  await expect(line).toHaveText(
    'You are at bars 3 to 4. At the top the whole of it waits: from the first note to the last, without stopping.',
  );
  await expect(next).toHaveText('Go on with bars 3 to 4');
  await expect(page.locator('[data-testid="song-stands"] .field.next')).toHaveAttribute(
    'data-field',
    `${ROUND}.3-4`,
  );

  await stands(log.learned(...roundParts('notes')), 3);
  await expect(line).toHaveText(
    'You can play every note of it. Now each part comes round once more, in time. You are at bars 1 to 2.',
  );
  await expect(next).toHaveAttribute('href', `#/practise/${ROUND}.time.1-2`);

  await stands(log.learned(...roundParts('time')), 3);
  await expect(line).toHaveText(
    'Every part is there. What is left is the top: all of it, from the first note to the last, without stopping.',
  );
  await expect(next).toHaveCount(0);
  await expect(page.locator('[data-testid="song-stands"] .field-flag.up')).toHaveCount(0);

  await stands(log.tried(4, `${ROUND}.through`, true, { level: 84 }), 4);
  await expect(page.getByTestId('quest-won')).toContainText('The flag is up.');
  await expect(line).toHaveAttribute('data-won', 'yes');
  await expect(page.locator('[data-testid="song-stands"] .field-flag.up')).toHaveCount(1);
  await expect(page.getByTestId('quest-through')).toHaveText('Play all of it again');
  // Once it is up it stays, whatever happens later.
  await stands(log.tried(5, `${ROUND}.through`, false).tried(6, `${ROUND}.through`, false), 6);
  await expect(page.getByTestId('quest-won')).toBeVisible();

  // The same mountain on the map, with the song that is being learned before all others.
  await page.goto('./#/skills');
  await expect(area(page, ROUND).locator('.field-flag.up')).toHaveCount(1);
});

test.describe('all of a song without stopping', () => {
  const THROUGH = `${ROUND}.through`;
  const drill = (page: Page) => page.getByTestId('drill-play-through');

  /** Plays the whole tune in time. `way` says for each note what becomes of it: played, a wrong key, or nothing. */
  async function playAll(page: Page, way: (bar: number, i: number) => 'right' | 'wrong' | 'none') {
    const timeline = skillTimeline(THROUGH, Number(await drill(page).getAttribute('data-bpm')));
    await page.getByTestId('start-run').click();
    const played = timeline.onsets.flatMap(({ ms, midi, bar }, i): TimedAction[] => {
      const how = way(bar, i);
      if (how === 'none') return [];
      return [{ at: ms, kind: 'key', midi: how === 'right' ? midi! : midi! + 2 }];
    });
    await perform(page, 'drill-play-through', played);
    await expect(page.getByTestId('outcome')).toBeVisible({ timeout: runMs(timeline) });
    return timeline;
  }

  /** All of the song, at the tempo it is marked at, by somebody who can play its parts in time. */
  async function atTheTop(page: Page) {
    await installClock(page);
    await openFresh(page);
    const log = new HandLog(MONDAY).learned(...roundParts('notes'));
    for (const day of [0, 1, 3])
      for (const skill of roundParts('time')) log.tried(day, skill, true, { level: 84 });
    await open(page, log, 3);
    await page.goto('./#/song/morning-round');
    await page.getByTestId('quest-through').click();
    // It starts at the tempo that has been reached in practice.
    await expect(drill(page)).toHaveAttribute('data-bpm', '84');
  }

  test('kept going to the end: wrong notes are forgiven, and the flag goes up', async ({
    page,
  }) => {
    await atTheTop(page);
    await expect(page.getByTestId('through-how')).toContainText('that you go on');
    const { onsets } = await playAll(page, (_, i) =>
      i === 2 ? 'wrong' : i === 7 ? 'none' : 'right',
    );
    const outcome = page.getByTestId('outcome');
    await expect(outcome).toHaveAttribute('data-right', 'yes');
    await expect(outcome).toContainText('from the first note to the last, without stopping');
    await expect(outcome).toContainText('At 84, the speed it is marked at.');
    await expect(outcome).toContainText(
      `${onsets.length - 2} of ${onsets.length} notes were right and in time.`,
    );
    const flag = page.getByTestId('flag-up');
    await expect(flag).toContainText('is up.');
    await expect(flag.locator('.field-flag.up')).toBeVisible();
    await page.getByTestId('next').click();
    await page.getByTestId('practise-back').click();
    await expect(page.getByTestId('quest-won')).toBeVisible();
    const kept = (await storedEvents(page)).filter((e) => e.data.skill === THROUGH);
    expect(kept.map((e) => e.data)).toMatchObject([{ correct: true, level: 84, wrong: 2 }]);
    // The next time it is not news any more.
    await page.getByTestId('quest-through').click();
    await playAll(page, () => 'right');
    await expect(page.getByTestId('outcome')).toContainText('Every note was right and in time.');
    await expect(flag).toHaveCount(0);
  });

  test('a stop does not count, however right the rest was', async ({ page }) => {
    await atTheTop(page);
    await playAll(page, (bar) => (bar === 3 ? 'none' : 'right'));
    const outcome = page.getByTestId('outcome');
    await expect(outcome).toHaveAttribute('data-right', 'no');
    await expect(outcome).toContainText('It stopped in bar 3: for 4 beats nothing was played.');
    await expect(outcome).toContainText('Read on along with the beat');
    await expect(page.getByTestId('flag-up')).toHaveCount(0);
  });

  test('going on to the end is said to be the hard part, but with too few right notes it does not count', async ({
    page,
  }) => {
    await atTheTop(page);
    const { onsets } = await playAll(page, (_, i) => (i % 2 === 1 ? 'wrong' : 'right'));
    const outcome = page.getByTestId('outcome');
    await expect(outcome).toHaveAttribute('data-right', 'no');
    await expect(outcome).toContainText('You kept going to the end, and that is the hard part.');
    await expect(outcome).toContainText(`From ${Math.ceil(onsets.length * 0.7)} on it counts.`);
    await expect(page.getByTestId('flag-up')).toHaveCount(0);
  });
});

test('a month after a song was learned it is asked for cold: played, and then sung', async ({
  page,
}) => {
  await installClock(page);
  await openFresh(page);
  const log = new HandLog(MONDAY).learned(...roundParts('notes'));
  const card = page.getByTestId('milestone-card');
  await page.goto('./#/song/morning-round');
  await expect(card).toContainText('Once you can play the whole song note by note');
  await open(page, log, 20);
  await expect(page.getByTestId('milestone')).toHaveCount(0);
  await page.goto('./#/song/morning-round');
  // Learned on the fourth of January, on the second try of its parts on the fifth. A month is thirty days.
  await expect(card).toContainText('The real test');
  await page.goto('./#/');

  await open(page, log, 33);
  const note = page.getByTestId('milestone');
  await expect(note).toContainText('It is a month since you learned “Morning Round”.');
  await expect(note.getByRole('link', { name: 'play it through' })).toHaveAttribute(
    'href',
    `#/practise/${ROUND}.whole`,
  );
  await expect(page.getByTestId('milestone-sing')).toHaveAttribute(
    'href',
    `#/practise/${ROUND}.sing.1-4`,
  );
  await expect(note).not.toContainText('✓');
  // Played: the other half is still open, for a week.
  await open(page, log.tried(33, `${ROUND}.whole`), 34);
  await expect(note).toContainText('play it through ✓');
  await page.goto('./#/song/morning-round');
  await expect(page.getByTestId('milestone-Played')).toBeVisible();
  await expect(page.getByTestId('milestone-Sung')).toHaveCount(0);
  await page.goto('./#/');
  await open(page, log, 42);
  await expect(note).toHaveCount(0);
  // Or until it has been sung as well.
  await open(page, log.tried(34, `${ROUND}.sing.1-4`), 35);
  await expect(note).toHaveCount(0);
  await page.goto('./#/song/morning-round');
  await expect(page.getByTestId('milestone-Sung')).toHaveAttribute('data-right', 'yes');
});

test('the month-later test may be sung first, and what has slipped is said without blame', async ({
  page,
}) => {
  await installClock(page);
  await openFresh(page);
  const log = new HandLog(MONDAY).learned(...roundParts('notes'));
  await open(page, log.tried(33, `${ROUND}.sing.1-4`), 34);
  const note = page.getByTestId('milestone');
  await expect(note).toContainText('sing it ✓');
  await expect(note).not.toContainText('play it through ✓');
  await open(page, log.tried(35, `${ROUND}.whole`, false), 35);
  await expect(note).toHaveCount(0);
  await page.goto('./#/song/morning-round');
  const played = page.getByTestId('milestone-Played');
  await expect(played).toHaveAttribute('data-right', 'no');
  await expect(played).toContainText(
    'some of it had slipped. The sessions bring those parts back.',
  );
  await expect(page.getByTestId('milestone-Sung')).toContainText('it was still there.');
});
