// Chord sheets that somebody pastes: what the app makes of the text, how the
// band plays it, how it finds out how long the chords last, and how all of it is
// put right by hand. All words are made up. They mean nothing.

import { expect, test, type Page } from '@playwright/test';

import { parseChord } from '../src/engine/music/chords';
import { dieOf, sheetOf } from '../tests/helpers/chord-sheets';
import { bandIn, hit } from './band';
import { installEar, sounded } from './ear';
import { choose, offTheSide, openFresh, storedDocs, wear } from './helpers';
import { installRoom } from './room';
import { answerOf, BARE, barByBar, LINES, lines, stamp, TEXT } from './sheets';
import { installWeb } from './web';

const dock = (page: Page) => page.getByTestId('chart-now');
const barNow = async (page: Page) =>
  Number((await dock(page).getAttribute('data-bar', { timeout: 1000 })) || -1);
const facts = (page: Page) => page.getByTestId('chart-facts');

/** Pastes a text, and makes a song of it. */
async function paste(page: Page, text: string, title?: string, by?: string): Promise<string> {
  await page.goto('./#/sheet');
  await page.getByTestId('sheet-text').fill(text);
  if (title !== undefined) await page.getByTestId('sheet-title').fill(title);
  if (by !== undefined) await page.getByTestId('sheet-by').fill(by);
  await page.getByTestId('keep-sheet').click();
  await expect(page.getByTestId('chart')).toBeVisible();
  return (await page.getByTestId('chart').getAttribute('data-id'))!;
}
const kept = async (page: Page) =>
  (await storedDocs(page, 'chart')).map(({ id, data }) => ({
    id,
    ...(data as { title: string; meter?: unknown; capo?: number }),
  }));

