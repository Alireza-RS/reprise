// Chord patterns on the page: put together by tapping, heard, moved to another
// key, and looked for in the songs that are there. What the page plays is heard
// by the test's own ear, and what it counts is counted here once more.

import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { chartOf } from '../src/engine/charts/book';
import { barsOf, spansOf } from '../src/engine/charts/chart';
import { staysOf, walksOf } from '../src/engine/charts/journey';
import { numeral, readNumeral } from '../src/engine/music/degrees';
import type { Mode } from '../src/engine/music/scales';
import { builtInSongs } from '../src/engine/songs/library';
import { readCatalogue } from '../src/engine/songs/pieces';
import {
  degreeAt,
  homeKey,
  lettersOf,
  mostRepeated,
  placesOf,
  stepsOf,
} from '../src/engine/songs/walks';
import { BOOK } from './band';
import { installEar, nextPiece, sounded, type Sounded } from './ear';
import { offTheSide, openFresh, storedDocs, storedEvents } from './helpers';
import { Hooktheory, PASSWORD, WRONG } from './hooktheory';
import { installRoom, recordedSound, recordStart } from './room';
import { EASY, installWeb, mxl } from './web';

/** What the test has of every old song: its name, and its chords from the first to the last. */
const OLD = readCatalogue(readFileSync('src/content/catalogue.txt', 'utf8')).flatMap(
  ({ title, walk }) => (walk ? [{ title, ...walk }] : []),
);
/** The same for the songs that come with the app. */
const OWN = builtInSongs().flatMap(({ id, title, score }) => {
  const key = homeKey(score) ?? score.key;
  const steps = stepsOf({ ...score, key });
  return steps.length > 1 ? [{ id, title, steps, mode: key.mode, letters: lettersOf(steps) }] : [];
});
/** And of the hits: what each does in the keys of a mode. A space stands where it goes into another key. */
const HITS = BOOK.flatMap((entry) => {
  const walks = walksOf(staysOf(spansOf(barsOf(chartOf(entry))))).map(({ walk }) => walk);
  return (['major', 'minor'] as const).flatMap((mode) => {
    const its = walks.filter((walk) => walk.mode === mode).map((walk) => walk.letters);
    return its.length > 0 ? [{ title: entry.title, mode, letters: its.join(' ') }] : [];
  });
});
const letters = (pattern: string, mode: Mode = 'major') =>
  lettersOf(pattern.split(' ').map((n) => readNumeral(n, mode)!));
const songs = (mode: Mode, pattern: string) =>
  [...OWN, ...HITS, ...OLD].filter(
    (s) => s.mode === mode && s.letters.includes(letters(pattern, mode)),
  );

const pattern = (page: Page) => page.getByTestId('pattern');
const goes = (page: Page, numerals: string) =>
  expect(pattern(page)).toHaveAttribute('data-pattern', numerals);
const open = async (page: Page, path = 'chords') => {
  await page.goto(`./#/${path}`);
  await expect(page.getByTestId(path.split('/')[0]!)).toBeVisible();
};

/** The chords that were played: when each began, its lowest note, and which notes it is made of. */
function chordsIn({ tones }: Sounded): { at: number; dur: number; bass: number; notes: string }[] {
  const starts = [...new Set(tones.map((tone) => tone.at))].sort((a, b) => a - b);
  return starts.map((at) => {
    const together = tones.filter((tone) => tone.at === at);
    const midi = together.map((tone) => tone.midi);
    return {
      at,
      dur: Math.max(...together.map((tone) => tone.dur)),
      bass: Math.min(...midi) % 12,
      notes: [...new Set(midi.map((m) => m % 12))].sort((a, b) => a - b).join(' '),
    };
  });
}

