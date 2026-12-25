// The hits with their chords: which of them somebody can play who knows a few
// chords, the band that plays them, the record they run along with, and their
// words. What sounds is read off what the page gives to the browser's sound
// machine, and what should sound from the book of chords itself.

import { expect, test, type Page } from '@playwright/test';

import { bandIn, BOOK, chordAt, hit, sinceItBegan, watchLight, type Heard } from './band';
import { installEar, sounded } from './ear';
import { hz, openFresh, storedDocs } from './helpers';
import { installRoom, recordedSound, recordStart } from './room';
import { installWeb, nothing } from './web';

const dock = (page: Page) => page.getByTestId('chart-now');
const barNow = async (page: Page) =>
  Number((await dock(page).getAttribute('data-bar', { timeout: 1000 })) || -1);
const open = async (page: Page, address: string) => {
  await page.goto(`./#/${address}`);
  await expect(page.getByTestId('chart')).toBeVisible();
};
const count = async (page: Page) =>
  Number(await page.getByTestId('able-count').getAttribute('data-count'));
const listed = (page: Page) => page.getByTestId('hit-list').getByRole('listitem');

test('the chords somebody can play open songs, and the app remembers them', async ({ page }) => {
  await openFresh(page);
  // Home has a way there, and so has the page with the songs, which says how many three chords open.
  await expect(page.getByTestId('card-hits')).toHaveAttribute('href', '#/hits');
  await page.goto('./#/songs');
  const card = await page.getByTestId('hits-card').textContent();
  const [, all, three] = /^\D*(\d+) songs.*play (\d+) of them/.exec(card!)!;
  expect(Number(all)).toBe(BOOK.length);
  await page.getByTestId('to-hits').click();
  await expect(page.getByTestId('hits')).toBeVisible();
  await expect(page.getByTestId('able')).toHaveAttribute('data-known', '0 5 7');
  expect(await count(page)).toBe(Number(three));
  await expect(listed(page)).toHaveCount(12);

  // The chord that is worth most stands first, and it keeps its promise.
  const best = page.getByTestId('opens').getByRole('listitem').first();
  const [, more] = /(\d+) more songs/.exec((await best.textContent())!)!;
  const name = await best.getByRole('button').textContent();
  expect(name).toBe('Am');
  await best.getByRole('button').click();
  await expect.poll(() => count(page)).toBe(Number(three) + Number(more));
  await expect(page.getByTestId('knows-9m')).toHaveAttribute('aria-pressed', 'true');
  await expect(best.getByRole('button')).not.toHaveText('Am');

  // It is still known the next time, on every page.
  const kept = async () =>
    (await storedDocs(page, 'settings')).map(
      (doc) => (doc.data as { knownChords?: string[] }).knownChords,
    );
  await expect.poll(kept).toContainEqual(['0', '5', '7', '9m']);
  await page.reload();
  await expect(page.getByTestId('able')).toHaveAttribute('data-known', '0 5 7 9m');
  expect(await count(page)).toBe(Number(three) + Number(more));

  // Songs of one time only, and then more of them.
  await page.getByTestId('from-1970').click();
  const years = async () =>
    (await listed(page).allTextContents()).map((text) => Number(/, (19\d\d)/.exec(text)![1]));
  for (const year of await years()) expect(Math.floor(year / 10)).toBe(197);
  const before = (await years()).length;
  await page.getByTestId('more-hits').click();
  expect((await years()).length).toBeGreaterThan(before);
  await page.getByRole('button', { name: 'All years' }).click();

  // The rarer chords come when they are asked for. With every one of them nearly all songs can be played.
  await page.getByTestId('all-chords').click();
  await expect(page.getByTestId('able').locator('.able')).toHaveCount(24);
  await expect(page.getByTestId('all-chords')).toHaveCount(0);

  // One is picked: it is in a key in which all of its chords are among those that are known.
  await page.getByTestId('pick-hit').click();
  await expect(page.getByTestId('chart')).toBeVisible();
  const chords = await page
    .locator('.chart-chords [data-chord]')
    .evaluateAll((them) => them.map((one) => one.getAttribute('data-chord')));
  expect(chords.length).toBeGreaterThan(0);
  for (const chord of chords) expect(['C', 'F', 'G', 'Am']).toContain(chord);
  await expect(page.getByTestId('chart-plain')).toBeChecked();
  await page.getByTestId('page-back').click();
  await expect(page.getByTestId('hits')).toBeVisible();

  // Somebody who knows none is told so, and there is nothing to pick.
  for (const chord of ['0', '5', '7', '9m']) await page.getByTestId(`knows-${chord}`).click();
  expect(await count(page)).toBe(0);
  await expect(page.getByTestId('pick-hit')).toBeDisabled();
  await expect(page.getByRole('heading', { name: 'None yet' })).toBeVisible();

  // Whoever knows one of the rarer ones finds it at once when they come back.
  await page.getByTestId('all-chords').click();
  await page.getByTestId('knows-11m').click();
  await expect.poll(kept).toContainEqual(['11m']);
  await page.reload();
  await expect(page.getByTestId('knows-11m')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('able').locator('.able')).toHaveCount(24);
});