/** LRCLIB with made-up answers. What it is asked is written down. */
async function installWords(page: Page, answer: () => unknown) {
  const asked: Record<string, string>[] = [];
  await installWeb(page, (url) => {
    const { origin, pathname, searchParams } = new URL(url);
    expect(origin + pathname).toBe('https://lrclib.net/api/search');
    asked.push(Object.fromEntries(searchParams));
    const said = answer();
    return typeof said === 'number' || said === 'silence' ? said : JSON.stringify(said);
  });
  return asked;
}
test('a page of chords is pasted, and becomes a song that the band plays', async ({ page }) => {
  test.setTimeout(60_000);
  await installRoom(page, { gain: 0 });
  await installEar(page);
  await openFresh(page);
  await page.goto('./#/hits');
  await expect(page.getByTestId('own-songs')).toHaveCount(0);
  await page.getByTestId('paste-chords').click();
  await expect(page.getByTestId('sheet')).toBeVisible();
  // Before there are any chords there is nothing to keep, and the page says what it looks for.
  await expect(page.getByTestId('sheet-says')).toHaveCount(0);
  await page.getByTestId('sheet-text').fill('Some words, and nothing else\nin them at all');
  await expect(page.getByRole('heading', { name: 'No chords yet' })).toBeVisible();
  await expect(page.getByTestId('keep-sheet')).toHaveCount(0);
  // "N.C." says that nothing is played there.
  await page.getByTestId('sheet-text').fill('N.C.   N.C.\nLa la la la la');
  await expect(page.getByTestId('sheet')).toContainText('No chords yet');
  await expect(page.getByTestId('keep-sheet')).toHaveCount(0);

  await page.getByTestId('sheet-text').fill(TEXT);
  await expect(page.getByTestId('sheet-parts')).toHaveText(
    '4 parts: Intro, Verse 1, Chorus and Verse 2. 9 lines in all.',
  );
  await expect(page.getByTestId('sheet-chords').getByRole('button')).toHaveText([
    ...['G', 'D', 'Em', 'C'],
  ]);
  await expect(page.getByTestId('sheet-says')).toContainText('at home on G major');
  await expect(page.getByTestId('sheet-says')).toContainText(
    'With the capo at fret 2 that your text asks for it sounds in A major.',
  );
  // What it cannot read it says, and where that stands.
  await expect(page.getByTestId('sheet-unread').getByRole('listitem')).toHaveText([
    '“G7x” in row 15',
  ]);
  // A chord can be heard at once: these three keys.
  await sounded(page);
  await page.getByTestId('sheet-chords').getByRole('button', { name: 'Hear Em' }).click();
  const chord = await expect
    .poll(async () => (await sounded(page)).tones.map(({ midi }) => midi % 12).sort())
    .toEqual([11, 4, 7].sort());
  expect(chord).toBeUndefined();

  // Name and singer stand in the text already.
  await expect(page.getByTestId('sheet-title')).toHaveValue('Made Up River');
  await expect(page.getByTestId('sheet-by')).toHaveValue('Nobody At All');
  await page.getByTestId('keep-sheet').click();
  await expect(page.getByTestId('chart')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Made Up River');
  // The chords stand there as in the text, and the page says how it sounds with the capo.
  expect(await lines(page)).toEqual(barByBar);
  await expect(page.getByTestId('chart')).toHaveAttribute('data-by', '-2');
  await expect(page.getByTestId('chart-key').locator('option:checked')).toHaveText(
    'G major, as in your text',
  );
  await expect(page.getByTestId('key-says')).toContainText(
    'You read and play G major. To sound in A major, set the transpose of your keyboard to +2, or put a capo on the second fret of a guitar.',
  );
  await expect(facts(page)).toContainText('Speed120beats a minute');
  // 24 bars of two seconds.
  await expect(facts(page)).toContainText('Length0:48');
  await expect(page.locator('.chart-sung').first()).toHaveText('Lo the mandle, ro the river');
  await expect(page.locator('.chart-sung')).toHaveCount(8);
  // For singing from memory they can be hidden.
  await page.getByTestId('words-hide').click();
  await expect(page.locator('.chart-sung')).toHaveCount(0);
  await page.getByTestId('words-hide').click();
  await expect(page.locator('.chart-sung')).toHaveCount(8);

  // The band plays it: the bass is on the root of every bar, and the piano plays its chord.
  const chords = LINES.flatMap((line) => line.split(' ')).map((name) => parseChord(name)!);
  await sounded(page);
  await page.getByTestId('chart-play').click();
  await expect.poll(() => barNow(page), { timeout: 15_000 }).toBe(1);
  const all = await sounded(page);
  const [beat, begin] = [0.5, all.clicks[0]! + 4 * 0.5];
  expect(all.clicks).toHaveLength(4);
  const heard = bandIn(all).map((one) => ({ ...one, beats: (one.at - begin) / beat }));
  const roots = heard.filter(
    ({ by, beats }) => by === 'bass' && Math.abs(beats / 4 - Math.round(beats / 4)) < 0.01,
  );
  expect(roots.length).toBeGreaterThan(3);
  for (const { beats, midi } of roots)
    expect(Math.round(midi) % 12, `bar ${beats / 4}`).toBe(chords[Math.round(beats / 4)]!.root);
  const piano = heard.filter(({ by }) => by === 'piano');
  expect(piano.length).toBeGreaterThan(8);
  for (const { beats, midi } of piano)
    expect(chords[Math.floor(beats / 4 + 0.01)]!.pitchClasses).toContain(Math.round(midi) % 12);
  // In the first verse its words stand in front.
  await expect.poll(() => barNow(page), { timeout: 15_000 }).toBe(4);
  await expect(dock(page)).toContainText('Lo the mandle, ro the river');
  await page.getByTestId('dock-stop').click();

  // It is still there tomorrow, and stands in the list.
  await page.reload();
  await expect(page.getByTestId('chart')).toBeVisible();
  expect(await lines(page)).toEqual(barByBar);
  await page.goto('./#/hits');
  const row = page.getByTestId('own-songs').getByRole('listitem');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Made Up River');
  await expect(row).toContainText('Nobody At All');
  // (C, F and G are what somebody knows to begin with.)
  await expect(row).toContainText('Am to learn first');
  await row.getByRole('link').click();
  await expect(page.getByTestId('chart')).toBeVisible();
});

test('when each line is sung is looked up, and from that the app knows how long its chords last', async ({
  page,
}) => {
  test.setTimeout(60_000);
  // A sheet as people write them, made from a hit whose bars are known. Its text says nothing about them.
  const { chart } = hit('hit-145');
  const made = sheetOf(chart, dieOf(5))!;
  const timed = made.timed.map(({ at, words }) => `${stamp(at)} ${words}`).join('\n');
  const asked = await installWords(page, () => [
    answerOf(1, 200, `[00:10.00] Words of quite another song\n[00:14.00] that nobody asked for`),
    answerOf(2, 151, null),
    answerOf(3, 152, timed),
  ]);
  await openFresh(page);
  await paste(page, made.text, 'A Name', 'Somebody');
  const lengths = page.getByTestId('lengths');
  await expect(lengths).toHaveAttribute('data-known', '0');
  await expect(lengths).toContainText('For now that is a guess');
  await expect(page.getByTestId('chart-controls')).toContainText('which is only a guess');
  // Nobody is asked before somebody wants it.
  expect(asked).toEqual([]);

  await page.getByTestId('look-up-times').click();
  const sung = made.truth.filter(({ isSung }) => isSung).length;
  await expect
    .poll(async () => Number(await lengths.getAttribute('data-known')))
    .toBeGreaterThan(0);
  expect(asked).toEqual([{ track_name: 'A Name', artist_name: 'Somebody' }]);
  const known = Number(await lengths.getAttribute('data-known'));
  expect(known).toBeGreaterThanOrEqual(0.9 * sung);
  expect(known).toBeLessThanOrEqual(sung);
  await expect(lengths).toContainText('from LRCLIB');
  const tempo = (4 * 60) / made.bar;
  expect(Math.abs(Number(await lengths.getAttribute('data-tempo')) / tempo - 1)).toBeLessThan(0.03);
  await expect(page.getByTestId('chart-controls')).toContainText(', as on the record');
  // Each line has as many bars as on the record.
  const counted = (await lines(page)).map((line) => line.split(' | ').length);
  const real = made.truth.map(({ long }) => long / 8);
  expect(counted).toHaveLength(real.length);
  const right = counted.filter((bars, i) => bars === real[i]).length;
  expect(right).toBeGreaterThanOrEqual(0.9 * real.length);

  // Now a light can run along with the record. In the middle of each line it is on that line.
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  await page.getByTestId('chart-record').click();
  const start = made.truth[0]!.from;
  let gone = 0;
  const off: string[] = [];
  for (const [i, { from, long }] of made.truth.entries()) {
    const to = made.truth[i + 1]?.from ?? from + (long / 8) * made.bar;
    const middle = Math.round(((from + to) / 2 - start) * 1000);
    await page.clock.runFor(middle - gone);
    gone = middle;
    const lit = await page
      .getByTestId('landscape')
      .locator('.chart-line')
      .evaluateAll((all) => all.findIndex((line) => line.querySelector('.chart-bar.now')));
    if (lit !== i) off.push(`line ${i} at ${from} s: ${lit}`);
  }
  expect(off).toEqual([]);

  // What was found out is kept, and what stood in the text of the site is not: only seconds are.
  const [doc] = await storedDocs(page, 'chart');
  expect(JSON.stringify(doc!.data)).not.toContain('quite another song');
  expect(doc!.data).toMatchObject({ timesFrom: 'LRCLIB', seconds: 152 });
});

test('where LRCLIB cannot help, the page says why', async ({ page, context }) => {
  let says: unknown = 500;
  const asked = await installWords(page, () => says);
  await openFresh(page);
  await paste(page, BARE);
  const look = page.getByTestId('look-up-times');
  const lengths = page.getByTestId('lengths');
  await look.click();
  await expect(page.getByTestId('times-trouble')).toHaveText(
    'LRCLIB did not answer. Try again in a moment.',
  );
  await expect(look).toBeEnabled();

  // It does not have the song. It is asked with less and less of the names, and then the page gives up.
  says = [];
  asked.length = 0;
  await look.click();
  await expect(page.getByTestId('no-times')).toContainText(
    'LRCLIB does not have “Made Up River” by Nobody At All.',
  );
  await expect(page.getByTestId('times-trouble')).toHaveCount(0);
  expect(asked).toEqual([
    { track_name: 'Made Up River', artist_name: 'Nobody At All' },
    { q: 'Made Up River Nobody At All' },
  ]);

  // It has a song of this name, but another one, or only the words without the seconds.
  // (Nearly all songs have some words in common. These even have three of them in a row.)
  const other = [
    'The one and the other',
    'the nine, the ten and so',
    'over the hills',
    'and the end',
  ];
  says = [
    answerOf(1, 60, null),
    answerOf(2, 60, other.map((words, i) => `${stamp(5 + 4 * i)} ${words}`).join('\n')),
  ];
  await look.click();
  await expect(page.getByTestId('other-words')).toContainText('with other words');
  await expect(page.getByTestId('no-times')).toHaveCount(0);
  await expect(lengths).toHaveAttribute('data-known', '0');
  expect(await lines(page)).toEqual(barByBar);

  says = 'silence';
  await context.setOffline(true);
  await look.click();
  await expect(page.getByTestId('times-trouble')).toHaveText(
    'You are offline, so nothing can be looked up.',
  );
  await context.setOffline(false);

  // The right one after all. At 96 a minute a bar lasts two and a half seconds: the last line of each
  // verse has twice as many as it seemed.
  const at = [10, 15, 20, 25, 35, 45, 55, 60];
  const words = BARE.split('\n').filter(
    (row) => /^[A-Za-z]+ [a-z]/.test(row) && !/^Made/.test(row),
  );
  expect(words).toHaveLength(8);
  says = [answerOf(3, 71, words.map((row, i) => `${stamp(at[i]!)} ${row}`).join('\n'))];
  await look.click();
  await expect(lengths).toHaveAttribute('data-known', '8');
  expect(Math.abs(Number(await lengths.getAttribute('data-tempo')) - 96)).toBeLessThan(2);
  await expect(page.getByTestId('other-words')).toHaveCount(0);
  const counted = async () => (await lines(page)).map((line) => line.split(' | ').length);
  expect(await counted()).toEqual([4, 2, 2, 2, 4, 4, 4, 2, 2]);

  // Whether a beat is a beat or half of one nobody can tell from the words. For that there is a button.
  await page.getByTestId('twice-as-fast').click();
  await expect(lengths).not.toHaveAttribute('data-tempo', /^9/);
  expect((await counted()).slice(1)).toEqual([4, 4, 4, 8, 8, 8, 4, 4]);
  await page.getByTestId('half-as-fast').click();
  await expect(lengths).toHaveAttribute('data-tempo', /^9/);
  expect((await counted()).slice(1)).toEqual([2, 2, 2, 4, 4, 4, 2, 2]);
});

test('a song is tapped along with the record, line by line', async ({ page }) => {
  await openFresh(page);
  await paste(page, BARE);
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  let gone = 0;
  const until = async (seconds: number) => {
    await page.clock.runFor(Math.round((seconds - gone) * 1000));
    gone = seconds;
  };
  await page.getByTestId('tap-along').click();
  const tapping = page.getByTestId('tap-page');
  const tap = page.getByTestId('tap-line');
  await expect(tapping).toHaveAttribute('data-done', '0');
  await expect(tap).toHaveText('The record begins');
  // Whoever changes their mind keeps what was there.
  await page.getByTestId('tap-stop').click();
  await expect(page.getByTestId('lengths')).toHaveAttribute('data-known', '0');
  await page.getByTestId('tap-along').click();

  // The record begins, and after a second and a half its first chord. A bar lasts two and a half seconds,
  // and the third line of the first verse has four of them.
  await tap.click();
  await expect(tap).toHaveText('Line 1 of 9');
  await expect(tapping).toContainText('G  D  Em  C');
  await expect(page.getByTestId('tap-done')).toHaveCount(0);
  await until(1.5);
  await tap.click();
  await expect(tapping).toHaveAttribute('data-done', '1');
  await expect(tapping).toContainText('Lo the mandle, ro the river');
  // The next line stands there already, so that nobody is surprised by it.
  await expect(tapping).toContainText('ka lo mi the ten and so');
  // With a key of the computer it goes as well, and one that is held down is one tap.
  await until(11.5);
  await expect(tap).toBeFocused();
  await page.keyboard.down(' ');
  await page.keyboard.down(' ');
  await page.keyboard.up(' ');
  await expect(tapping).toHaveAttribute('data-done', '2');
  await until(16.5);
  await page.keyboard.press('Enter');
  await expect(tapping).toHaveAttribute('data-done', '3');
  // Too early by a mile: one back, and again.
  await until(18);
  await tap.click();
  await expect(tapping).toHaveAttribute('data-done', '4');
  await page.getByTestId('tap-back').click();
  await expect(tapping).toHaveAttribute('data-done', '3');
  await expect(tapping).toContainText('vi the mandle, no the river');
  // What counts is when the finger comes down, however long it stays there.
  await until(21.5);
  await tap.hover();
  await page.mouse.down();
  await expect(tapping).toHaveAttribute('data-done', '4');
  await until(23);
  await page.mouse.up();
  await expect(tapping).toHaveAttribute('data-done', '4');
  await until(31.5);
  await tap.click();
  // One that is missed is left out.
  await until(37);
  await expect(tapping).toContainText('Sha la mi, sha la mi, sha la');
  await page.getByTestId('tap-skip').click();
  for (const second of [46.5, 56.5, 61.5]) {
    await until(second);
    await tap.click();
  }
  await expect(tapping).toHaveAttribute('data-done', '9');
  await expect(tapping).toContainText('That was the last line.');
  await expect(tap).toHaveCount(0);
  await page.getByTestId('tap-done').click();

  const lengths = page.getByTestId('lengths');
  // (While it is written down the clock of the page has to go on.)
  await expect
    .poll(async () => {
      await until(gone + 0.1);
      return lengths.getAttribute('data-known');
    })
    .toBe('8');
  await expect(lengths).toContainText('from your taps');
  await expect(lengths).toHaveAttribute('data-tempo', '96');
  const now = await lines(page);
  expect(now.map((line) => line.split(' | ').length)).toEqual([4, 2, 2, 4, 2, 4, 4, 2, 2]);
  // The light runs along with the record from the first chord on, and is where the taps were.
  await until(gone + 0.5);
  await page.getByTestId('chart-record').click();
  const begun = gone;
  const first = [0, 4, 6, 8, 12, 14, 18, 22, 24];
  for (const [i, second] of [1.5, 11.5, 16.5, 21.5, 31.5].entries()) {
    await until(begun + second - 1.5 + 0.2);
    expect(await barNow(page), `line ${i}`).toBe(first[i]);
  }
});

test('a line that is wrong is put right, and all that are like it', async ({ page }) => {
  await openFresh(page);
  await paste(page, BARE);
  const line = (i: number) => page.getByTestId(`change-line-${i}`);
  const editor = page.getByTestId('line-editor');
  const sum = page.getByTestId('line-sum');
  await line(1).click();
  // It opens under the line that it changes.
  await expect(
    page.getByTestId('landscape').locator('.chart-line').nth(1).getByTestId('line-editor'),
  ).toBeVisible();
  await expect(editor).toHaveCount(1);
  await expect(page.getByTestId('long-0')).toHaveValue('0');
  await expect(page.getByTestId('long-1')).toHaveValue('4');
  await expect(sum).toHaveText('Together 2 bars.');
  await expect(page.getByTestId('same-lines')).toBeChecked();
  await expect(editor).toContainText('The other 2 lines with these chords as well');

  // The D lasts two bars, in every line of this kind.
  await page.getByTestId('long-2').selectOption({ label: '2 bars' });
  await expect(sum).toHaveText('Together 3 bars.');
  await page.getByTestId('keep-lengths').click();
  await expect(editor).toHaveCount(0);
  const longer = [...barByBar];
  for (const i of [1, 3, 7]) longer[i] = 'G | D | D';
  await expect.poll(() => lines(page)).toEqual(longer);

  // In one of them only the chord of the line before goes on for half a bar.
  await line(3).click();
  await page.getByTestId('long-0').selectOption({ label: '2 beats' });
  await page.getByTestId('long-1').selectOption({ label: '2 beats' });
  await page.getByTestId('long-2').selectOption({ label: '3 beats' });
  await expect(sum).toHaveText(
    'Together 7 beats. The last chord gets the rest, so the line has 2 bars.',
  );
  await page.getByTestId('same-lines').uncheck();
  await page.getByTestId('keep-lengths').click();
  longer[3] = 'C G | D';
  await expect.poll(() => lines(page)).toEqual(longer);

  // Changed, and left as it was after all.
  await line(8).click();
  await page.getByTestId('long-1').selectOption({ label: '1 beat' });
  await editor.getByRole('button', { name: 'Leave it' }).click();
  await expect(editor).toHaveCount(0);
  expect(await lines(page)).toEqual(longer);

  // The text gets a line more at its beginning, and another word. What was put right stays where it belongs.
  await page.getByTestId('change-text').click();
  const text = page.getByTestId('sheet-text');
  await expect(text).toHaveValue(BARE);
  await text.fill(
    BARE.replace('[Verse 1]', '[Before]\nD  G  D  G\n\n[Verse 1]').replace(
      'no the river',
      'oh river',
    ),
  );
  await page.getByTestId('keep-sheet').click();
  await expect(page.getByTestId('chart')).toBeVisible();
  longer.splice(1, 0, 'D | G | D | G');
  await expect.poll(() => lines(page)).toEqual(longer);
  await expect(page.locator('.chart-sung').nth(2)).toHaveText('vi the mandle, oh river');
  // The song is made, so one step back does not lead into its text any more.
  await expect(page.getByTestId('page-back')).toHaveCount(0);
});

test('the speed, the beat, the key and the capo can be said, and a song can be taken away', async ({
  page,
}) => {
  await openFresh(page);
  const id = await paste(page, TEXT);
  const tempo = page.getByTestId('sheet-tempo');
  await expect(tempo).toHaveValue('');
  await expect(tempo).toHaveAttribute('placeholder', '120');
  await tempo.fill('80');
  await tempo.press('Enter');
  await expect(facts(page)).toContainText('Speed80');
  // Nobody plays that fast. Then what the text says counts again, as it does when nothing is said.
  await tempo.fill('900');
  await tempo.press('Enter');
  await expect(facts(page)).toContainText('Speed120');

  await page.getByTestId('sheet-meter').selectOption('3/4');
  await expect(facts(page)).toContainText('Beat3/4');
  // A bar is shorter now, and a line has as many as before.
  await expect(facts(page)).toContainText('Length0:36');
  expect(await lines(page)).toEqual(barByBar);
  await page.getByTestId('sheet-meter').selectOption('4/4');

  // The likeliest keys come first. The chords stay, and what each of them does is another thing.
  const home = page.getByTestId('sheet-home');
  const likely = home.locator('optgroup').first().locator('option');
  await expect(likely).toHaveCount(3);
  await expect(likely.first()).toHaveText('G major');
  // It is the key of the text, though with the capo everything sounds in A.
  await expect(home).toHaveValue('G');
  await expect(home.locator('option')).toHaveCount(24);
  await home.selectOption('Em');
  await expect(facts(page)).toContainText('KeyE minor');
  await expect(home).toHaveValue('Em');
  await expect(page.getByTestId('landscape').locator('[data-bar="2"]')).toHaveAttribute(
    'aria-label',
    /^Bar 3: Em, i, home/,
  );
  expect(await lines(page)).toEqual(barByBar);
  await home.selectOption('G');

  // Without a capo it sounds as it is played.
  await expect(page.getByTestId('sheet-capo')).toHaveValue('2');
  await page.getByTestId('sheet-capo').selectOption('0');
  await expect(page.getByTestId('chart')).toHaveAttribute('data-by', '0');
  await expect(page.getByTestId('key-says')).toHaveCount(0);
  await expect(page.getByTestId('chart-key').locator('option:checked')).toHaveText(
    'G major, as in your text',
  );
  await page.getByTestId('sheet-capo').selectOption('5');
  await expect(page.getByTestId('chart')).toHaveAttribute('data-by', '-5');
  await expect(page.getByTestId('key-says')).toContainText('To sound in C major');
  expect(await lines(page)).toEqual(barByBar);

  // Two changes at the same moment: none is lost.
  await page.evaluate(() => {
    for (const [name, value] of [
      ['sheet-meter', '6/8'],
      ['sheet-capo', '3'],
    ] as const) {
      const field = document.querySelector<HTMLSelectElement>(`[data-testid="${name}"]`)!;
      field.value = value;
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  await expect
    .poll(async () => (await kept(page)).map(({ meter, capo }) => ({ meter, capo })))
    .toEqual([{ meter: { num: 6, den: 8 }, capo: 3 }]);

  // It is found by its name and by who sings it, beside the songs with notes.
  await page.goto('./#/add/nobody%20river');
  await expect(page.getByTestId('mine').getByRole('link')).toHaveText(['Made Up River']);
  await page.getByTestId('mine').getByRole('link').click();
  await expect(page.getByTestId('chart')).toHaveAttribute('data-id', id);

  // It is taken away only when somebody has said so twice.
  await page.getByTestId('drop-sheet').click();
  await page.getByRole('button', { name: 'Leave it' }).click();
  expect((await kept(page)).map(({ title }) => title)).toEqual(['Made Up River']);
  await page.getByTestId('drop-sheet').click();
  await page.getByTestId('drop-sheet-now').click();
  await expect(page.getByTestId('hits')).toBeVisible();
  await expect(page.getByTestId('own-songs')).toHaveCount(0);
  expect(await kept(page)).toEqual([]);
  await page.goto(`./#/chart/${id}`);
  await expect(page.getByTestId('chart')).toContainText(
    'There is no such song among yours any more.',
  );
});

test('a search that finds nothing leads to the sites with chords, and back with what was found', async ({
  page,
}) => {
  await installWeb(page, () => 404);
  await openFresh(page);
  await page.goto('./#/songs');
  await expect(page.getByTestId('songs')).toBeVisible();
  await page.goto('./#/add/zubble%20wum');
  await page.getByTestId('paste-found').click();
  await expect(page.getByTestId('sheet')).toBeVisible();
  // The words of the search are the name, until the text says another.
  for (const site of ['Ultimate Guitar', 'Chordify'])
    await expect(
      page.getByRole('link', { name: `Look for “zubble wum” at ${site}` }),
    ).toHaveAttribute('href', /zubble(%20|\+)wum/);
  await page.getByTestId('sheet-text').fill('G  C\nLa la la\nD  G\nla la');
  await expect(page.getByTestId('sheet-title')).toHaveValue('zubble wum');
  await page.getByTestId('sheet-text').fill(BARE);
  await expect(page.getByTestId('sheet-title')).toHaveValue('Made Up River');
  // What somebody has typed themselves stays.
  await page.getByTestId('sheet-title').fill('My own name for it');
  await page.getByTestId('sheet-text').fill('G  C\nLa la la\nD  G\nla la');
  await expect(page.getByTestId('sheet-title')).toHaveValue('My own name for it');
  // Whoever looks somewhere else in between finds it all again.
  await page.getByRole('link', { name: 'Or look among the 742 hits' }).click();
  await expect(page.getByTestId('hits')).toBeVisible();
  await page.getByTestId('page-back').click();
  await expect(page.getByTestId('sheet-text')).toHaveValue('G  C\nLa la la\nD  G\nla la');
  await expect(page.getByTestId('sheet-title')).toHaveValue('My own name for it');
  await page.getByTestId('sheet-by').fill('');
  await page.getByTestId('keep-sheet').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('My own name for it');
  expect(await lines(page)).toEqual(['G | C', 'D | G']);
  // One step back is what lay before the search, and the page for the next one is empty.
  await page.getByTestId('page-back').click();
  await expect(page.getByTestId('songs')).toBeVisible();
  await page.getByTestId('to-sheet').click();
  await expect(page.getByTestId('sheet-text')).toHaveValue('');
});

test('on the narrowest phone nothing of a chord sheet is cut off, and in the dark it can be read as well', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await openFresh(page);
  // Long words, long names, and more chords in a line than fit beside each other.
  const long = `${TEXT}

[Instrumental Interlude with a Long Name]
F#m7b5  B7/D#  Ebmaj7  Abm7/Gb  Dbsus4  G#dim  C#m7  F#7
Unbelievablementary, extraordinarily longwindednesses`;
  const id = await paste(page, long, 'A Title that is Rather Long for the Narrowest of all Phones');
  const cut: string[] = [];
  for (const [look, textSize, width] of [
    ['folio', 100, 360],
    ['folio', 140, 320],
    ['charcoal', 140, 320],
  ] as const) {
    await page.setViewportSize({ width, height: 640 });
    await wear(page, look);
    await choose(page, { textSize });
    // (The letters on the hills come with the app, and are the same everywhere. All others may be wider.)
    const wider =
      '* { letter-spacing: 0.08em } .hill-name, .hill-name * { letter-spacing: normal }';
    if (width === 320) await page.addStyleTag({ content: wider });
    const check = async (where: string) => {
      await page.evaluate(() => document.fonts.ready);
      const wide = await offTheSide(page);
      if (wide.length > 0) cut.push(`${look}, ${width} px, ${where}: ${wide.slice(0, 4).join()}`);
    };
    await page.goto('./#/sheet');
    await page.getByTestId('sheet-text').fill(long);
    await expect(page.getByTestId('sheet-chords')).toBeVisible();
    await check('pasting');
    await page.getByTestId('sheet-text').fill('');
    await page.goto(`./#/chart/${id}`);
    await expect(page.getByTestId('put-right')).toBeVisible();
    await check('the song');
    await page.getByTestId('change-line-9').click();
    await expect(page.getByTestId('line-editor')).toBeVisible();
    await check('one line');
    await page.getByTestId('drop-sheet').click();
    await check('taking it away');
    await page.getByTestId('tap-along').click();
    // The button for the taps is in sight at once, as large as a thumb, and the thumb can stay where it is.
    const button = page.getByTestId('tap-line');
    await expect(page.getByRole('heading', { name: 'Tap along' })).toBeInViewport({ ratio: 0.99 });
    await expect(button).toBeInViewport({ ratio: 0.99 });
    const { x, y, width: wide, height } = (await button.boundingBox())!;
    expect(height).toBeGreaterThan(60);
    const tap = () => page.mouse.click(x + wide / 2, y + height / 2);
    await tap();
    await check('tapping along');
    for (let line = 1; line <= 10; line += 1) {
      await expect(button).toHaveText(`Line ${line} of 10`);
      await tap();
    }
    await expect(page.getByTestId('tap-page')).toContainText('That was the last line.');
    await page.goto('./#/hits');
    await expect(page.getByTestId('own-songs')).toBeVisible();
    await check('the list');
  }
  expect(cut).toEqual([]);
});