test('a pattern is put together by tapping, heard twice through and then home, and moved to another key', async ({
  page,
}) => {
  await installEar(page);
  await openFresh(page);
  await page.getByTestId('to-chords').click();
  await goes(page, 'I-IV-V-I');
  await expect(pattern(page).locator('.chord-letters')).toHaveText(['C', 'F', 'G', 'C']);

  await page.getByTestId('begin-anew').click();
  await goes(page, '');
  await expect(pattern(page)).toContainText('Choose the first chord below');
  for (const name of ['hear-pattern', 'take-last', 'begin-anew'])
    await expect(page.getByTestId(name)).toBeDisabled();
  const own = page.getByTestId('own-chords');
  for (const name of ['I', 'V', 'vi', 'IV', 'ii'])
    await own.locator(`[data-chord="${name}"]`).click();
  await goes(page, 'I-V-vi-IV-ii');
  await page.getByTestId('take-last').click();
  await goes(page, 'I-V-vi-IV');
  await expect(page).toHaveURL(/#\/chords\/major\/I-V-vi-IV\/C$/);

  await page.getByTestId('hear-pattern').click();
  const inC = chordsIn(await nextPiece(page));
  // C, G, A minor and F, twice, and then C: as the notes they are made of, 0 for C.
  const round = ['0 4 7', '2 7 11', '0 4 9', '0 5 9'];
  expect(inC.map((chord) => chord.notes)).toEqual([...round, ...round, '0 4 7']);
  expect(inC.map((chord) => chord.bass)).toEqual([0, 7, 9, 5, 0, 7, 9, 5, 0]);
  inC.slice(1).forEach((chord, i) => expect(chord.at - inC[i]!.at).toBeCloseTo(1.1, 3));
  // The one that sounds stands out, one after the other.
  for (const i of [0, 1, 2]) {
    await expect(page.getByTestId(`chord-${i}`)).toHaveClass(/sounds/);
    await expect(pattern(page).locator('.sounds')).toHaveCount(1);
  }
  // Pressed once more it stops at once, long before the end.
  await page.getByTestId('hear-pattern').click();
  await expect(page.getByTestId('hear-pattern')).toHaveText('Hear it', { timeout: 1500 });
  await expect(pattern(page).locator('.sounds')).toHaveCount(0);

  await page.getByTestId('chords-key').selectOption('Bb major');
  await goes(page, 'I-V-vi-IV');
  await expect(pattern(page).locator('.chord-letters')).toHaveText(['B♭', 'F', 'Gm', 'E♭']);
  await sounded(page);
  await page.getByTestId('hear-pattern').click();
  const inBb = chordsIn(await nextPiece(page));
  const down = (pc: number) => (pc + 10) % 12;
  expect(inBb.map((chord) => chord.bass)).toEqual(inC.map((chord) => down(chord.bass)));
  expect(inBb.map((chord) => chord.notes)).toEqual(
    inC.map(({ notes }) =>
      notes
        .split(' ')
        .map((pc) => down(Number(pc)))
        .sort((a, b) => a - b)
        .join(' '),
    ),
  );
});

test('it falls silent when the pattern is changed, taken back, or left', async ({ page }) => {
  test.setTimeout(90_000);
  await installRoom(page, { gain: 0 });
  await openFresh(page);
  await open(page, 'chords/major/I-IV/C');
  await page.getByTestId('own-chords').locator('[data-chord="V"]').click();
  const loudness = async () => {
    await recordStart(page);
    await page.waitForTimeout(700);
    return (await recordedSound(page)).peak;
  };
  const ways: [string, () => Promise<unknown>][] = [
    ['a chord more', () => page.getByTestId('own-chords').locator('[data-chord="vi"]').click()],
    ['one step back in the window', () => page.goBack()],
    ['another key', () => page.getByTestId('chords-key').selectOption('D major')],
    ['home', () => page.getByTestId('page-home').click()],
  ];
  for (const [name, change] of ways) {
    await page.getByTestId('hear-pattern').click();
    await expect(page.getByTestId('chord-0')).toHaveClass(/sounds/);
    await expect.poll(loudness, name).toBeGreaterThan(0.01);
    await change();
    await expect(page.locator('.sounds')).toHaveCount(0);
    await page.waitForTimeout(200);
    expect(await loudness(), name).toBeLessThan(0.001);
    if (name !== 'home') await expect(page.getByTestId('hear-pattern')).toHaveText('Hear it');
  }
});

test('a pattern that ends at home is not sent home once more, and it ends by itself', async ({
  page,
}) => {
  await installEar(page);
  await open(page, 'chords/major/V-I/G');
  await page.getByTestId('hear-pattern').click();
  await expect(page.getByTestId('hear-pattern')).toHaveText('Stop');
  const heard = chordsIn(await nextPiece(page));
  expect(heard.map((chord) => chord.bass)).toEqual([2, 7, 2, 7]);
  // The last one rings longer than the others.
  const long = heard.map((chord) => Number(chord.dur.toFixed(3)));
  expect(new Set(long.slice(0, -1)).size).toBe(1);
  expect(long.at(-1)).toBeGreaterThan(1.5 * long[0]!);
  // The second time through it is the same two chords that stand out.
  for (const i of [0, 1, 0, 1]) await expect(page.getByTestId(`chord-${i}`)).toHaveClass(/sounds/);
  await expect(page.getByTestId('hear-pattern')).toHaveText('Hear it', { timeout: 9000 });
});

test('each chord says what it does, and the window’s back button takes a chord back', async ({
  page,
}) => {
  await open(page, 'chords/major/I-V-vi/C');
  const does = page.getByTestId('what-it-does');
  // The last one, until another is picked.
  await expect(does).toContainText('What the chord vi does');
  await expect(does).toContainText('made of A, C and E');
  await expect(does).toContainText('Close to home');
  await page.getByTestId('chord-1').click();
  await expect(does).toContainText('It leans on home. It holds B');
  await expect(page.getByTestId('way-home')).toHaveText(
    'The shortest way home to C: G can stay, B goes up a half step to C and D goes down a whole step to C or up a whole step to E.',
  );
  await expect(page.getByTestId('chord-1')).toHaveAttribute('aria-pressed', 'true');

  await page.getByTestId('more-chords').click();
  await page.getByTestId('guest-chords').locator('[data-chord="♭VII"]').click();
  await goes(page, 'I-V-vi-bVII');
  await expect(does).toContainText('B♭ is not in C major');
  await page.goBack();
  await goes(page, 'I-V-vi');
  // On the page itself one step back is where one came from, and not the chord before.
  await page.getByTestId('own-chords').locator('[data-chord="IV"]').click();
  await goes(page, 'I-V-vi-IV');
  await page.getByTestId('to-degree-lesson').click();
  await expect(page.getByTestId('lesson')).toBeVisible();
  await page.getByTestId('page-back').click();
  await goes(page, 'I-V-vi-IV');
});

test('with the keys alone: the button keeps the focus while the pattern grows, up to eight chords', async ({
  page,
}) => {
  await open(page, 'chords/minor/i/D');
  await expect(pattern(page).locator('.chord-letters')).toHaveText(['Dm']);
  const seven = page.getByTestId('own-chords').locator('[data-chord="VII"]');
  await seven.focus();
  for (let i = 0; i < 3; i += 1) await page.keyboard.press('Enter');
  await goes(page, 'i-VII-VII-VII');
  await expect(seven).toBeFocused();
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('Enter');
  await goes(page, 'i-VII-VII-VII-VII-VII-VII-VII');
  await expect(seven).toBeDisabled();
  await expect(page.getByTestId('chords')).toContainText('8 chords are as many as fit here');
  // Two presses that come quicker than the page can be drawn are two all the same.
  const twice = (el: HTMLElement | SVGElement) => {
    (el as HTMLElement).click();
    (el as HTMLElement).click();
  };
  await page.getByTestId('take-last').evaluate(twice);
  await goes(page, 'i-VII-VII-VII-VII-VII');
  await page.getByTestId('own-chords').locator('[data-chord="iv"]').evaluate(twice);
  await goes(page, 'i-VII-VII-VII-VII-VII-iv-iv');
  // Another kind of key has other chords, so it begins with a pattern of its own.
  await page.getByTestId('chords-key').selectOption('C major');
  await goes(page, 'I-IV-V-I');
  await page.getByTestId('known-patterns').click();
  await page.getByTestId('known-ii-V-I').click();
  await goes(page, 'ii-V-I');
});

test('what usually comes next is counted in every song there is, and a tap goes on with it', async ({
  page,
}) => {
  await open(page, 'chords/major/ii-V/F');
  const has = songs('major', 'ii V');
  const next = page.getByTestId('what-next');
  await expect(next).toHaveAttribute('data-songs', String(has.length));
  const [hits, old, own] = [HITS, OLD, OWN].map(
    (all) => all.filter((song) => song.mode === 'major').length,
  );
  await expect(next).toContainText(
    `Counted in ${hits} hits, ${old} old songs that anybody may have, and ${own} of your library`,
  );
  // Counted here: in how many songs each chord comes after it, wherever that is.
  const count = new Map<string, number>();
  for (const song of has) {
    const after = placesOf(song.letters, letters('ii V')).map((at) => song.letters[at + 2]);
    for (const letter of new Set(after))
      if (letter?.trim()) count.set(letter, (count.get(letter) ?? 0) + 1);
  }
  const most = [...count].sort((a, b) => b[1] - a[1]);
  const rows = page.getByTestId('next-chords').locator('li');
  await expect(rows).toHaveCount(Math.min(5, most.length));
  const shown = await rows.evaluateAll((all) =>
    all.map((row) => [
      row.querySelector('[data-chord]')!.getAttribute('data-chord'),
      row.lastElementChild!.textContent,
    ]),
  );
  expect(shown.map(([, says]) => says)).toEqual(
    most.slice(0, 5).map(([, n]) => `in ${n} of ${has.length}`),
  );
  expect(shown[0]![0]).toBe(numeral(degreeAt(most[0]![0]), 'major'));
  expect(shown[0]![0]).toBe('I');
  // The bars are as long as they say.
  const widths = await rows
    .locator('.meter > span')
    .evaluateAll((all) => all.map((bar) => Number.parseFloat((bar as HTMLElement).style.width)));
  widths.forEach((width, i) => expect(width).toBe(Math.round((100 * most[i]![1]) / has.length)));

  await rows.first().getByRole('button', { name: 'Go on with I, F' }).click();
  await goes(page, 'ii-V-I');
  const same = page.getByTestId('same-way');
  const whole = songs('major', 'ii V I');
  await expect(same).toHaveAttribute(
    'data-free',
    String(whole.filter((s) => OLD.includes(s as never)).length),
  );
  await expect(same).toHaveAttribute(
    'data-own',
    String(whole.filter((s) => OWN.includes(s as never)).length),
  );
  await expect(same).toHaveAttribute(
    'data-hits',
    String(whole.filter((s) => HITS.includes(s as never)).length),
  );

  // The songs of the library are among those that are counted, and so are the ends of songs.
  await open(page, 'chords/major/V-I/F');
  const home = songs('major', 'V I');
  expect(home.filter((s) => OWN.includes(s as never)).length).toBeGreaterThan(0);
  await expect(next).toHaveAttribute('data-songs', String(home.length));
  // (Where a song goes into another key, its way in the old one ends.)
  const ends = home.filter((song) =>
    song.letters.split(' ').some((walk) => walk.endsWith(letters('V I'))),
  ).length;
  await expect(next).toContainText(`V I is in ${home.length} of them. ${ends} end with it.`);

  // Few songs have a pattern as long as this. The page says so, and goes by its end.
  await open(page, 'chords/major/ii-I-V-vi-IV/C');
  expect(songs('major', 'ii I V vi IV').length).toBeLessThan(5);
  expect(songs('major', 'I V vi IV').length).toBeGreaterThan(5);
  await expect(next).toContainText('the whole pattern, so this goes by its end: I V vi IV is in');
  await expect(next).toHaveAttribute('data-songs', String(songs('major', 'I V vi IV').length));
  await open(page, 'chords/major/I-V-vi-IV/C');
  // The same round begun elsewhere leads to that round.
  await page.getByTestId('elsewhere').getByRole('link').first().click();
  await goes(page, 'V-vi-IV-I');
});

test('an old song that goes this way is one tap from being looked up, and one of the library from its chords', async ({
  page,
}) => {
  await installWeb(page, () => mxl(EASY));
  await open(page, 'chords/major/I-IV-V-I/C');
  const free = page.getByTestId('free-songs').getByRole('link');
  await expect(free).toHaveCount(6);
  const all = OLD.filter((s) => s.mode === 'major' && s.letters.includes(letters('I IV V I')));
  await expect(page.getByTestId('all-free-songs')).toHaveText(`Show all ${all.length}`);
  await page.getByTestId('all-free-songs').click();
  await expect(free).toHaveCount(all.length);
  const titles = await free.allTextContents();
  expect([...titles].sort()).toEqual(all.map((song) => song.title).sort());

  // The one that does it most often comes first.
  const often = (title: string) =>
    Math.max(
      ...all
        .filter((s) => s.title === title)
        .map((s) => placesOf(s.letters, letters('I IV V I')).length),
    );
  expect(often(titles[0]!)).toBe(Math.max(...titles.map(often)));

  await free.first().click();
  await expect(page.getByTestId('which-song')).toHaveValue(titles[0]!);
  await expect(page.getByTestId('free-pieces').locator('.find').first()).toContainText(titles[0]!);
  await page.getByTestId('page-back').click();
  await goes(page, 'I-IV-V-I');
  await expect(free).toHaveCount(all.length);
  // Another pattern has a list of its own, and that is short at first.
  await page.getByTestId('take-last').click();
  await goes(page, 'I-IV-V');
  await expect(free).toHaveCount(6);
  await expect(page.getByTestId('all-free-songs')).toBeVisible();

  // A hit opens with its band. From there it is one step back.
  await open(page, 'chords/major/I-V-vi-IV/C');
  const hits = page.getByTestId('hit-songs').getByRole('link');
  await expect(hits).toHaveCount(6);
  const these = songs('major', 'I V vi IV').filter((s) => HITS.includes(s as never));
  await expect(page.getByTestId('all-hit-songs')).toHaveText(`Show all ${these.length}`);
  await page.getByTestId('all-hit-songs').click();
  const names = await hits.allTextContents();
  expect([...names].sort()).toEqual(these.map((song) => song.title).sort());
  await hits.first().click();
  await expect(page.getByTestId('chart')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(names[0]!);
  // What the page says it does most is one tap away, in its own key. It is found there again.
  await expect(page.getByTestId('chart-most')).toBeVisible();
  await page.getByTestId('chart-most').click();
  await expect(pattern(page)).toBeVisible();
  if (await page.getByTestId('all-hit-songs').isVisible())
    await page.getByTestId('all-hit-songs').click();
  await expect(hits.filter({ hasText: names[0]! }).first()).toBeVisible();
  await page.getByTestId('page-back').click();
  await expect(page.getByTestId('chart')).toBeVisible();
  await page.getByTestId('page-back').click();
  await goes(page, 'I-V-vi-IV');

  // In minor there is one that comes with the app.
  const mine = OWN.find((s) => s.mode === 'minor')!;
  const first = [...mine.letters.slice(0, 3)].map(degreeAt);
  await open(page, `chords/minor/${first.map((d) => numeral(d, 'minor')).join('-')}/A`);
  await page.getByTestId('own-songs').getByRole('link', { name: mine.title }).click();
  await expect(page.getByTestId('walk')).toContainText(mine.title);
  const places = placesOf(mine.letters, mine.letters.slice(0, 3));
  await expect(page.getByTestId('walk-marked')).toHaveAttribute(
    'data-places',
    String(places.length),
  );
  const framed = new Set(places.flatMap((from) => [from, from + 1, from + 2]));
  await expect(page.locator('.walk .picked')).toHaveCount(framed.size);
});

test('a song’s own chords stand as numbers over its bars, and each leads to songs that go on like it', async ({
  page,
}) => {
  await openFresh(page);
  for (const song of OWN) {
    await open(page, `song/${song.id}`);
    await page.getByTestId('to-walk').click();
    const steps = page.getByTestId('walk-steps').getByRole('link');
    await expect(steps).toHaveCount(song.steps.length);
    expect(await steps.locator('b').allTextContents()).toEqual(
      song.steps.map((step) => numeral(step, song.mode)),
    );
    expect(await steps.locator('.walk-bar').allTextContents()).toEqual(
      song.steps.map((step) => String(step.bar)),
    );
  }
  const last = OWN.at(-1)!;
  await page.getByTestId('walk-steps').getByRole('link').nth(1).click();
  const from = last.steps.slice(1, 5).map((step) => numeral(step, last.mode));
  await expect(pattern(page).locator('b')).toHaveText(from);
  await page.getByTestId('page-back').click();
  await expect(page.getByTestId('walk')).toContainText(last.title);

  // What a song does most is one tap away. And whoever has come straight here goes back to the song.
  const again = OWN.find((song) => mostRepeated(song.letters))!;
  const most = mostRepeated(again.letters)!;
  await open(page, `walk/${again.id}`);
  await expect(page.getByTestId('walk')).toContainText(`, ${most.times} times.`);
  await page.getByTestId('most-repeated').click();
  await expect(pattern(page).locator('b')).toHaveText(
    [...most.pattern].map((letter) => numeral(degreeAt(letter), again.mode)),
  );
  const tab = await page.context().newPage();
  await open(tab, `walk/${again.id}`);
  await tab.getByTestId('page-back').click();
  await expect(tab.getByTestId('song')).toContainText(again.title);
  await tab.close();

  // Nothing is written down about any of it.
  expect(await storedEvents(page)).toEqual([]);
  expect(await storedDocs(page, 'song')).toEqual([]);
});

test('a song without chord letters says so, and where they can be put in', async ({ page }) => {
  await installWeb(page, () => mxl(EASY));
  await openFresh(page);
  await open(page, 'walk/no-such-song');
  await expect(page.getByTestId('walk')).toContainText('This song is not in your library');
  await open(page, 'add');
  await page.getByTestId('song-file').setInputFiles({
    name: 'made-up.abc',
    mimeType: 'text/plain',
    buffer: Buffer.from(EASY),
  });
  await page.getByTestId('add-practise').click();
  await expect(page.getByTestId('song')).toBeVisible();
  await expect(page.getByTestId('to-walk')).toHaveCount(0);
  const id = page.url().split('/').pop()!;
  await open(page, `walk/${id}`);
  await expect(page.getByTestId('walk')).toContainText('there are no chord letters');
  await page.getByTestId('walk').getByRole('link', { name: 'change its notes' }).click();
  await expect(page.getByTestId('editor')).toBeVisible();
});

/** Everything that the page has kept anywhere, as one text. */
const allThatIsKept = (page: Page) =>
  page.evaluate(async () => {
    const found = [JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage })];
    for (const { name } of await indexedDB.databases()) {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(name!);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      for (const store of db.objectStoreNames)
        found.push(
          await new Promise<string>((resolve) => {
            const request = db.transaction(store).objectStore(store).getAll();
            request.onsuccess = () => resolve(JSON.stringify(request.result));
          }),
        );
      db.close();
    }
    return `${found.join('\n')}\n${document.cookie}\n${location.href}`;
  });