test('a song is found by its name or its singer, and what is missing for it is said', async ({
  page,
}) => {
  await openFresh(page);
  await page.goto('./#/hits');
  const search = page.getByTestId('which-hit');
  await search.fill('runaround sue');
  await expect(listed(page)).toHaveCount(1);
  await expect(listed(page)).toContainText('Dion, 1961');
  await expect(page.getByTestId('lacks-hit-145')).toHaveText('Am to learn first');
  // One of them that can be played says nothing of the kind.
  await search.fill('bad moon rising');
  await expect(listed(page)).toHaveCount(1);
  await expect(page.getByTestId('hit-852')).toBeVisible();
  await expect(page.getByTestId('lacks-hit-852')).toHaveCount(0);

  await search.fill('beatles');
  await expect.poll(() => listed(page).count()).toBeGreaterThan(5);
  for (const text of await listed(page).allTextContents()) expect(text).toContain('The Beatles');

  // Where not every word is found the nearest come, and it says so.
  await search.fill('runaround zebra');
  await expect(page.getByTestId('no-hit')).toHaveText(
    'None of the 742 songs has all of these words. The nearest are:',
  );
  await expect(page.getByTestId('hit-145')).toBeVisible();
  await search.fill('qqqq');
  await expect(page.getByTestId('no-hit')).toHaveText('None of the 742 songs has these words.');
  await expect(listed(page)).toHaveCount(0);

  // The words of a search can come in the address. Then what is found stands first.
  await page.goto('./#/hits/bad%20moon');
  await expect(search).toHaveValue('bad moon');
  await expect(listed(page)).toHaveCount(1);
  const top = (id: string) =>
    page.getByTestId(id).evaluate((one) => one.getBoundingClientRect().top);
  expect(await top('hit-list')).toBeLessThan(await top('able'));
  // It opens in the key in which it is easiest, with its chords made plain.
  await page.getByTestId('hit-852').click();
  await expect(page.getByTestId('chart')).toHaveAttribute('data-by', '-2');
  await expect(page.getByTestId('chart-key')).toHaveValue('-2');
  await expect(page.getByTestId('chart-facts')).toContainText('C major');
  await expect(page.getByTestId('key-says')).toContainText('transpose of your keyboard to +2');
});

test('what the band plays is what stands there, and the light is where the sound is', async ({
  page,
}) => {
  test.setTimeout(60_000);
  // Fast, with bars of one chord and bars of two: D, A G, D, D.
  const { bars, chart, beat, eighth } = hit('hit-852');
  await installRoom(page, { gain: 0 });
  await installEar(page);
  await openFresh(page);
  await open(page, 'chart/hit-852');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(chart.title);
  await expect(dock(page)).toHaveCount(0);
  await page.getByTestId('chart-play').click();
  await expect(dock(page)).toBeVisible();
  // One bar is counted, and then all three begin.
  await expect(dock(page).locator('.now-chord b').first()).toHaveText('1');
  const lit = await watchLight(page, 9);
  const all = await sounded(page);
  const heard = bandIn(all);
  expect(all.clicks).toHaveLength(4);
  const begin = all.clicks[0]! + 4 * beat;
  for (const [i, at] of all.clicks.entries()) expect(at).toBeCloseTo(all.clicks[0]! + i * beat, 3);
  expect(heard[0]!.at).toBeCloseTo(begin, 3);
  expect(new Set(heard.map(({ by }) => by))).toEqual(new Set(['drums', 'bass', 'piano']));
  expect(all.tones).toEqual([]);

  const eighthsOf = ({ at }: Heard) => (at - begin) / eighth;
  // Nothing falls beside the beat.
  for (const one of heard) {
    const at = eighthsOf(one);
    expect(Math.abs(at - Math.round(at))).toBeLessThan(0.01);
  }
  // The bass stands on the root where a chord begins, and never outside the chord.
  const bass = heard.filter(({ by }) => by === 'bass');
  expect(bass.length).toBeGreaterThan(12);
  for (const one of bass) {
    const at = Math.round(eighthsOf(one));
    const chord = chordAt(bars, at)!;
    const key = Math.round(one.midi);
    expect(Math.abs(one.midi - key)).toBeLessThan(0.02);
    expect(chord.pitchClasses).toContain(key % 12);
    if (bars.some(({ spans }) => spans.some(({ from }) => from === at)))
      if (bars.find(({ from }) => from === at) && at % 16 === 0) expect(key % 12).toBe(chord.root);
  }
  // One note at a time: each is let go when the next one comes.
  for (const [i, { ended }] of bass.entries())
    if (bass[i + 1]) expect(Math.abs(ended! - bass[i + 1]!.at)).toBeLessThan(0.1);
  // No recording is run so much faster than it was played that it sounds like a toy.
  expect(Math.max(...heard.map(({ rate }) => rate))).toBeLessThan(2.5);
  // The piano plays all of the chord, and nothing but the chord.
  const strikes = new Map<number, number[]>();
  for (const one of heard.filter(({ by }) => by === 'piano')) {
    const at = Math.round(eighthsOf(one));
    strikes.set(at, [...(strikes.get(at) ?? []), Math.round(one.midi)]);
  }
  // (The last one may be on its way still, one key after the other.)
  strikes.delete(Math.max(...strikes.keys()));
  expect(strikes.size).toBeGreaterThan(12);
  for (const [at, keys] of strikes) {
    const chord = chordAt(bars, at)!;
    expect(new Set(keys.map((key) => key % 12))).toEqual(new Set(chord.pitchClasses));
  }

  // The light, picture by picture, but for the moments in which it moves on: which beat is counted, and
  // then the bar, the beat, the chord, the one after it, and the four bars that stand in front.
  const spans = bars.flatMap(({ spans: its }) => its.map((span, i) => ({ ...span, i })));
  const seen = lit.flatMap(({ at, ...it }) => {
    const beats = (at - begin) / beat;
    if (Math.abs(beats - Math.round(beats)) * beat < 0.1) return [];
    const count = Math.floor(beats) + 5;
    if (count < 1) return [];
    if (beats < 0)
      return [
        {
          is: [it.bar, it.chord, it.then, it.beat, it.shown, it.hill],
          should: [-1, `${count}`, 'D', -1, '0-3', ''],
        },
      ];
    const now = spans.findLast(({ from }) => from <= 2 * beats)!;
    const next = spans.find(({ from, symbol }) => from > now.from && symbol !== now.symbol)!;
    const first = 4 * Math.floor(now.bar / 4);
    return [
      {
        is: [it.bar, it.chord, it.then, it.beat, it.shown, it.hill],
        should: [
          now.bar,
          now.symbol,
          next.symbol,
          Math.floor(beats) % 4,
          `${first}-${first + 3}`,
          `${now.bar}:${now.i}`,
        ],
      },
    ];
  });
  expect(seen.filter(({ is, should }) => is.join() !== should.join())).toEqual([]);
  // (Of about five hundred pictures in nine seconds.)
  expect(seen.length).toBeGreaterThan(60);
  const chords = seen.map(({ should }) => should[1]);
  for (const one of ['1', '2', '3', '4', 'D', 'A', 'G']) expect(chords).toContain(one);
  expect(Math.max(...lit.map(({ bar }) => bar))).toBeGreaterThan(4);
  // The bar is lit in the song as well, and in the row of its parts.
  await expect(page.getByTestId('landscape').locator('.chart-bar.now')).toHaveCount(1);
  await expect(page.getByTestId('chart-parts').locator('button.now')).toHaveCount(1);
  await expect(page.getByTestId('go-part-1')).toHaveClass(/now/);

  // A part that is tapped is where it goes on.
  await page.getByTestId('go-part-2').click();
  const second = bars.findIndex(({ part }) => part === 2);
  await expect.poll(() => barNow(page)).toBeGreaterThanOrEqual(second);
  await expect(page.getByTestId('go-part-2')).toHaveClass(/now/);

  // Stopped, it is silent at once, and nothing is lit.
  await page.getByTestId('dock-stop').click();
  await expect(dock(page)).toHaveCount(0);
  await expect(page.getByTestId('landscape').locator('.chart-bar.now')).toHaveCount(0);
  await page.waitForTimeout(250);
  await recordStart(page);
  await page.waitForTimeout(700);
  expect((await recordedSound(page)).peak).toBeLessThan(0.0005);
});

