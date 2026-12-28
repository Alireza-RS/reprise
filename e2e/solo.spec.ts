// آواز سنتی, phrase by phrase: a recording is opened, or a record is listened
// to through the microphone, and what the learner sings back is held against
// the singer's own heights. The pages are in Farsi, with the English under it.

import { expect, test, type Locator, type Page } from '@playwright/test';
import { CHAPTERS } from '../src/content/lessons';
import { fineLine } from '../src/engine/solo/fine';
import { middle } from '../src/engine/voice/line';
import { MOMENTS } from '../src/features/solo/famous';
import { DARAMAD, solo, tonesOf } from '../tests/helpers/avaz';
import type { SungTone } from '../tests/helpers/voice';
import { openFresh, storedDocs, storedEvents } from './helpers';
import { wavOf } from './records';
import {
  audioNow,
  installRoom,
  recordedSamples,
  recordedSound,
  recordStart,
  roomSound,
} from './room';
import { singNow } from './voice';
import { installWeb } from './web';

/** Between two keys of a piano, as a singer's home note is. */
const HOME = 51.3;
/** Where the first opening comes from. */
const MAHUR = 'https://phaidra.kug.ac.at/api/object/o:127122/download';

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

  // It has a map: each breath can be heard, and from each place there is a way to the lesson about it.
  const map = page.getByTestId('map');
  await expect(map.locator('[data-testid^="breath-"]')).toHaveCount(5);
  await map.getByTestId('breath-3').click();
  await expect(map.getByTestId('breath-3')).toHaveAttribute('aria-pressed', 'true');
  const places = map.getByTestId('places').getByRole('listitem');
  expect(await places.count()).toBeGreaterThan(3);
  await expect(places.locator('a[href^="#/why/"]')).toHaveCount(await places.count());

  // Its notes sound as the singer sang them, and the keys beside them as a piano: nothing is made by the app.
  await page.getByTestId('its-notes').click();
  const heard = async (part: Locator) => {
    await part.click();
    await recordStart(page);
    await page.waitForTimeout(700);
    const { samples, rate } = await recordedSamples(page);
    return middle(fineLine(samples, rate).map(({ midi }) => midi));
  };
  await page.evaluate(() => {
    AudioContext.prototype.createOscillator = () => {
      throw new Error('A tone of the app itself.');
    };
  });
  const between = page
    .getByTestId('rung')
    .nth(heights.findIndex((one) => Math.abs(one - 347) < 15));
  const its = Number(await between.getAttribute('data-cents'));
  const explained = page.getByText('Touch a note to hear it in the singer’s own voice');
  await expect(explained).toBeVisible();
  const low = await heard(page.locator('[data-testid="ladder-key"][data-cents="0"]'));
  expect(Math.abs(low - HOME)).toBeLessThan(0.1);
  expect(Math.abs((await heard(between)) - low - its / 100)).toBeLessThan(0.12);
  await expect(page.getByTestId('rung-says')).toContainText('It lies between two keys');
  await expect(explained).toBeVisible();

  // What was open is still open when one comes back.
  await page.getByTestId('phrase-2').click();
  await expect(page.getByTestId('solo-try')).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId('ladder')).toBeVisible();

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
    '«Blue Lamp»، جمله ۲',
    '“Blue Lamp”, phrase 2',
  ]);
  await inPhase(page, 'rest');
  await page.goto('./#/avaz');
  await expect(page.getByTestId('going-on')).toContainText('you have sung 1 of its 5 phrases well');
});