test('Hooktheory is asked with an account of one’s own, and neither the password nor the pass is kept', async ({
  page,
}) => {
  const site = new Hooktheory();
  const asked = await installWeb(page, site.answer);
  await openFresh(page);
  await open(page, 'chords/major/I-V-vi/Eb');
  const card = page.getByTestId('hooktheory');
  await expect(page.getByTestId('their-page')).toHaveAttribute(
    'href',
    'https://www.hooktheory.com/trends#node=1.5.6&key=C',
  );
  await page.getByTestId('open-sign-in').click();
  await expect(page.getByTestId('sign-in')).toBeDisabled();
  await page.getByTestId('their-name').fill(' made-up ');
  await expect(page.getByTestId('sign-in')).toBeDisabled();
  await page.getByTestId('their-password').fill(WRONG);
  await expect(page.getByTestId('their-password')).toHaveAttribute('type', 'password');
  // Nothing has gone anywhere so far.
  expect(asked).toEqual([]);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('their-problem')).toHaveText(
    'Hooktheory does not know this name together with this password.',
  );
  // The name is still there, the wrong password is not.
  await expect(page.getByTestId('their-name')).toHaveValue(' made-up ');
  await expect(page.getByTestId('their-password')).toHaveValue('');
  await page.getByTestId('their-password').fill(PASSWORD);
  await page.getByTestId('sign-in').click();
  await expect(card).toContainText('Signed in as made-up.');
  await expect(page.getByTestId('their-problem')).toHaveCount(0);
  expect(site.asked.map((one) => [one.path, JSON.parse(one.body)])).toEqual([
    ['users/auth', { username: 'made-up', password: WRONG }],
    ['users/auth', { username: 'made-up', password: PASSWORD }],
  ]);

  await page.getByTestId('ask-them').click();
  await expect(page.getByTestId('their-songs').locator('li')).toHaveCount(20);
  expect(site.asked.slice(2)).toEqual([
    {
      path: 'trends/songs',
      query: { cp: '1,5,6', page: '1' },
      method: 'GET',
      body: '',
      pass: 'pass-1-of-made-up',
    },
    {
      path: 'trends/nodes',
      query: { cp: '1,5,6' },
      method: 'GET',
      body: '',
      pass: 'pass-1-of-made-up',
    },
  ]);
  // Kinds of one chord are counted together, and in the key of the page: IV of E flat is A flat.
  const next = page.getByTestId('their-next').locator('li');
  await expect(next).toHaveText([
    /^IVA♭45 in 100 times$/,
    /^♭VIID♭25 in 100 times$/,
    /^IE♭less than 1 in 100 times$/,
  ]);
  await expect(page.getByTestId('their-songs').getByRole('link').first()).toHaveAttribute(
    'href',
    'https://www.hooktheory.com/theorytab/view/nobody-at-all/made-up-song-1',
  );
  await page.getByTestId('more-of-theirs').click();
  await expect(page.getByTestId('their-songs').locator('li')).toHaveCount(23);
  await expect(page.getByTestId('more-of-theirs')).toHaveCount(0);

  const kept = await allThatIsKept(page);
  for (const secret of [PASSWORD, WRONG, 'pass-1-of-made-up']) expect(kept).not.toContain(secret);
  // Another pattern is another question. It is asked when the learner wants it, and not before.
  await next.first().getByRole('button').click();
  await goes(page, 'I-V-vi-IV');
  await expect(page.getByTestId('their-songs')).toHaveCount(0);
  await expect(page.getByTestId('ask-them')).toBeVisible();
  expect(site.asked).toHaveLength(5);

  // The hour is over.
  site.hasRunOut = true;
  await page.getByTestId('ask-them').click();
  await expect(page.getByTestId('their-problem')).toContainText(
    'The hour that Hooktheory gives has run out',
  );
  await expect(page.getByTestId('open-sign-in')).toBeVisible();
  // And after the app was closed nothing of it is left.
  await page.reload();
  await expect(page.getByTestId('hooktheory')).toBeVisible();
  await expect(page.getByTestId('sign-out')).toHaveCount(0);
});