test('each of the three can rest while the others go on', async ({ page }) => {
  test.setTimeout(60_000);
  // One chord for four bars: G, B and D.
  const { bars, beat } = hit('hit-308');
  expect(bars.slice(0, 4).flatMap(({ spans }) => spans.map(({ symbol }) => symbol))).toEqual(
    Array(4).fill('G'),
  );
  await installRoom(page, { gain: 0 });
  await openFresh(page);
  await open(page, 'chart/hit-308');
  await page.getByTestId('plays-drums').uncheck();
  await page.getByTestId('plays-piano').uncheck();
  await page.getByTestId('chart-play').click();
  await expect.poll(() => barNow(page)).toBe(0);
  /** How loud it is, and how strong the B is that only the piano has. */
  const hear = async () => {
    await page.waitForTimeout(150);
    await recordStart(page);
    await page.waitForTimeout(1.5 * 4 * beat * 1000 * 0.5);
    const { peak, levels } = await recordedSound(page, [hz(59), hz(71)]);
    return { peak, third: Math.max(...levels) };
  };
  const alone = await hear();
  expect(alone.peak).toBeGreaterThan(0.02);
  await page.getByTestId('plays-piano').check();
  const both = await hear();
  expect(both.third).toBeGreaterThan(8 * alone.third);
  await expect(dock(page)).toBeVisible();
  // All of them rest: the light goes on, and it is silent.
  await page.getByTestId('plays-piano').uncheck();
  await page.getByTestId('plays-bass').uncheck();
  const bar = await barNow(page);
  expect((await hear()).peak).toBeLessThan(0.0005);
  await expect.poll(() => barNow(page)).toBeGreaterThan(bar);
});