test('the mark in the picture is where the voice is, at every speed', async ({ page }) => {
  await installRoom(page);
  await openFresh(page);
  await page.goto('./#/avaz');
  const [first] = DARAMAD.flatMap((part, i) => ('breath' in part ? [i] : []));
  const made = solo(DARAMAD.slice(0, first), { home: HOME });
  await page.getByTestId('solo-file').setInputFiles({
    name: 'Blue Lamp.wav',
    mimeType: 'audio/wav',
    buffer: wavOf(made.sound, 48_000),
  });
  await page.getByTestId('phrase-1').click();
  const [kept] = await storedDocs(page, 'solo');
  const [from, to] = (kept!.data as { phrases: [number, number][] }).phrases[0]!;
  // The singer goes from the first note to the second in the middle of this slide.
  const [one, other] = made.held as [SungTone, SungTone];
  const turn = other.at + other.slide! / 2 - from;
  const isAbove = (midi: number) => midi > (one.midi + other.midi) / 2;
  await page.getByTestId('too-hard').click();
  await page.getByTestId('only-hear').click();
  for (const speed of [1, 0.5]) {
    await page.getByTestId('stop-solo').click();
    await page.getByTestId(`speed-${speed}`).click();
    await recordStart(page);
    await page.getByTestId('only-hear').click();
    await inPhase(page, 'playing');
    // With every picture: what is heard, and how far the mark has come, in seconds of the phrase.
    const seen = await page.evaluate(
      ([seconds, long]) =>
        new Promise<[number, number][]>((resolve) => {
          const all: [number, number][] = [];
          const heardNow = (window as unknown as { __heardNow: () => number }).__heardNow;
          const look = () => {
            const mark = document.querySelector<SVGLineElement>('.solo-graph .vg-now')!;
            const wide = mark.ownerSVGElement!.width.baseVal.value;
            all.push([heardNow(), (mark.x1.baseVal.value / wide) * seconds!]);
            if (all.length < long! * 60) requestAnimationFrame(look);
            else resolve(all);
          };
          requestAnimationFrame(look);
        }),
      [to - from, turn / speed + 0.5],
    );
    const { samples, rate, from: began } = await recordedSamples(page);
    const heardAt = began + fineLine(samples, rate).find(({ midi }) => isAbove(midi))!.ms / 1000;
    const [, place] = seen.findLast(([heard]) => heard <= heardAt)!;
    // (It is drawn for the moment at which it is seen, two pictures later.)
    const early = (place - turn) / speed;
    expect(early, `${speed}`).toBeGreaterThan(-0.01);
    expect(early, `${speed}`).toBeLessThan(0.06);
  }
});