test('when Hooktheory is out of reach, the page says so, and the rest of it goes on', async ({
  page,
}) => {
  const site = new Hooktheory();
  await installWeb(page, site.answer);
  await open(page, 'chords/major/I-IV/C');
  const signIn = async () => {
    if (!(await page.getByTestId('their-name').isVisible()))
      await page.getByTestId('open-sign-in').click();
    await page.getByTestId('their-name').fill('made-up');
    await page.getByTestId('their-password').fill(PASSWORD);
    await page.getByTestId('sign-in').click();
  };
  const problem = page.getByTestId('their-problem');
  for (const answer of ['not for web pages', 'silence', 500] as const) {
    site.only = answer;
    await signIn();
    await expect(problem).toContainText('gave this page no answer');
    await expect(problem).toContainText('Inside Obsidian the app can ask it all the same');
    await expect(page.getByTestId('sign-in')).toHaveText('Sign in');
  }
  site.only = null;
  await signIn();
  await expect(page.getByTestId('sign-out')).toBeVisible();
  await expect(problem).toHaveCount(0);
  site.only = 429;
  await page.getByTestId('ask-them').click();
  await expect(problem).toContainText('one too many');
  site.only = null;
  site.songs = 0;
  await page.getByTestId('ask-them').click();
  await expect(page.getByTestId('their-next')).toBeVisible();
  await expect(page.getByTestId('their-songs').locator('li')).toHaveCount(0);
  await page.getByTestId('sign-out').click();
  await expect(page.getByTestId('open-sign-in')).toBeVisible();

  // It has no number for some chords, and none that are explained for a minor key.
  const before = site.asked.length;
  await open(page, 'chords/minor/i-iv/A');
  await expect(page.getByTestId('hooktheory')).toContainText('only in major');
  await expect(page.getByTestId('open-sign-in')).toHaveCount(0);
  await expect(page.getByTestId('what-next')).toBeVisible();
  expect(site.asked).toHaveLength(before);
});

for (const width of [390, 320])
  test(`on a phone ${width} wide everything fits, and four chords stand side by side`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 740 });
    await open(page, 'chords/major/I-V-vi-IV/F#');
    await page.getByTestId('more-chords').click();
    await page.getByTestId('known-patterns').click();
    await expect(page.getByTestId('what-next')).toBeVisible();
    expect(await offTheSide(page)).toEqual([]);
    const tops = await pattern(page)
      .locator('.chord')
      .evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().top)));
    if (width === 390) expect(new Set(tops).size).toBe(1);
    const sizes = await page
      .locator('.chord')
      .evaluateAll((all) =>
        all.map((one) => one.getBoundingClientRect()).map((r) => Math.min(r.width, r.height)),
      );
    for (const size of sizes) expect(size).toBeGreaterThanOrEqual(44);
    await open(page, `walk/${OWN.toSorted((a, b) => b.steps.length - a.steps.length)[0]!.id}`);
    expect(await offTheSide(page)).toEqual([]);
  });