test('what is changed while the band plays is heard from the bar it has come to', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const { chart, bars, beat, eighth } = hit('hit-267');
  const barLong = 4 * beat;
  await installRoom(page, { gain: 0 });
  await installEar(page);
  await openFresh(page);
  await open(page, 'chart/hit-267');
  const bar = (n: number) => page.getByTestId('landscape').locator(`[data-bar="${n}"]`);
  // Not at the beginning, so that it can be told whether it goes on from where it is.
  await bar(8).click();
  await expect.poll(() => barNow(page), { timeout: 10_000 }).toBe(9);

  /** After something was changed: from which bar it went on, and what each instrument plays there. */
  const goesOn = async () => {
    await expect
      .poll(() => page.evaluate(() => (window as { __sources?: unknown[] }).__sources!.length))
      .toBeGreaterThan(60);
    const all = await sounded(page);
    // It is not counted again.
    expect(all.clicks).toEqual([]);
    const heard = sinceItBegan(all);
    return { heard, begin: heard[0]!.at, bar: await barNow(page) };
  };
  const rootsOf = (heard: Heard[], begin: number, long: number) =>
    [0, 1, 2].map((i) => {
      const first = heard.find(
        ({ by, at }) => by === 'bass' && Math.abs(at - begin - i * long) < 0.01,
      );
      return first && Math.round(first.midi) % 12;
    });
  const written = (bar: number) => [0, 1, 2].map((i) => chordAt(bars, bars[bar + i]!.from)!.root);

  // Another key: the same places, all of them three half steps higher.
  await sounded(page);
  await page.getByTestId('chart-key').selectOption('3');
  await expect(page.getByTestId('chart')).toHaveAttribute('data-by', '3');
  const moved = await goesOn();
  expect(moved.bar).toBeGreaterThanOrEqual(9);
  expect(rootsOf(moved.heard, moved.begin, barLong)).toEqual(
    written(moved.bar).map((root) => (root + 3) % 12),
  );
  await expect(page.getByTestId('chart-facts')).toContainText('B♭ major');
  await expect(page.getByTestId('key-says')).toContainText('transpose of your keyboard to −3');

  // Slower: as many strokes in a bar, and each bar takes longer.
  await sounded(page);
  await page.getByTestId('chart-pace').fill('50');
  await expect(page.getByTestId('chart-controls')).toContainText(
    `Speed: ${Math.round(hit('hit-267').tempo / 2)} beats a minute`,
  );
  const slow = await goesOn();
  expect(slow.bar).toBeGreaterThanOrEqual(moved.bar);
  expect(rootsOf(slow.heard, slow.begin, 2 * barLong)).toEqual(
    written(slow.bar).map((root) => (root + 3) % 12),
  );
  const hats = slow.heard.filter(({ sound }) => sound === 'hat');
  expect(hats[1]!.at - hats[0]!.at).toBeCloseTo(2 * eighth, 3);

  // Plain chords: what was a seventh chord is one no more, on the page and for the piano.
  const names = () => page.getByTestId('landscape').locator('.hill-name b').allTextContents();
  expect((await names()).some((name) => name.endsWith('7'))).toBe(true);
  await sounded(page);
  await page.getByTestId('chart-plain').check();
  expect((await names()).some((name) => name.endsWith('7'))).toBe(false);
  const plain = await goesOn();
  const keys = new Map<number, Set<number>>();
  for (const { by, at, midi } of plain.heard) {
    if (by !== 'piano') continue;
    const strike = Math.round((at - plain.begin) / (2 * eighth));
    keys.set(strike, (keys.get(strike) ?? new Set()).add(Math.round(midi) % 12));
  }
  keys.delete(Math.max(...keys.keys()));
  expect(keys.size).toBeGreaterThan(5);
  for (const [, pcs] of keys) expect(pcs.size).toBe(3);

  // One part round and round. The band goes there, and after its last bar its first one comes again.
  const its = bars.flatMap(({ part }, i) => (part === 0 ? [i] : []));
  await page.getByTestId('chart-pace').fill('125');
  await page.getByTestId('round-0').click();
  await expect(page.getByTestId('round-0')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => barNow(page)).toBe(its[0]!);
  await sounded(page);
  await bar(its.at(-1)!).click();
  await expect.poll(() => barNow(page), { timeout: 10_000 }).toBe(its.at(-1)!);
  await expect.poll(() => barNow(page)).toBe(its[0]!);
  await expect(page.getByTestId('round-0')).toHaveAttribute('aria-pressed', 'true');
  const turns = await sounded(page);
  const quick = eighth / 1.25;
  const begins = turns.clicks.at(-1)! + beat / 1.25;
  const round = sinceItBegan(turns);
  expect(rootsOf(round, begins, 8 * quick)).toEqual(
    [its.at(-1)!, its[0]!, its[1]!].map((i) => (chordAt(bars, bars[i]!.from)!.root + 3) % 12),
  );
  // Nothing of what comes after it lies on top.
  const drums = round.flatMap(({ by, sound, at }) =>
    by === 'drums' ? [`${sound} at ${Math.round((at - begins) / quick)}`] : [],
  );
  expect(drums.length).toBeGreaterThan(24);
  expect(new Set(drums).size).toBe(drums.length);
  // A bar outside of it is where somebody wants to be now: it ends the round.
  await bar(its.at(-1)! + 1).click();
  await expect(page.getByTestId('round-0')).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => barNow(page), { timeout: 10_000 }).toBe(its.at(-1)! + 1);

  // At the end of the song it stops by itself.
  const last = bars.length - 1;
  await bar(last).click();
  await expect.poll(() => barNow(page), { timeout: 10_000 }).toBe(last);
  await expect(dock(page)).toHaveCount(0, { timeout: 10_000 });
  await expect(page.getByTestId('chart-play')).toBeVisible();
  expect(chart.parts.length).toBeGreaterThan(3);

  // Whoever leaves the page takes the band along: nothing sounds any more.
  await page.getByTestId('chart-play').click();
  await expect.poll(() => barNow(page), { timeout: 10_000 }).toBeGreaterThanOrEqual(0);
  await page.getByTestId('page-home').click();
  await expect(page.getByTestId('home')).toBeVisible();
  await page.waitForTimeout(250);
  await recordStart(page);
  await page.waitForTimeout(700);
  expect((await recordedSound(page)).peak).toBeLessThan(0.0005);
});