test('the two halves of a line of verse are equally wide, side by side or one under the other', async ({
  page,
}) => {
  await installWeb(page, () => 'A film.');
  await openFresh(page);
  await page.goto('./#/avaz');
  // The one at the top, and the one that belongs to the film that is chosen.
  const verses = page.locator('.beyt blockquote');
  for (const [width, isBeside] of [
    [1280, true],
    [390, false],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    for (const [which, { poem }] of MOMENTS.entries()) {
      if (!poem) continue;
      await page.getByTestId(`moment-${which + 1}`).click();
      await expect(verses.last()).toContainText(poem.halves[1]);
      const drawn = await verses.evaluateAll((all) =>
        all.map((verse) =>
          [...verse.querySelectorAll(':scope > span')].map((half) => {
            // Its words are shapes, and no letters of the screen, which have coloured edges on Windows.
            const words = [...half.querySelectorAll('svg')].map((word) =>
              word.getBoundingClientRect(),
            );
            const left = Math.min(...words.map((word) => word.left));
            const right = Math.max(...words.map((word) => word.right));
            return { left, top: words[0]!.top, width: right - left };
          }),
        ),
      );
      expect(drawn).toHaveLength(2);
      for (const [first, second] of drawn) {
        expect(first!.width).toBeGreaterThan(150);
        expect(Math.abs(first!.width - second!.width)).toBeLessThan(1);
        // Farsi begins at the right.
        if (isBeside) expect(first!.left - (second!.left + second!.width)).toBeGreaterThan(80);
        else expect(second!.top).toBeGreaterThan(first!.top);
      }
    }
  }
});

test('the page begins with a famous singer: one press plays the film from its moment, and one thing sounds at a time', async ({
  page,
}) => {
  await installRoom(page);
  const told: (string | undefined)[] = [];
  const asked = await installWeb(page, (_, { headers }) => {
    told.push(headers.referer);
    return 'A film.';
  });
  await openFresh(page);
  // A song plays in the bar, and goes on while one reads.
  await page.goto('./#/song/stepping-stones');
  await page.getByTestId('play-song').click();
  const pause = page.getByTestId('now-pause');
  await expect(pause).toHaveAccessibleName('Pause');
  await page.goto('./#/avaz');
  // (On a phone, with the bars of its browser, and on a low one too: the button is there without scrolling.)
  for (const [width, height] of [
    [390, 664],
    [360, 560],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(page.getByText('Play it from 11:20')).toBeInViewport({ ratio: 1 });
  }
  const [first, second, third] = MOMENTS.map(
    ({ film, from }) =>
      `https://www.youtube-nocookie.com/embed/${film}?start=${from}&autoplay=1&rel=0&playsinline=1`,
  );
  const film = page.getByTestId('film');
  const cover = page.getByTestId('show');
  // Nobody is asked for anything before the press.
  expect(asked).toEqual([]);
  await cover.click();
  await expect(film).toHaveAttribute('src', first!);
  await expect.poll(() => asked).toEqual([first]);
  // YouTube is told which site shows it, and not which page. Without that it shows nothing.
  expect(told).toEqual([new URL('/', page.url()).href]);
  await expect(pause).toHaveAccessibleName('Go on');

  // Another one, further down the page, takes its place.
  await page.getByTestId('moment-3').click();
  await expect(film).toHaveAttribute('src', third!);
  await expect(film).toBeInViewport({ ratio: 0.99 });
  await expect(page.getByTestId('moment-3')).toHaveAttribute('aria-current', 'true');
  await expect(page.getByTestId('own-page')).toHaveAttribute(
    'href',
    `https://www.youtube.com/watch?v=${MOMENTS[2]!.film}&t=${MOMENTS[2]!.from}s`,
  );

  // It ends when the song goes on, when a word is heard, and when one leaves.
  await pause.click();
  await expect(film).toHaveCount(0);
  await page.getByTestId('moment-2').click();
  await expect(film).toHaveAttribute('src', second!);
  await expect(pause).toHaveAccessibleName('Go on');
  await page.getByTestId('hear-word').first().click();
  await expect(film).toHaveCount(0);
  // (The words are sung by a singer, who has to be fetched. What comes here is no recording, and that is said.)
  await expect(page.getByTestId('by-ear')).toBeVisible();
  await cover.click();
  await expect(film).toHaveAttribute('src', second!);
  await page.goto('./#/voice');
  await page.goBack();
  await expect(cover).toContainText(MOMENTS[1]!.what[1]);
  await expect(film).toHaveCount(0);
  expect(asked).toEqual([first, third, second, MAHUR, second]);
});

test('the lessons are a way on the first page, which goes on from where one is, and each great moment leads to one of them', async ({
  page,
}) => {
  await installWeb(page, () => 'silence');
  await openFresh(page);
  await page.goto('./#/avaz');
  const { lessons } = CHAPTERS.find(({ id }) => id === 'avaz')!;
  const way = page.locator('[data-testid^="way-"]');
  await expect(way).toHaveCount(lessons.length);
  const goOn = page.getByTestId('to-lesson');
  await expect(goOn).toContainText('Begin the first lesson');
  await goOn.click();
  await expect(page.getByTestId('lesson')).toHaveAttribute('data-lesson', lessons[0]!.id);
  // (The singer cannot be fetched here. One can read all the same.)
  for (const { guess } of lessons[0]!.steps) {
    if (guess) await page.getByTestId(`guess-${guess.answer}`).click();
    await page.getByTestId('go-on').click();
  }
  await page.goto('./#/avaz');
  await expect(way.first()).toContainText('read');
  await expect(goOn).toContainText('On to lesson 2');
  await expect(goOn).toHaveAttribute('href', `#/why/${lessons[1]!.id}`);

  for (const [k, { asks, lesson }] of MOMENTS.entries()) {
    await page.getByTestId(`moment-${k + 1}`).click();
    await expect(page.getByTestId('asks')).toContainText(asks[1]);
    await expect(page.getByTestId('asks').getByRole('link')).toHaveAttribute(
      'href',
      `#/why/${lesson}`,
    );
  }
});

test('a record that is heard through the microphone leaves its line, and a plain tone follows it', async ({
  page,
}) => {
  await installRoom(page);
  await openFresh(page);
  await page.goto('./#/avaz');
  await page.getByTestId('from-a-record').locator('summary').click();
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
  await openFresh(page);
  await page.goto('./#/avaz');
  await page.getByTestId('begin').click();
  await expect(page.getByTestId('daramad-said')).toContainText('The download did not work');
  isThere = true;
  await page.getByTestId('begin').click();
  await inPhase(page, 'playing');
  await expect(page.locator('h1')).toHaveText('درآمد ماهور');
  expect(asked).toEqual([MAHUR, MAHUR]);

  // From now on it is one of the learner's own, and is not fetched again.
  await page.goto('./#/avaz');
  await expect(page.getByTestId('a-solo')).toHaveCount(1);
  await page.getByTestId('daramads').locator('summary').click();
  await page.getByTestId('daramad-o:127122').click();
  await expect(page.getByTestId('solo')).toHaveAttribute('data-ready', 'yes', { timeout: 30_000 });
  await expect(page.locator('[data-testid^="phrase-"]')).toHaveCount(2);
  expect(asked).toHaveLength(2);
});
