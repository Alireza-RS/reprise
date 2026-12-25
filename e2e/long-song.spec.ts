// A song as long as a real one. Six minutes are nothing to learn in one piece:
// the app finds the verses and choruses, shows them in a picture, and lets the
// learner choose one of them to hear, to learn, and to begin with.

import { writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { chordAt, performAllNotes, ticksToSeconds } from '../src/engine/score/score';
import { Catalog } from '../src/engine/skills/catalog';
import type { AttemptData } from '../src/engine/skills/types';
import { sectionsOf, stepsOf } from '../src/engine/songs/glance';
import { inSections, loadSong, type SongRecord } from '../src/engine/songs/library';
import type { TakeNotes } from '../src/features/voice/takes';
import { longSong, shaped } from '../tests/helpers/long';
import { apart, installEar, nextPiece } from './ear';
import {
  HandLog,
  installClock,
  installMidi,
  midiSend,
  openFresh,
  planned,
  storedDocs,
  storedEvents,
  withDocs,
  withLog,
} from './helpers';
import { installRoom } from './room';
import { marksOf, openSinging, singPart, storedTakes, withRange } from './voice';

const MINUTES = 6;
const SIX = longSong({ minutes: MINUTES }).replace(/^T:.*$/m, 'T:Six Minutes');

/** A song as the app keeps it, or as it kept it before it knew about sections. */
const record = (abc: string, isOld = false): SongRecord => {
  const plain = { abc, title: 'Six Minutes', source: 'made up', instrument: 'keys' as const };
  return {
    ...(isOld ? plain : inSections(plain)),
    id: 'six-minutes',
    origin: 'mine',
    addedAt: 1,
  };
};
const song = loadSong(record(SIX));
const catalog = new Catalog([song]);
const path = catalog.path(song.id)!;
const sections = sectionsOf(song.score, song.plan);

/** Everything that these skills rest on and that is not of the song itself. */
function restsOn(skills: readonly string[]): string[] {
  const out = new Set<string>();
  const visit = (id: string) => {
    if (out.has(id)) return;
    out.add(id);
    for (const under of catalog.get(id)?.prereqs ?? []) visit(under);
  };
  for (const id of skills) visit(id);
  return [...out].filter((id) => !id.startsWith('song.'));
}

const put = (page: Page, it: SongRecord) => withDocs(page, [{ kind: 'song', id: it.id, data: it }]);
const tile = (page: Page, i: number, of = sections) =>
  page.getByTestId(`section-${of[i]!.fromBar}`);

async function add(page: Page, abc: string): Promise<void> {
  const file = test.info().outputPath('song.abc');
  writeFileSync(file, abc);
  await page.goto('./#/add');
  await page.getByTestId('song-file').setInputFiles(file);
  await page.getByTestId('add-practise').click();
  await expect(page.getByTestId('song')).toBeVisible();
}

test.describe('a song of six minutes', () => {
  test('is added, and shows its sections: each as wide as it is long, with its letter and its tune', async ({
    page,
  }) => {
    await add(page, SIX);
    // It is kept with them, so that they stay where they are.
    const [kept] = (await storedDocs(page, 'song')).map((row) => row.data as SongRecord);
    expect(kept!.sections).toEqual(song.sections);
    expect(kept!.cuts).toEqual(song.cuts);

    const tiles = page.locator('.song-tile');
    await expect(tiles).toHaveCount(sections.length);
    expect(sections.length).toBeGreaterThan(8);
    const shown = await tiles.evaluateAll((all) =>
      all.map((el) => ({
        name: el.querySelector('b')!.textContent,
        label: el.getAttribute('aria-label'),
        wide: el.getBoundingClientRect().width,
        /** How far from the top each note is drawn. */
        down: [
          ...el
            .querySelector('.its-open')!
            .getAttribute('d')!
            .matchAll(/M\S+ ([\d.]+)h/g),
        ].map(([, y]) => Number(y)),
      })),
    );
    for (const [i, { name, label, wide, down }] of shown.entries()) {
      const { letter, isVaried, long, lines, fromBar, toBar } = sections[i]!;
      expect(name).toBe(`${letter}${isVaried ? '′' : ''}`);
      expect(label).toContain(`bars ${fromBar} to ${toBar}, 0 of `);
      expect(down).toHaveLength(lines.length);
      // What is higher in the song is higher in the picture.
      const turns = (all: readonly number[]) => all.slice(1).map((n, k) => Math.sign(n - all[k]!));
      expect(turns(down)).toEqual(turns(lines.map(({ midi }) => -midi)));
      // The widths go by the bars, but for what the edges take.
      const [one] = shown;
      expect(Math.abs(wide / long - one!.wide / sections[0]!.long)).toBeLessThan(2.5);
    }
    // The same letter is there more than once, for the chorus comes back.
    const letters = shown.map(({ name }) => name);
    expect(new Set(letters).size).toBeLessThan(letters.length - 2);
    // And nothing sticks out of the page.
    const over = await page.evaluate(() => {
      const { scrollWidth, clientWidth } = document.documentElement;
      return scrollWidth - clientWidth;
    });
    expect(over).toBe(0);
  });

  test('has one of them chosen, seen by itself, and heard from there on', async ({ page }) => {
    await installRoom(page);
    await installEar(page);
    await openFresh(page);
    await put(page, record(SIX));
    await page.goto('./#/song/six-minutes');
    const i = sections.findIndex(({ letter }) => letter === 'C');
    const { fromBar, toBar, lines } = sections[i]!;
    await tile(page, i).click();
    await expect(tile(page, i)).toHaveAttribute('aria-pressed', 'true');
    const picked = page.getByTestId('picked-section');
    await expect(picked).toContainText(`C, bars ${fromBar} to ${toBar}.`);

    // Of the notation its bars are left, the others on the same lines are pale.
    const notes = page.locator('.notation .abcjs-note');
    await expect.poll(() => notes.count()).toBeLessThan(lines.length + 60);
    const clear = await notes.evaluateAll(
      (all) => all.filter((el) => !el.closest('.dim') && !el.classList.contains('dim')).length,
    );
    expect(clear).toBeGreaterThanOrEqual(lines.length);
    // And of the parts those that it is learned in.
    const its = stepsOf(path, song.plan, sections[i]!);
    await expect(page.locator('table.parts tbody tr')).toHaveCount(its.length);
    await expect(page.getByTestId('play-song')).toHaveText(`Play from bar ${fromBar}`);

    await page.getByTestId('hear-section').click();
    const heard = await nextPiece(page);
    const all = performAllNotes(song.score, 0).filter(({ note }) => note.bar >= fromBar);
    const first = all.slice(0, 20);
    const { tune, under } = apart(
      heard.tones,
      first.map(({ note }) => note.midi),
    );
    expect(tune).toHaveLength(20);
    // Each comes when it should, as exactly as a hand is.
    for (const [i, { at }] of tune.entries()) {
      const due = ticksToSeconds(song.score, first[i]!.startTick - first[0]!.startTick);
      expect(Math.abs(at - tune[0]!.at - due)).toBeLessThan(0.013);
    }
    // And with it the chords whose letters stand above it.
    const until = tune.at(-1)!.at;
    const during = under.filter(({ at }) => at < until);
    expect(during.length).toBeGreaterThan(20);
    for (const { at, midi } of during) {
      const ticks = (at - tune[0]!.at + 0.02) / ticksToSeconds(song.score, 1);
      const chord = chordAt(song.score, all[0]!.note.startTick + ticks)!.chord;
      expect(chord.pitchClasses).toContain(Math.round(midi) % 12);
    }
    // A line runs through the picture while it sounds, and is gone when it is stopped.
    const line = page.locator('.song-tile .its-now');
    await expect(line).toHaveCount(1);
    await expect(tile(page, i).locator('.its-now')).toHaveCount(1);
    const x = () => line.getAttribute('d');
    const before = await x();
    await expect.poll(x).not.toBe(before);
    await expect(page.getByTestId('hear-section')).toHaveText('Stop');
    await page.getByTestId('hear-section').click();
    await expect(line).toHaveCount(0);
    await expect(page.getByTestId('hear-section')).toHaveText('Hear it from here');

    // Choosing it a second time lets it go.
    await tile(page, i).click();
    await expect(picked).toHaveCount(0);
    await expect(page.getByTestId('play-song')).toHaveText('Play it');
  });

  test('is learned from the chorus on, if that is what the learner wants', async ({ page }) => {
    // Somebody who can read and find every note, so that what comes next is the song itself.
    await installClock(page);
    await openFresh(page);
    await add(page, SIX);
    const log = new HandLog(new Date(2026, 9, 5));
    log.learned(...restsOn(path.steps.flatMap(({ notes, time }) => [notes, time])));
    await withLog(page, log.events, log.noon(4));
    // Sessions begin with the beginning, unless something else is said.
    await tile(page, 0).click();
    await expect(page.getByTestId('is-first')).toBeVisible();
    const i = sections.findIndex(({ letter }) => letter === 'C');
    await tile(page, i).click();
    await expect(page.getByTestId('is-first')).toHaveCount(0);
    await page.getByTestId('learn-first').click();
    await expect(page.getByTestId('is-first')).toBeVisible();
    const [from, to] = [sections[i]!.fromBar, sections[i]!.fromBar + 1];
    await expect(page.getByTestId('learn-section')).toHaveText(`Learn bars ${from} to ${to}`);
    await expect(tile(page, i)).toHaveAttribute('data-here', 'yes');

    const says = await planned(page);
    expect(says.filter((title) => title.includes('Six Minutes'))[0]).toContain(
      `bars ${from} to ${to}`,
    );
    // It is still so after the app was closed, and can be taken back.
    await page.goto('./#/song/six-minutes');
    await page.reload();
    await expect(tile(page, i)).toHaveAttribute('data-here', 'yes');
    await tile(page, 0).click();
    await page.getByTestId('learn-first').click();
    await expect(page.getByTestId('is-first')).toBeVisible();
    const [kept] = (await storedDocs(page, 'song')).map((row) => row.data as SongRecord);
    expect(kept!.first).toBeUndefined();
    expect((await planned(page)).filter((title) => title.includes('Six Minutes'))[0]).toContain(
      'bars 1 to 2',
    );
  });

  test('shows what can be played already, wherever it comes back', async ({ page }) => {
    await installClock(page);
    await openFresh(page);
    await put(page, record(SIX));
    const log = new HandLog(new Date(2026, 9, 5));
    const chorus = sections.findIndex(({ letter }) => letter === 'C');
    const steps = stepsOf(path, song.plan, sections[chorus]!);
    const parts = steps.filter(({ chunk }) => !chunk.isSeam);
    const opening = stepsOf(path, song.plan, sections[0]!);
    log.learned(...[...opening, ...parts].map(({ notes }) => notes));
    await withLog(page, log.events, log.noon(4));
    await page.goto('./#/song/six-minutes');
    // The mark is where the first part is that is still to be learned.
    const known = new Set([...opening, ...parts]);
    const next = path.steps.find((step) => !known.has(step))!;
    const here = sections.findIndex((it) => stepsOf(path, song.plan, it).includes(next));
    expect(here).toBeGreaterThan(0);
    await expect(page.locator('.song-tile[data-here="yes"]')).toHaveCount(1);
    await expect(tile(page, here)).toHaveAttribute('data-here', 'yes');
    const again = sections.flatMap(({ sameAs }, i) => (sameAs === chorus ? [i] : []));
    expect(again.length).toBeGreaterThan(0);
    for (const i of [chorus, ...again]) {
      const drawn = await tile(page, i).evaluate((el) =>
        ['.its-learned', '.its-open'].map(
          (which) => (el.querySelector(which)!.getAttribute('d')!.match(/M/g) ?? []).length,
        ),
      );
      expect(drawn, `section ${i}`).toEqual([sections[i]!.lines.length, 0]);
      await expect(tile(page, i)).toHaveAttribute('data-learned', `${parts.length}`);
    }
    await tile(page, chorus).click();
    const says = page.getByTestId('picked-section');
    await expect(says).toContainText('The same notes are in');
    for (const i of again)
      await expect(says).toContainText(`bars ${sections[i]!.fromBar} to ${sections[i]!.toBar}`);
    // What is left of it is the way into what follows, and the chorus in time.
    await expect(page.getByTestId('learn-section')).toBeVisible();
  });

  test('waits on the first page to be played in one go, once every part can be played in time', async ({
    page,
  }) => {
    await installClock(page);
    await openFresh(page);
    await put(page, record(SIX));
    const log = new HandLog(new Date(2026, 9, 5));
    log.learned(...path.steps.flatMap(({ notes, time }) => [notes, time]));
    await withLog(page, log.events, log.noon(4));
    const note = page.getByTestId('long-one');
    await expect(note).toContainText('You can play every part of “Six Minutes” in time.');
    // At a tempo below its own, as every first try is.
    await expect(note).toContainText('That takes about 8 minutes');
    await expect(note).toHaveAttribute('data-skill', path.through);
    await expect(page.locator('.song-tile')).toHaveCount(0);
    await note.getByRole('link').click();
    await expect(page.getByTestId('drill')).toHaveAttribute('data-skill', path.through);
    // The page is there at once, with the whole tune on it.
    await expect.poll(() => page.locator('.abcjs-note').count()).toBeGreaterThan(500);
    // On its own page every box has its tick.
    await page.goto('./#/song/six-minutes');
    await expect(page.locator('.song-tile i')).toHaveText(sections.map(() => '✓'));
  });
});

test('a long song that was added before is cut into its sections, and what was learned stays', async ({
  page,
}) => {
  // The verse is nine bars long, so even pieces do not meet the second one.
  const abc = shaped('A9 A9 B8 A9 C8', 4).replace(/^T:.*$/m, 'T:Six Minutes');
  const [old, now] = [loadSong(record(abc, true)), loadSong(record(abc))];
  expect(old.sections).toBeUndefined();
  expect(now.sections).toEqual([1, 10, 19, 27, 36]);
  await installClock(page);
  await openFresh(page);
  await put(page, record(abc, true));
  const log = new HandLog(new Date(2026, 9, 5));
  log.learned(...['1-2', '3-4', '1-4', '9-10'].map((name) => `song.six-minutes.notes.${name}`));
  await withLog(page, log.events, log.noon(4));
  await page.goto('./#/song/six-minutes');

  const offer = page.getByTestId('even-pieces');
  await expect(offer).toContainText('It now finds 5 sections in it.');
  await expect(offer).toContainText('bars 9 to 10 in another place');
  await expect(offer).toContainText('Everything else you have learned stays.');
  await page.getByTestId('find-sections').click();
  await expect(offer).toHaveCount(0);
  await expect(page.locator('.song-tile')).toHaveCount(5);
  await expect(page.locator('.song-tile b')).toHaveText(['A', 'A', 'B', 'A', 'C']);
  // Four bars of the verse are learned, in all three places.
  for (const bar of [1, 10, 27]) {
    const learned = page.getByTestId(`section-${bar}`).locator('.its-learned');
    const notes = now.score.melody.filter((n) => n.bar <= 4).length;
    await expect
      .poll(async () => (await learned.getAttribute('d'))!.match(/M/g)?.length)
      .toBe(notes);
  }
  const changes = (await storedEvents(page)).filter(({ type }) => type === 'song-changed');
  expect(changes).toHaveLength(1);
  // Opened again it is still so.
  await page.reload();
  await expect(page.locator('.song-tile')).toHaveCount(5);
  await expect(offer).toHaveCount(0);
});

test('a long song keeps its sections when its notes are changed', async ({ page }) => {
  const abc = shaped('A8 A8 B8 A8 C8', 5).replace(/^T:.*$/m, 'T:Six Minutes');
  await openFresh(page);
  await put(page, { ...record(abc), first: 17 });
  await page.goto('./#/edit/six-minutes');
  await expect(page.getByTestId('editor')).toBeVisible();
  // The very first note becomes another one.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('c');
  await page.getByTestId('finish').click();
  await page.getByTestId('save-changes').click();
  await expect(page.getByTestId('song')).toBeVisible();
  const [kept] = (await storedDocs(page, 'song')).map((row) => row.data as SongRecord);
  expect(kept!.sections).toEqual([1, 9, 17, 25, 33]);
  expect(kept!.first).toBe(17);
  await expect(page.locator('.song-tile')).toHaveCount(5);
});

test('the longest part of a long song is sung, note by note, and its recording is kept', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const parts = path.steps.flatMap(({ sing }) => (sing ? [sing] : []));
  const bars = (id: string) => /(\d+)-(\d+)$/.exec(id)!.slice(1).map(Number) as [number, number];
  const long = (id: string) => bars(id)[1] - bars(id)[0];
  const longest = parts.reduce((one, other) => (long(other) > long(one) ? other : one));
  expect(long(longest)).toBeGreaterThan(10);
  await installRoom(page, { gain: 0 });
  await openFresh(page);
  await put(page, record(SIX));
  await withRange(page, 55, 80);
  await openSinging(page, longest);
  const asked = await singPart(
    page,
    { off: (i) => (i === 20 ? -90 : 0), without: [30] },
    { own: song },
  );
  expect(asked.length).toBeGreaterThan(30);
  const wanted = asked.map((_, i) => (i === 20 ? 'low' : i === 30 ? 'missing' : 'right'));
  expect(await marksOf(page)).toEqual(wanted);
  await expect.poll(async () => (await storedTakes(page)).length).toBe(1);
  const [take] = (await storedTakes(page)) as TakeNotes[];
  expect(take!.notes).toHaveLength(asked.length);
  const seconds = (asked.at(-1)!.ms + asked.at(-1)!.lengthMs) / 1000;
  expect(take!.line.at(-1)![0] / 1000).toBeGreaterThan(seconds - 1);
});