/** The library of words, with made-up answers. What it is asked is written down. */
async function installWords(page: Page, answer: (question: URLSearchParams) => unknown) {
  const asked: URLSearchParams[] = [];
  const web = await installWeb(page, (url) => {
    const { origin, pathname, searchParams } = new URL(url);
    expect(origin + pathname).toBe('https://lrclib.net/api/search');
    asked.push(searchParams);
    const said = answer(searchParams);
    return typeof said === 'number' || said === 'silence' ? said : JSON.stringify(said);
  });
  return { asked, web };
}
const stamp = (seconds: number) =>
  `[${String(Math.floor(seconds / 60)).padStart(2, '0')}:${(seconds % 60).toFixed(2).padStart(5, '0')}]`;

test('a light runs along with the record, and is put right by tapping', async ({ page }) => {
  const { bars, chart } = hit('hit-145');
  const start = bars[0]!.at!.from;
  const at = (second: number) =>
    bars.findIndex((bar) => bar.at && second >= bar.at.from && second < bar.at.to);
  await openFresh(page);
  await open(page, 'chart/hit-145');
  // From here on the test turns the clock, so that a record takes no longer than a moment.
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  let gone = 0;
  const until = async (seconds: number) => {
    await page.clock.runFor(Math.round((seconds - gone) * 1000));
    gone = seconds;
  };
  const bar = (index: number) => page.getByTestId('landscape').locator(`[data-bar="${index}"]`);
  await page.getByTestId('chart-record').click();
  await until(0.1);
  expect(await barNow(page)).toBe(0);
  for (const seconds of [7, 15.3, 31, 50]) {
    await until(seconds);
    expect(await barNow(page)).toBe(at(start + seconds));
    await expect(bar(at(start + seconds))).toHaveClass(/now/);
  }
  await expect(page.getByTestId('chart-along')).toHaveAttribute('data-rate', '1.000');

  // This record player turns 2 % too fast. A tap on the bar that begins now tells the app so.
  const there = at(start + 62);
  const real = (bars[there]!.at!.from - start) / 1.02;
  await until(real);
  expect(await barNow(page)).toBeLessThan(there);
  await bar(there).click();
  await until(real + 0.05);
  expect(await barNow(page)).toBe(there);
  await expect(page.getByTestId('chart-along')).toHaveAttribute('data-rate', '1.020');
  await expect(page.getByTestId('chart-along')).toContainText('Your record turns 2 % faster');
  for (const seconds of [80, 101.7]) {
    await until(seconds);
    expect(await barNow(page)).toBe(at(start + 1.02 * seconds));
  }

  // Early by three tenths of a second is put right in three steps, and late is the other way.
  const next = at(start + 1.02 * 101.7) + 2;
  const begins = (bars[next]!.at!.from - start) / 1.02;
  for (const _ of [1, 2, 3]) await page.getByTestId('light-later').click();
  await until(begins + 0.2);
  expect(await barNow(page)).toBe(next - 1);
  await until(begins + 0.4);
  expect(await barNow(page)).toBe(next);
  for (const _ of [1, 2, 3]) await page.getByTestId('light-earlier').click();

  // The needle is lifted and put down somewhere else.
  await bar(8).click();
  await until(begins + 0.5);
  expect(await barNow(page)).toBe(8);
  await expect(page.getByTestId('chart-along')).toHaveAttribute('data-rate', '1.000');

  // When the record is over, the light goes out by itself.
  await until(begins + 0.4 + (bars.at(-1)!.at!.to - bars[8]!.at!.from) + 1);
  expect(await barNow(page)).toBe(-1);
  await expect(dock(page)).toBeVisible();
  await until(gone + 6);
  await expect(dock(page)).toHaveCount(0);
  await expect(page.getByTestId('chart-record')).toBeVisible();
  expect(chart.seconds).toBeGreaterThan(120);
});

test('the words of a hit are fetched when they are wanted, and stand where they are sung', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const { bars, chart } = hit('hit-838');
  // The lines in which somebody sings, with the bar each begins with. The words are made up.
  let first = 0;
  const lines = chart.parts.flatMap((part) =>
    part.lines.map(({ bars: its, at, leads }) => {
      const line = { bar: first, at: at!, isSung: leads.includes('voice') };
      first += its.length;
      return line;
    }),
  );
  const sung = lines.filter(({ isSung }) => isSung);
  expect(sung.length).toBeGreaterThan(10);
  const words = (bar: number) => `These are words for bar ${bar + 1}`;
  /** Made for a copy of the record with so many seconds more at its beginning. */
  const timed = (late: number) =>
    [
      '[ar:Somebody]',
      ...sung.map(({ bar, at }) => `${stamp(at.from + 1 + late)} ${words(bar)}`),
    ].join('\n');
  const one = (id: number, albumName: string, duration: number, more: object) => ({
    ...{ id, trackName: chart.title, artistName: chart.by, albumName, duration },
    ...{ plainLyrics: 'La la la\nand so on', syncedLyrics: null, ...more },
  });
  const { asked, web } = await installWords(page, () => [
    one(1, 'Without times', chart.seconds!, {}),
    one(2, 'A long version', chart.seconds! + 50, { syncedLyrics: timed(30) }),
    one(3, 'The single', chart.seconds!, { syncedLyrics: timed(0) }),
    one(4, 'A copy with silence', chart.seconds! + 7, { syncedLyrics: timed(7) }),
    { id: 5, trackName: 'Nothing in it' },
    null,
  ]);
  await openFresh(page);
  await open(page, 'chart/hit-838');
  const under = (bar: number) =>
    page
      .getByTestId('landscape')
      .locator('.chart-line')
      .filter({ has: page.locator(`[data-bar="${bar}"]`) })
      .locator('.chart-sung');
  // Nobody is asked before somebody wants them, and the page says who that would be.
  await expect(page.getByTestId('chart-words')).toContainText('LRCLIB');
  await expect(page.locator('.chart-sung')).toHaveCount(0);
  expect(web).toEqual([]);

  await page.getByTestId('fetch-words').click();
  await expect(page.getByTestId('words-found')).toBeVisible();
  expect(asked.map((question) => Object.fromEntries(question))).toEqual([
    { track_name: chart.title, artist_name: chart.by },
  ]);
  // Of the four it takes the one for this record, with times.
  await expect(page.getByTestId('words-choice')).toHaveValue('3');
  await expect(page.getByTestId('words-choice').locator('option')).toHaveCount(4);
  await expect(page.getByTestId('words-found')).toHaveAttribute('data-late', '0');
  for (const { bar } of sung) await expect(under(bar)).toHaveText(words(bar));
  await expect(page.locator('.landscape .chart-sung')).toHaveCount(sung.length);

  // They come along while the song runs, and they can be hidden to sing from memory.
  const there = sung[3]!.bar;
  await page.getByTestId('landscape').locator(`[data-bar="${there}"]`).click();
  await expect.poll(() => barNow(page), { timeout: 10_000 }).toBeGreaterThanOrEqual(there);
  await expect(dock(page).locator('.chart-sung').first()).toHaveText(words(there));
  await page.getByTestId('words-hide').click();
  await expect(page.locator('.chart-sung')).toHaveCount(0);
  await page.getByTestId('words-hide').click();
  await expect(under(there)).toHaveText(words(there));
  await page.getByTestId('dock-stop').click();

  // One that was made for a copy with a longer silence is moved by itself, and by hand if need be.
  await page.getByTestId('words-choice').selectOption('4');
  await expect
    .poll(async () => Number(await page.getByTestId('words-found').getAttribute('data-late')))
    .toBeLessThan(-5);
  for (const { bar } of sung) await expect(under(bar)).toHaveText(words(bar));
  const late = Number(await page.getByTestId('words-found').getAttribute('data-late'));
  await page.getByTestId('words-later').click();
  await expect(page.getByTestId('words-found')).toHaveAttribute('data-late', String(late + 0.5));
  await page.getByTestId('words-earlier').click();
  await expect(page.getByTestId('words-found')).toHaveAttribute('data-late', String(late));

  // One without times stands there in one piece.
  await page.getByTestId('words-choice').selectOption('1');
  await expect(page.locator('.plain-words')).toHaveText('La la la\nand so on');
  await expect(page.locator('.chart-sung')).toHaveCount(0);
  await expect(page.getByTestId('words-hide')).toHaveCount(0);

  // They are not kept.
  await page.reload();
  await expect(page.getByTestId('fetch-words')).toBeVisible();
  await expect(page.locator('.chart-sung')).toHaveCount(0);
  expect(asked).toHaveLength(1);
  expect(bars.length).toBe(first);
});

test('without an answer about the words the page says why, and where else to look', async ({
  page,
  context,
}) => {
  const { chart } = hit('hit-128');
  let says: unknown = 500;
  const { asked } = await installWords(page, () => says);
  await openFresh(page);
  await open(page, 'chart/hit-128');
  await page.getByTestId('fetch-words').click();
  const trouble = page.getByTestId('words-trouble');
  await expect(trouble).toContainText('LRCLIB did not answer.');
  // Something that is no list is no answer either.
  says = { message: 'moved' };
  await trouble.getByRole('button', { name: 'Try again' }).click();
  await expect.poll(() => asked.length).toBe(2);
  await expect(trouble).toContainText('LRCLIB did not answer.');

  // It does not have the song: it is asked with less and less of the names, and then the page gives up.
  says = [];
  asked.length = 0;
  await trouble.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByTestId('no-words')).toContainText('LRCLIB does not have this song.');
  expect(asked.map((question) => Object.fromEntries(question))).toEqual([
    { track_name: "Brandy (You're A Fine Girl)", artist_name: 'Looking Glass' },
    { track_name: 'Brandy', artist_name: 'Looking Glass' },
    { q: 'Brandy Looking Glass' },
  ]);
  const elsewhere = new URL((await page.getByTestId('at-genius').getAttribute('href'))!);
  expect(elsewhere.origin).toBe('https://genius.com');
  expect(elsewhere.searchParams.get('q')).toBe(`${chart.title} ${chart.by}`);

  // Without a connection it says so.
  await page.reload();
  await expect(page.getByTestId('fetch-words')).toBeVisible();
  says = 'silence';
  await context.setOffline(true);
  await page.getByTestId('fetch-words').click();
  await expect(trouble).toContainText('You are offline.');
  await context.setOffline(false);
});