test('a whole song is played cold, from the first note to the last', async ({ page }) => {
  test.setTimeout(90_000);
  const abc = longSong({ minutes: MINUTES, isPiano: true }).replace(/^T:.*$/m, 'T:Six Minutes');
  const tune = loadSong(record(abc)).score.melody.map(({ midi }) => midi);
  expect(tune.length).toBeGreaterThan(500);
  await installMidi(page);
  await openFresh(page);
  await put(page, record(abc));
  await page.goto('./#/setup');
  await page.getByTestId('midi-start').click();
  await expect(page.getByTestId('midi-inputs')).toContainText('Test Keyboard');
  await page.goto('./#/practise/song.six-minutes.whole');
  const drill = page.getByTestId('drill-wait-chunk');
  await expect(drill).toHaveAttribute('data-total', String(tune.length));
  /** How long the page takes for a key that goes down and comes up, in milliseconds. */
  const took: number[] = [];
  for (const [i, key] of tune.entries()) {
    // Two of them are wrong at first. What comes within 60 ms of a right key would belong to it as a chord.
    if (i === 100 || i === tune.length - 5) {
      await page.waitForTimeout(100);
      await midiSend(page, [0x90, key + 1, 80]);
      await expect(page.getByTestId('slip')).toBeVisible();
    }
    const from = performance.now();
    await midiSend(page, [0x90, key, 80]);
    await midiSend(page, [0x80, key, 0]);
    took.push(performance.now() - from);
  }
  await expect(page.getByTestId('outcome')).toContainText(`${tune.length}`);
  const [tried] = (await storedEvents(page)).filter(({ type }) => type === 'attempt');
  const { skill, wrong, total, inside } = tried!.data as unknown as AttemptData;
  expect([skill, wrong, total]).toEqual(['song.six-minutes.whole', 2, tune.length]);
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  expect(sum(inside!.map((one) => one.of))).toBe(tune.length);
  expect(sum(inside!.map((one) => one.missed))).toBe(2);
  // The five hundredth key is answered as quickly as the first. Nobody plays faster than twenty in a second.
  const usual = (some: number[]) => [...some].sort((a, b) => a - b)[Math.floor(some.length / 2)]!;
  expect(usual(took.slice(-100))).toBeLessThan(50);
});

test('a short song shows its sections as well, and is learned as ever', async ({ page }) => {
  await add(page, shaped('A8 B8 A8', 5).replace(/^T:.*$/m, 'T:Six Minutes'));
  await expect(page.locator('.song-tile b')).toHaveText(['A', 'B', 'A']);
  await page.getByTestId('section-9').click();
  await expect(page.getByTestId('picked-section')).toContainText('B, bars 9 to 16.');
  // There is one way through it, from the beginning, so none is to be learned first.
  await expect(page.getByTestId('learn-first')).toHaveCount(0);
  await expect(page.getByTestId('is-first')).toHaveCount(0);
  await expect(page.getByTestId('even-pieces')).toHaveCount(0);
  const [kept] = (await storedDocs(page, 'song')).map((row) => row.data as SongRecord);
  expect(kept!.sections).toBeUndefined();
});