test('a hit is found where songs are looked for, and other sites are one tap away', async ({
  page,
}) => {
  await installWeb(page, nothing);
  await openFresh(page);
  await page.goto('./#/add');
  await page.getByTestId('which-song').fill('bad moon rising');
  await page.getByTestId('search').click();
  const found = page.getByTestId('hits-found');
  await expect(found).toHaveAttribute('data-count', '1');
  // No free piece has all of these words, so the hit comes before those that have some of them.
  const top = (id: string) =>
    page.getByTestId(id).evaluate((one) => one.getBoundingClientRect().top);
  if (await page.getByTestId('free-pieces').isVisible())
    expect(await top('hits-found')).toBeLessThan(await top('free-pieces'));
  // Its chords, as people wrote them down, or as a program hears them.
  const [guitar, chordify] = await Promise.all(
    ['Ultimate Guitar', 'Chordify'].map((site) =>
      page
        .getByRole('link', { name: `Look at ${site}` })
        .getAttribute('href')
        .then((address) => new URL(address!)),
    ),
  );
  expect(guitar!.origin + guitar!.pathname).toBe('https://www.ultimate-guitar.com/search.php');
  expect(guitar!.searchParams.get('value')).toBe('bad moon rising');
  expect(decodeURIComponent(chordify!.href)).toBe('https://chordify.net/search/bad moon rising');
  await found.getByRole('link', { name: 'Bad Moon Rising' }).click();
  await expect(page.getByTestId('chart')).toHaveAttribute('data-id', 'hit-852');
  await expect(page.getByTestId('chart')).toHaveAttribute('data-by', '0');
  await page.getByTestId('page-back').click();
  await expect(page.getByTestId('which-song')).toHaveValue('bad moon rising');

  // Of many the first few are shown, and the page with all of them has the same words in it.
  await page.goto('./#/add/love');
  const many = Number(await found.getAttribute('data-count'));
  expect(many).toBeGreaterThan(50);
  await expect(page.getByTestId('all-hits')).toHaveText(`See all ${many}`);
  await page.getByTestId('all-hits').click();
  await expect(page.getByTestId('which-hit')).toHaveValue('love');
  await expect(page.getByTestId('more-hits')).toBeVisible();

  // Where no hit has the words there is no empty heading about them, nor hits that have only one of them.
  for (const words of ['qqqq', 'love qqqq']) {
    await page.goto(`./#/add/${words}`);
    await expect(page.getByTestId('which-song')).toHaveValue(words);
    await expect(page.getByTestId('elsewhere')).toBeVisible();
    await expect(page.getByTestId('elsewhere')).toContainText('Ultimate Guitar');
    await expect(found).toHaveCount(0);
  }

  // Signs that mean something in an address are part of a name here.
  await page.goto(`./#/add/${encodeURIComponent('Who? Me & you #1')}`);
  await expect(page.getByTestId('which-song')).toHaveValue('Who? Me & you #1');
  await expect(page.getByRole('link', { name: 'Look at Chordify' })).toHaveAttribute(
    'href',
    'https://chordify.net/search/Who%3F%20Me%20%26%20you%20%231',
  );
});

test('the longest of the hits runs from its first bar to its last', async ({ page }) => {
  test.setTimeout(90_000);
  // 376 bars, and another one of nearly twelve minutes.
  const longest = BOOK.map(({ id }) => hit(id)).sort((a, b) => b.bars.length - a.bars.length)[0]!;
  const last = longest.bars.length - 1;
  expect([longest.id, last]).toEqual(['hit-71', 375]);
  await installRoom(page, { gain: 0 });
  await installEar(page);
  await openFresh(page);
  await open(page, `chart/${longest.id}`);
  const bars = page.getByTestId('landscape').locator('[data-bar]');
  await expect(bars).toHaveCount(last + 1);
  // It begins at its first bar as soon as any other: what it plays is handed over bit by bit.
  await page.getByTestId('chart-play').click();
  await expect.poll(() => barNow(page), { timeout: 10_000 }).toBe(0);
  const heard = bandIn(await sounded(page));
  expect(heard.length).toBeLessThan(700);
  // Another key and another speed in the middle of it are there at once.
  const middle = 200;
  await bars.nth(middle).click();
  await expect.poll(() => barNow(page), { timeout: 10_000 }).toBeGreaterThanOrEqual(middle);
  await page.getByTestId('chart-key').selectOption('2');
  await page.getByTestId('chart-pace').fill('125');
  await expect.poll(() => barNow(page)).toBeGreaterThanOrEqual(middle);
  // Its end: the last bar is heard, in the other key, and then it stops.
  await sounded(page);
  await bars.nth(last - 1).click();
  await expect.poll(() => barNow(page), { timeout: 10_000 }).toBe(last - 1);
  const end = await sounded(page);
  const bass = sinceItBegan(end).filter(({ by }) => by === 'bass');
  const { chart, bars: its } = longest;
  // (It says "C/F": the bass has the F.)
  const low = chordAt(its, its[last - 1]!.from)!.bass;
  expect(Math.round(bass[0]!.midi) % 12).toBe((low + 2) % 12);
  await expect(dock(page)).toHaveCount(0, { timeout: 15_000 });
  expect(chart.seconds).toBeGreaterThan(560);

  // The record: nothing but the clock, so twelve minutes of it are no different from three.
  const slowest = hit('hit-194');
  await open(page, 'chart/hit-194');
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 60_000));
  await page.getByTestId('chart-record').click();
  await page.clock.runFor(100);
  expect(await barNow(page)).toBe(0);
  await page.clock.fastForward(680_000);
  await page.clock.runFor(100);
  const second = slowest.bars[0]!.at!.from + 680.2;
  const should = slowest.bars.findIndex(({ at }) => at && second >= at.from && second < at.to);
  expect(should).toBeGreaterThan(200);
  expect(await barNow(page)).toBe(should);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test('a hit fits, and what sounds stays in sight', async ({ page }) => {
    test.setTimeout(60_000);
    await installWords(page, () => [
      {
        ...{ id: 1, trackName: 'A Rather Long Name for a Song', artistName: 'Somebody Else' },
        ...{ albumName: 'And a Rather Long Name for a Record as Well', duration: 170 },
        syncedLyrics: '[00:05.00]Words that are long enough to need a second line on a phone',
      },
      { id: 2, trackName: 'Another', artistName: 'Somebody', plainLyrics: 'La' },
    ]);
    await openFresh(page);
    const fits = () =>
      page.evaluate(() => {
        const { scrollWidth, clientWidth } = document.scrollingElement!;
        return scrollWidth - clientWidth;
      });
    await page.goto('./#/hits');
    await expect(page.getByTestId('hits')).toBeVisible();
    await page.getByTestId('all-chords').click();
    expect(await fits()).toBe(0);
    // One with many chords in its bars, one with long names, and one in three.
    for (const id of ['hit-1178', 'hit-1013', 'hit-621']) {
      await open(page, `chart/${id}`);
      expect(await fits(), id).toBe(0);
      const names = await page
        .getByTestId('landscape')
        .locator('.hill-name')
        .evaluateAll((all) => {
          const boxes = all.map((one) => one.getBoundingClientRect());
          return boxes.filter((box, i) => {
            const next = boxes[i + 1];
            return next && Math.abs(next.top - box.top) < 2 && box.right > next.left + 1;
          }).length;
        });
      expect(names, `names of chords that lie on each other in ${id}`).toBe(0);
    }
    await page.getByTestId('fetch-words').click();
    await expect(page.getByTestId('words-found')).toBeVisible();
    expect(await fits()).toBe(0);
    await page.getByTestId('chart-play').click();
    await expect.poll(() => barNow(page), { timeout: 10_000 }).toBeGreaterThanOrEqual(0);
    expect(await fits()).toBe(0);
    // It stays at the bottom of the screen, wherever somebody scrolls to, and leaves room above it.
    for (const id of ['chart-facts', 'chart-source']) {
      await page.getByTestId(id).evaluate((one) => one.scrollIntoView({ block: 'center' }));
      const box = (await dock(page).boundingBox())!;
      expect(box.y + box.height).toBeCloseTo(740, 0);
      expect(box.height).toBeLessThan(0.65 * 740);
    }
    await expect(page.getByTestId('dock-stop')).toBeInViewport({ ratio: 0.99 });
  });
});

test.describe('without a connection', () => {
  test.use({ serviceWorkers: 'block' });

  test('the page says what could not be fetched, and a second try fetches it', async ({ page }) => {
    await installEar(page);
    await openFresh(page);
    const book = /\/assets\/charts-.*\.js/;
    await page.route(book, (route) => route.abort());
    await page.goto('./#/hits');
    await expect(page.getByTestId('hits')).toContainText('could not be opened');
    await page.goto('./#/chart/hit-852');
    await expect(page.getByTestId('chart')).toContainText('could not be opened');
    await page.unroute(book);
    // (A browser remembers for a page that a part of it could not be had.)
    await page.reload();
    await expect(page.getByTestId('chart')).toHaveAttribute('data-id', 'hit-852');

    const sounds = /\/assets\/sounds-.*\.js/;
    await page.route(sounds, (route) => route.abort());
    await page.getByTestId('chart-play').click();
    await expect(page.getByTestId('no-band')).toContainText('could not be fetched');
    await expect(dock(page)).toHaveCount(0);
    expect((await sounded(page)).strokes).toEqual([]);
    // The record needs none of it.
    await page.getByTestId('chart-record').click();
    await expect.poll(() => barNow(page)).toBeGreaterThanOrEqual(0);
    await expect(page.getByTestId('no-band')).toHaveCount(0);
    await page.getByTestId('dock-stop').click();
    // An address that no song has.
    await page.goto('./#/chart/hit-1');
    await expect(page.getByTestId('chart')).toContainText('There is no such song');
  });
});
