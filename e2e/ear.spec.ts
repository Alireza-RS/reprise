// The ear games as a learner plays them. The test hears what the page gives to
// the browser's sound machine and answers from that alone (e2e/ear.ts), so a
// game whose right answer were not the one that sounds could not be won here.

import { expect, test, type Page } from '@playwright/test';
import { INTERVALS } from '../src/engine/music/intervals';
import {
  answerDrill,
  choose,
  HandLog,
  installClock,
  installMidi,
  midiSend,
  openFresh,
  planned,
  playSession,
  pressKey,
  storedEvents,
  tapBeat,
  travelDays,
  withDocs,
  withLog,
} from './helpers';
import {
  answerRound,
  beatOf,
  homeOf,
  hearQuestion,
  installEar,
  nextPiece,
  sounded,
  type Sounded,
} from './ear';
import { heardSong, pressed, withClips } from './records';
import { installRoom, recordedSound, recordStart, roomPlay, type RoomTone } from './room';
import { singNow } from './voice';

/** Opens the app with an ear in it. */
async function open(page: Page, path = ''): Promise<void> {
  await installEar(page);
  await openFresh(page);
  if (path) await page.goto(`./#/${path}`);
}

const drill = (page: Page) => page.getByTestId('drill-ear');
const words = (page: Page) => page.getByTestId('round-words');
const tries = async (page: Page) =>
  (await storedEvents(page)).filter((e) => e.type === 'attempt').map((e) => e.data);

test('the first page leads to the games, a round is won by ear, and the next one is a level harder', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await open(page);
  await expect(page.getByTestId('listen-card')).toContainText(/Ear games\s*0 of 13/);
  await page.getByTestId('to-ear').click();
  await expect(page.getByTestId('ear')).toBeVisible();
  await expect(page.locator('[data-testid^=game-]')).toHaveCount(13);
  await expect(page.getByTestId('reached-ear.higher')).toHaveText('6 levels');
  await expect(page.getByTestId('reached-ear.tempo')).toHaveText('4 levels');
  await expect(page.getByTestId('reached-ear.tonic')).toHaveText('3 levels');
  await expect(page.getByTestId('ear-next')).toHaveAttribute('data-skill', 'ear.higher');
  await page.getByTestId('ear-start').click();

  // The first time it says what to listen for, and lets both answers be heard.
  await expect(page.getByTestId('teach')).toHaveText('New: Which of the two notes is higher?');
  // Two quick taps while the sound still wakes up: only the later one is heard.
  await page.evaluate(() => {
    for (const which of ['first', 'second'])
      document.querySelector<HTMLElement>(`[data-testid=sample-${which}]`)!.click();
  });
  await page.waitForTimeout(400);
  const [low, high, ...more] = (await nextPiece(page)).tones;
  expect([high!.midi > low!.midi, more.length]).toEqual([true, 0]);
  for (const [sample, isRising] of [
    ['first', false],
    ['second', true],
  ] as const) {
    await page.getByTestId(`sample-${sample}`).click();
    const { tones } = await nextPiece(page);
    expect(tones).toHaveLength(2);
    expect(tones[1]!.midi > tones[0]!.midi).toBe(isRising);
  }
  await page.getByTestId('try-it').click();
  await expect(page.getByTestId('ear-level')).toHaveText(
    'Level 1 of 6: seven keys apart, or more.',
  );
  const apart: number[] = [];
  const hear = (_: number, { heard: { tones } }: { heard: Sounded }) =>
    void apart.push(Math.abs(tones[1]!.midi - tones[0]!.midi));
  await answerRound(page, { onQuestion: hear });
  expect(apart).toHaveLength(6);
  expect(Math.min(...apart)).toBeGreaterThanOrEqual(7);
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes');
  await expect(words(page)).toHaveText(
    'All 6 right. Next comes level 2: three to five keys apart.',
  );

  // The button asks for another round, and that is what comes: closer together, and with a slip.
  await expect(page.getByTestId('next')).toHaveText('Another round');
  await sounded(page);
  await page.getByTestId('next').click();
  await expect(drill(page)).toHaveAttribute('data-level', '2');
  apart.length = 0;
  let missed: number[] = [];
  await answerRound(page, {
    miss: [2],
    onQuestion: (i, question) => {
      hear(i, question);
      if (i === 2) missed = question.heard.tones.map(({ midi }) => midi);
    },
    // What settles it is a slide from the one note to the other.
    onMiss: async () => {
      const [slide, ...more] = (await nextPiece(page)).tones;
      expect([slide!.midi, slide!.to, more.length]).toEqual([...missed, 0]);
    },
  });
  expect(Math.min(...apart)).toBeGreaterThanOrEqual(3);
  expect(Math.max(...apart)).toBeLessThanOrEqual(5);
  await expect(words(page)).toHaveText(
    '5 of 6: through, with a slip. Next comes level 3: one or two keys apart.',
  );

  // Kept are the skill, the level and the slip, and the page says how far it has gone.
  await expect
    .poll(async () =>
      (await tries(page)).map(({ level, grade, correct }) => [level, grade, correct]),
    )
    .toEqual([
      [1, 3, true],
      [2, 2, true],
    ]);
  await page.goto('./#/ear');
  await expect(page.getByTestId('reached-ear.higher')).toHaveText('2 of 6 levels');
  await expect(page.getByTestId('ear-next')).toHaveAttribute('data-skill', 'ear.mode');
});

/** What the app has to say of a missed question, by what sounded. */
const SAYS: Readonly<Record<string, (heard: Sounded, right: string, said: string) => string>> = {
  higher: ({ tones }, right) =>
    `The ${right} was higher, by ${Math.abs(tones[1]!.midi - tones[0]!.midi)} keys.`,
  'step-jump': (_, right) => `It was a ${right}`,
  interval: (_, right, said) => {
    const [is, was] = [right, said].map((keys) => INTERVALS[Number(keys)]!.name);
    return `${is}, ${right} key${right === '1' ? '' : 's'}. You said ${/^[aeiou]/.test(was!) ? 'an' : 'a'} ${was}, ${said} key`;
  },
  mode: (_, right) => `It was ${right}.`,
  meter: (_, right) => `They came in ${right === '3' ? 'threes' : 'fours'}.`,
  pace: ({ clicks }) =>
    `It was ${Math.round((60 * (clicks.length - 1)) / (clicks.at(-1)! - clicks[0]!))}, `,
  swing: (_, right) => `It was ${right}`,
  bright: (_, right) => `The ${right} was brighter.`,
  busy: ({ tones }) => {
    const [first, second] = halves(tones.map((one) => one.at));
    return `The first had ${first} notes, the second ${second}, in the same time.`;
  },
};

const namesOf = (all: Element[]) => all.map((el) => el.getAttribute('data-testid'));

/** How many of these moments come before the longest silence between two of them, and how many after it. */
function halves(moments: readonly number[]): [number, number] {
  const waits = moments.slice(1).map((t, i) => t - moments[i]!);
  const first = waits.indexOf(Math.max(...waits)) + 1;
  return [first, moments.length - first];
}

for (const [skill, game] of [
  ['step-jump', 'step-jump'],
  ['interval.1', 'interval'],
  ['interval.3', 'interval'],
  ['mode', 'mode'],
  ['meter', 'meter'],
  ['pace', 'pace'],
  ['swing', 'swing'],
  ['bright', 'bright'],
  ['busy', 'busy'],
] as const)
  test(`${skill}: can be told from the sound alone, and a miss is settled by ear`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await open(page, `practise/ear.${skill}`);
    await expect(drill(page)).toHaveAttribute('data-game', game);
    await expect(page.getByTestId('teach')).toContainText('New: ');
    await page.getByTestId('try-it').click();
    let missed: { heard: Sounded; right: string } | null = null;
    const mixed: string[] = [];
    await answerRound(page, {
      miss: [1],
      onQuestion: (i, question) => {
        if (i === 1) missed = question;
      },
      onMiss: async (_, { right, said }) => {
        mixed.push(right, said);
        const told = page.getByTestId('ear-miss');
        await expect(told).toContainText(SAYS[game]!(missed!.heard, right, said));
        // Both answers are marked where they stand, and the keys that sounded on a picture of the keys.
        await expect(page.getByTestId(`answer-${right}`)).toHaveClass(/right/);
        await expect(page.getByTestId(`answer-${said}`)).toHaveClass(/wrong/);
        const keys = new Set(missed!.heard.tones.map(({ midi }) => `key-${midi}`));
        const marked = told.locator('.keys .mark');
        if (['step-jump', 'interval', 'mode'].includes(game))
          await expect.poll(async () => new Set(await marked.evaluateAll(namesOf))).toEqual(keys);
        else await expect(marked).toHaveCount(0);
        // Where only a third makes the difference, the other one is shown as well.
        const root = Math.min(...missed!.heard.tones.map(({ midi }) => midi));
        const others = await told.locator('.keys .miss').evaluateAll(namesOf);
        const third = root + (right === 'major' ? 3 : 4);
        expect(others).toEqual(game === 'mode' ? [`key-${third}`] : []);
        // What settles it sounds by itself, one thing after the other.
        const chips = told.locator('.hear-chip');
        const distances: string[] = [];
        for (let i = 0; i < (await chips.count()); i += 1) {
          const { tones, clicks } = await nextPiece(page);
          distances.push(String(Math.abs((tones[1]?.midi ?? 0) - (tones[0]?.midi ?? 0))));
          expect(tones.length + clicks.length).toBeGreaterThan(1);
          await expect(chips.nth(i)).toHaveClass(/ on/);
          await expect(told.locator('.hear-chip.on')).toHaveCount(1);
        }
        if (game === 'interval') expect(distances).toEqual([right, said]);
      },
    });
    const of = game === 'interval' ? 5 : 6;
    await expect(words(page)).toContainText(`${of - 1} of ${of}: through, with a slip.`);
    await expect
      .poll(async () => tries(page))
      .toMatchObject([
        { skill: `ear.${skill}`, correct: true, grade: 2, wrong: 1, total: of, mixed: [mixed] },
      ]);
  });

test('a lost round ends on sounds that can be told, and a level beyond what music asks for is not held against anybody', async ({
  page,
}) => {
  test.setTimeout(150_000);
  await open(page, 'practise/ear.higher');
  await page.getByTestId('try-it').click();
  // Whoever comes for the game may begin where they like.
  await nextPiece(page);
  await page.getByTestId('level-3').click();
  await expect(page.getByTestId('ear-level')).toHaveText('Level 3 of 6: one or two keys apart.');
  const levels: (string | null)[] = [];
  await answerRound(page, {
    miss: [0, 1],
    onQuestion: async () => void levels.push(await drill(page).getAttribute('data-level')),
  });
  expect(levels).toEqual(['3', '3', '2', '2', '2', '2']);
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'no');
  await expect(words(page)).toHaveText(
    '4 of 6 right. The last ones were a level easier, to end on sounds you can tell. Next time an easier one, level 1: seven keys apart, or more.',
  );

  // Straight on, and this time far beyond: less than a key apart.
  await sounded(page);
  await page.getByTestId('next').click();
  await expect(drill(page)).toHaveAttribute('data-level', '1');
  await nextPiece(page);
  await page.getByTestId('level-6').click();
  await expect(page.getByTestId('ear-level')).toHaveText(
    'Level 6 of 6: an eighth of a key apart. More than music asks for.',
  );
  await answerRound(page, {
    miss: [0, 3],
    onQuestion: (i, { heard: { tones } }) => {
      if (i < 4) expect(Math.abs(tones[1]!.midi - tones[0]!.midi)).toBeCloseTo(1 / 8, 2);
    },
    onMiss: async (i, { right }) => {
      if (i > 0) return;
      await expect(page.getByTestId('ear-miss')).toContainText(
        `The ${right} was higher, by an eighth of a key.`,
      );
      // Between two keys there is no key to show.
      await expect(page.locator('.pianoboard, [data-testid^=key-]')).toHaveCount(0);
    },
  });
  await expect
    .poll(async () =>
      (await tries(page)).map(({ level, correct, beyond }) => [level, correct, beyond]),
    )
    .toEqual([
      [3, false, undefined],
      [6, false, true],
    ]);
  await page.getByTestId('next').click();
  await expect(drill(page)).toHaveAttribute('data-phase', 'ask');
  await expect(page.getByTestId('practise-result')).toHaveCount(0);
});

test('tapping along: the beat, half of it and twice of it are right, anything else is not', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await open(page, 'practise/ear.tempo');
  const game = page.getByTestId('drill-ear-tempo');
  await expect(page.getByTestId('teach')).toContainText('what your foot would tap');
  const read = page.getByTestId('tap-read');
  const speeds: number[] = [];
  for (const [i, [times, relation, says]] of (
    [
      [1, 'same', 'beats a minute'],
      [2, 'half', 'half the speed as I counted it.'],
      [1.4, 'different', 'Listen for what comes back evenly'],
    ] as const
  ).entries()) {
    await sounded(page);
    await page.getByTestId(i === 0 ? 'start-run' : 'go-on').click();
    const beat = beatOf(await nextPiece(page));
    speeds.push(Math.round(60 / beat));
    await tapBeat(page, beat * times);
    await expect(game).toHaveAttribute('data-relation', relation);
    await expect(read).toHaveAttribute('data-right', relation === 'different' ? 'no' : 'yes');
    await expect(read).toContainText(`The music goes at ${Math.round(60 / beat)} beats a minute`);
    await expect(read).toContainText(says);
  }
  // The same music with its beat clicked is there to compare.
  await sounded(page);
  await page.getByTestId('with-clicks').click();
  const { clicks } = await nextPiece(page);
  expect(clicks).toHaveLength(12);
  expect(Math.round(60 / (clicks[1]! - clicks[0]!))).toBe(speeds[2]);
  await page.getByTestId('go-on').click();
  await expect(words(page)).toHaveText(
    '2 of 3: through, with a slip. Next comes level 2: a low note on every other beat.',
  );
  // Twice on every beat is right as well.
  await sounded(page);
  await page.getByTestId('next').click();
  await expect(game).toHaveAttribute('data-level', '2');
  await page.getByTestId('start-run').click();
  await tapBeat(page, beatOf(await nextPiece(page), 2) / 2);
  await expect(game).toHaveAttribute('data-relation', 'double');
  await expect(read).toContainText('Both are right');
  await expect.poll(async () => tries(page)).toMatchObject([{ skill: 'ear.tempo', grade: 2 }]);
});

test('the music stops, and the beat goes on under the hand alone', async ({ page }) => {
  test.setTimeout(90_000);
  await open(page, 'practise/ear.tempo');
  await page.getByTestId('level-4').click();
  await expect(page.getByTestId('ear-level')).toHaveText(
    'Level 4 of 4: the music stops, and you go on alone. More than music asks for.',
  );
  await page.getByTestId('start-run').click();
  const beat = beatOf(await nextPiece(page), 4);
  const status = page.getByTestId('tap-status');
  await expect(status).toHaveText('Find the beat. In a moment the music stops.');
  // What is tapped along with the music does not count here.
  for (let i = 0; i < 3; i += 1) await page.getByTestId('tap-pad').click();
  await expect(page.getByTestId('drill-ear-tempo')).toHaveAttribute('data-taps', '0');
  await expect(status).toHaveText('Now without the music. Keep it going.');
  await tapBeat(page, beat);
  const read = page.getByTestId('tap-read');
  await expect(read).toHaveAttribute('data-right', 'yes');
  // Whoever does not tap at all is not kept waiting for ever, and told what the speed was.
  await sounded(page);
  await page.getByTestId('go-on').click();
  const next = beatOf(await nextPiece(page), 4);
  await expect(read).toContainText('Too few taps to read a speed from.', { timeout: 30_000 });
  await expect(read).toContainText(`The music goes at ${Math.round(60 / next)} beats a minute`);
  await expect(read).toHaveAttribute('data-right', 'no');
});

test('with a microphone: claps count once the music has stopped, and home can be sung', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await installRoom(page, { gain: 0.4 });
  await open(page);
  await choose(page, { micTaps: true });
  await page.goto('./#/practise/ear.tempo');
  // Among the notes of the music a clap could not be told from them, and the page says so.
  const how = page.getByTestId('tap-with');
  await expect(how).toContainText('Claps do not count here');
  await page.getByTestId('level-4').click();
  await expect(how).toContainText('Claps count as soon as the music has stopped.');
  await page.waitForTimeout(500);
  await page.getByTestId('start-run').click();
  const music = await nextPiece(page);
  const [from, beat] = [music.tones[0]!.at, beatOf(music, 4)];
  // A clap: a handful of pitches that have nothing to do with one another, gone in a moment.
  const claps = Array.from({ length: 12 }, (_, i): RoomTone[] =>
    [613, 1187, 1571, 2203].map((hz) => ({
      at: from + (9 + i) * beat,
      hz,
      dur: 0.04,
      gain: 0.25,
      type: 'square',
    })),
  );
  await roomPlay(page, claps.flat());
  const read = page.getByTestId('tap-read');
  await expect(read).toHaveAttribute('data-right', 'yes', { timeout: 30_000 });
  await expect(page.getByTestId('drill-ear-tempo')).toHaveAttribute('data-relation', 'same');

  await page.goto('./#/practise/ear.tonic');
  await page.getByTestId('try-it').click();
  const home = homeOf(await nextPiece(page));
  await expect(page.getByTestId('hear')).toHaveText('Hear it again');
  await singNow(page, [{ at: 0, dur: 1, midi: 48 + home }]);
  const tried = async () =>
    Number(await page.getByTestId('drill-ear-tonic').getAttribute('data-tried')) % 12;
  await expect.poll(tried).toBe(home);
  await page.getByTestId('take').click();
  await expect(page.getByTestId('home-told')).toHaveAttribute('data-right', 'yes');
});

test('finding home: keys can be tried and heard as the ending, by hand and through the cable', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await installMidi(page);
  await open(page, 'setup');
  await page.getByTestId('midi-start').click();
  await expect(page.getByTestId('midi-inputs')).toContainText('Test Keyboard');
  await page.goto('./#/practise/ear.tonic');
  const game = page.getByTestId('drill-ear-tonic');
  const told = page.getByTestId('home-told');
  // A tune that stops, and how it comes home: the last note is the home note.
  await page.getByTestId('sample-open').click();
  const sample = await nextPiece(page);
  await page.getByTestId('sample-home').click();
  expect((await nextPiece(page)).tones.at(-1)!.midi % 12).toBe(homeOf(sample));
  await page.getByTestId('try-it').click();

  // What is asked is another tune than the one that has just been heard with its end.
  const question = await nextPiece(page);
  const heights = ({ tones }: Sounded) => tones.map(({ midi }) => midi);
  expect(heights(question)).not.toEqual(heights(sample));
  const home = homeOf(question);
  await expect(page.getByTestId('take')).toBeDisabled();
  // The fifth is the easiest to take for it. Heard as the ending, it does not come to rest.
  await pressKey(page, (home + 7) % 12);
  await expect(page.getByTestId('tried')).toContainText('You are on ');
  await sounded(page);
  await page.getByTestId('try-ending').click();
  expect((await nextPiece(page)).tones.at(-1)!.midi % 12).toBe((home + 7) % 12);
  await page.getByTestId('take').click();
  await expect(told).toHaveAttribute('data-right', 'no');
  await expect(told).toContainText('Yours is the fifth note of the scale.');
  await nextPiece(page);
  // Both can be seen on the keys, the one taken and the one that was home.
  for (const [kind, pc] of [
    ['mark', home],
    ['miss', (home + 7) % 12],
  ] as const) {
    const [name] = await page.locator(`.keys .${kind}`).evaluateAll(namesOf);
    expect(Number(name!.replace('key-', '')) % 12).toBe(pc);
  }
  for (const [proof, pc] of [
    ['proof-yours', (home + 7) % 12],
    ['proof-home', home],
  ] as const) {
    await page.getByTestId(proof).click();
    expect((await nextPiece(page)).tones.at(-1)!.midi % 12).toBe(pc);
  }
  // The next one on the keys of the instrument, in whatever octave.
  await page.getByTestId('go-on').click();
  const second = homeOf(await nextPiece(page));
  await midiSend(page, [0x90, 36 + second, 80]);
  await midiSend(page, [0x80, 36 + second, 0]);
  await expect(game).toHaveAttribute('data-tried', String(36 + second));
  await page.getByTestId('take').click();
  await expect(told).toHaveAttribute('data-right', 'yes');
  await expect(told).toContainText('The tune is at rest');
  await sounded(page);
  await page.getByTestId('go-on').click();
  await pressKey(page, homeOf(await nextPiece(page)));
  await page.getByTestId('take').click();
  await page.getByTestId('go-on').click();
  await expect(words(page)).toHaveText(
    '2 of 3: through, with a slip. Next comes level 2: the tune by itself.',
  );
  await expect
    .poll(async () => tries(page))
    .toMatchObject([{ skill: 'ear.tonic', correct: true, wrong: 1, total: 3, level: 1 }]);
});

test('without a mouse: numbers answer, H asks again, and Enter goes on', async ({ page }) => {
  test.setTimeout(90_000);
  await open(page, 'practise/ear.mode');
  await page.getByTestId('try-it').click();
  const first = await hearQuestion(page);
  await page.keyboard.press('h');
  const again = await nextPiece(page);
  expect(again.tones.map((one) => one.midi)).toEqual(first.heard.tones.map((one) => one.midi));
  await page.keyboard.press(first.right === 'major' ? '2' : '1');
  await expect(page.getByTestId('ear-miss')).toBeVisible();
  await expect(page.getByTestId('go-on')).toBeFocused();
  await nextPiece(page);
  await page.keyboard.press('Enter');
  await expect(drill(page)).toHaveAttribute('data-asked', '1');
  const second = await hearQuestion(page);
  await page.keyboard.press(second.right === 'major' ? '1' : '2');
  await expect(drill(page)).toHaveAttribute('data-asked', '2');
  await expect(page.getByTestId('beads').locator('li')).toHaveText(['✗', '✓', '', '', '', '']);
  await expect(page.getByTestId('beads')).toHaveAttribute('aria-label', '2 of 6 answered, 1 right');
});

test('an answer counts only once enough has sounded, and a key that is held down answers one question', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await open(page, 'practise/ear.busy');
  await page.getByTestId('try-it').click();
  await expect(drill(page)).toHaveAttribute('data-phase', 'ask');
  for (const key of ['1', '2']) await page.keyboard.press(key);
  await expect(page.getByTestId('answer-first')).toHaveAttribute('aria-disabled', 'true');
  const { right } = await hearQuestion(page);
  await expect(drill(page)).toHaveAttribute('data-asked', '0');
  const key = right === 'first' ? '1' : '2';
  await page.keyboard.down(key);
  await expect(drill(page)).toHaveAttribute('data-asked', '1');
  // Still down when the next question has been heard: the keyboard sends it again and again.
  await hearQuestion(page);
  for (let i = 0; i < 3; i += 1) await page.keyboard.down(key);
  await page.waitForTimeout(200);
  await expect(drill(page)).toHaveAttribute('data-asked', '1');
  await page.keyboard.up(key);
});

test('whoever leaves in the middle leaves in silence', async ({ page }) => {
  test.setTimeout(90_000);
  await installRoom(page, { gain: 0 });
  await open(page);
  await withClips(page, [{ key: '1A1', sound: pressed(1, 20) }]);
  await withDocs(page, SHELF);
  const loudness = async () => {
    await recordStart(page);
    await page.waitForTimeout(700);
    return (await recordedSound(page)).peak;
  };
  for (const path of ['practise/ear.tempo', 'ear/own/1A1']) {
    await page.goto(`./#/${path}`);
    if (path.startsWith('practise')) await page.getByTestId('start-run').click();
    await nextPiece(page);
    await expect.poll(loudness).toBeGreaterThan(0.01);
    await page.goto('./#/');
    await expect(page.getByTestId('home')).toBeVisible();
    await page.waitForTimeout(300);
    expect(await loudness(), path).toBeLessThan(0.001);
  }
});

/** A shelf of twelve heard songs: one that is minor, straight, busy and bright, one that swings, and ten in between. */
const SHELF = [
  heardSong('1A1', {
    key: { pc: 9, mode: 'minor', ahead: 0.2, cents: 3 },
    between: 0.5,
    starts: 6,
    brightness: 1500,
  }),
  heardSong(
    '1A2',
    { key: { pc: 0, mode: 'major', ahead: 0.02, cents: 3 }, between: 0.66 },
    { tempo: { bpm: 131, gaps: 9, wobbleMs: 12 } },
  ),
  // The third of them was the last one that was put on.
  ...Array.from({ length: 10 }, (_, i) =>
    heardSong(
      `2A${i + 1}`,
      { brightness: 700 + 40 * i, starts: 3 + 0.2 * i },
      { at: i === 2 ? 99 : i },
    ),
  ),
];

const own = (page: Page) => page.getByTestId('own-game');
const besides = async (page: Page) =>
  (await storedEvents(page)).filter((e) => e.type === 'own-ear').map((e) => e.data);

test('one’s own records: an opening that was kept is asked about, and each answer is set beside what was measured', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await open(page);
  await withClips(page, [{ key: '1A1', sound: pressed(1, 20) }]);
  await withDocs(page, SHELF);
  await page.goto('./#/ear');
  const records = page.getByTestId('own-records');
  await expect(records).toHaveAttribute('data-kept', '1');
  await expect(page.getByTestId('own-round')).toHaveText('Play a round with the opening you kept');
  // The latest first, and the rest when they are asked for.
  await expect(records.locator('.own-songs li')).toHaveCount(5);
  await expect(records.locator('.own-songs li').first()).toContainText('Pretend song 2A3');
  await page.getByTestId('own-all').click();
  await expect(records.locator('.own-songs li')).toHaveCount(12);
  await expect(page.getByTestId('own-2A3')).toHaveText('Put it on');
  await sounded(page);
  await page.getByTestId('own-1A1').click();

  // Its opening sounds by itself, all twenty seconds of it.
  expect((await nextPiece(page)).recordings).toEqual([20]);
  await expect(own(page)).toContainText('1 of 5: “Pretend song 1A1”, The Lamps');
  await expect(page.getByTestId('hear')).toHaveText(/Listen/);
  const told = page.getByTestId('own-told');

  // Nobody knows its speed yet, so the learner's own hand says it.
  await expect(own(page)).toHaveAttribute('data-ask', 'pace');
  await page.getByTestId('answer-slower').click();
  await expect(page.getByTestId('tap-status')).toHaveText('Now find out: tap along with the beat.');
  expect((await nextPiece(page)).recordings).toEqual([20]);
  // Nothing is read from a hand that has not found the beat yet.
  for (const gap of [200, 600, 250, 700, 200, 650, 300, 600, 250]) {
    await page.keyboard.press(' ');
    await page.waitForTimeout(gap);
  }
  await expect(page.getByTestId('tap-status')).toHaveText(
    'A little more evenly, and it can be read.',
  );
  await expect(told).toHaveCount(0);
  // A pause, and it begins anew.
  await page.waitForTimeout(3000);
  await tapBeat(page, 0.5, 'own-told');
  await expect(told).toContainText(/By your taps it goes at (119|12[01]), /);
  await expect(told).toContainText('So it is faster than 100.');
  await expect(own(page)).toHaveAttribute('data-same', 'no');

  const say = async (ask: string, answer: string, isSame: boolean, ...lines: string[]) => {
    await page.getByTestId('go-on').click();
    await expect(own(page)).toHaveAttribute('data-ask', ask);
    await page.getByTestId(`answer-${answer}`).click();
    await expect(own(page)).toHaveAttribute('data-same', isSame ? 'yes' : 'no');
    for (const line of lines) await expect(told).toContainText(line);
  };
  await say(
    'mode',
    'major',
    false,
    'You say major, the app says minor.',
    'right in 94 of 100 such cases',
    'The home note it found is A.',
  );
  // Both chords stand on the home note it found, so that the ear can decide.
  for (const [mode, third] of [
    ['major', 4],
    ['minor', 3],
  ] as const) {
    await sounded(page);
    await page.getByTestId(`settle-${mode}`).click();
    const [root, middle] = (await nextPiece(page)).tones.map((one) => one.midi);
    expect([root! % 12, middle! - root!]).toEqual([9, third]);
  }
  await expect(page.getByTestId('hear')).toHaveText(/Hear the opening/);
  await say('swing', 'straight', true, 'You and the app say the same: straight.');
  await sounded(page);
  await page.getByTestId('settle-swung').click();
  expect((await nextPiece(page)).clicks.length).toBeGreaterThan(4);
  await say(
    'busy',
    'busier',
    true,
    'It counted 6.0 notes and hits a second, and 4.0 in the middle',
  );
  await say('bright', 'darker', false, 'lies at 1500 Hz, and at 900 Hz in the middle one');
  await expect(page.getByTestId('go-on')).toHaveText('Finish');
  await page.getByTestId('go-on').click();
  await expect(page.getByTestId('own-end')).toContainText('2 of 5 the same');
  await expect(page.getByTestId('agreed')).toHaveText(
    'In your last 5 answers about your own records you and the app said the same 2 times.',
  );
  expect(await besides(page)).toMatchObject([
    { song: '1A1', ask: 'pace', said: 'slower', beside: 'faster' },
    { song: '1A1', ask: 'mode', said: 'major', beside: 'minor' },
    { song: '1A1', ask: 'swing', said: 'straight', beside: 'straight' },
    { song: '1A1', ask: 'busy', said: 'busier', beside: 'busier' },
    { song: '1A1', ask: 'bright', said: 'darker', beside: 'brighter' },
  ]);
  // None of it counts as a skill that was won or lost.
  expect(await tries(page)).toEqual([]);
});

test('one’s own records: several openings make a round, one question to each, and then another round', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await open(page);
  const kept = ['1A1', '1A2', '2A1', '2A10'];
  await withClips(
    page,
    kept.map((key, i) => ({ key, sound: pressed(i + 1, 3) })),
  );
  await withDocs(page, SHELF);
  await page.goto('./#/ear');
  await expect(page.getByTestId('own-round')).toHaveText('Play a round with 4 openings you kept');
  await page.getByTestId('own-round').click();
  const songs = new Set<string>();
  const kinds = new Set<string>();
  for (let i = 0; i < 4; i += 1) {
    await expect(own(page)).toHaveAttribute('data-turn', String(i + 1));
    songs.add((await own(page).getAttribute('data-song'))!);
    kinds.add((await own(page).getAttribute('data-ask'))!);
    // By hand and by the number of the answer.
    if (i % 2 === 0) await page.locator('[data-testid^=answer-]').first().click();
    else await page.keyboard.press('2');
    await expect(own(page)).toHaveAttribute('data-phase', /tap|told/);
    if ((await own(page).getAttribute('data-phase')) === 'tap')
      await tapBeat(page, 0.5, 'own-told');
    await page.getByTestId('go-on').click();
  }
  expect([...songs].sort()).toEqual([...kept].sort());
  expect(kinds.size).toBeGreaterThan(1);
  await expect(page.getByTestId('own-end')).toContainText('of 4 the same');
  await page.getByTestId('again').click();
  await expect(own(page)).toHaveAttribute('data-turn', '1');
});

test('one’s own records: without a kept opening the record is put on, and earlier taps say how fast it goes', async ({
  page,
}) => {
  await open(page, 'ear');
  const records = page.getByTestId('own-records');
  await expect(records).toContainText('it has to have listened along with a record once');
  await expect(page.getByTestId('to-listen')).toBeVisible();
  await withDocs(page, SHELF);
  await page.goto('./#/ear');
  await expect(page.getByTestId('own-round')).toHaveCount(0);
  // Where openings can be kept is one tap away, and once it is chosen the page says what will happen.
  await expect(page.getByTestId('keep-hint')).toContainText('the first twenty seconds');
  await page.getByTestId('keep-hint').getByRole('link').click();
  await expect(page.getByTestId('keepClips')).toBeInViewport();
  await choose(page, { listenAlong: true, keepClips: true });
  await page.goto('./#/ear');
  await expect(page.getByTestId('keep-hint')).toContainText('The next records');
  await page.getByTestId('own-all').click();
  await page.getByTestId('own-1A2').click();
  await expect(own(page)).toContainText('Put the record on.');
  await expect(own(page)).toContainText('You will be asked 3 questions about how it begins.');
  await expect(page.getByTestId('hear')).toHaveCount(0);
  await page.getByTestId('it-plays').click();
  await page.getByTestId('answer-faster').click();
  const told = page.getByTestId('own-told');
  await expect(told).toContainText('By your taps it goes at 131');
  await expect(told).toContainText('So it is faster than 100, as you said.');
  await page.getByTestId('go-on').click();
  // The needle is on the record already.
  await expect(own(page)).toHaveAttribute('data-phase', 'ask');
  await page.getByTestId('answer-major').click();
  await expect(told).toContainText('It is not sure: on made-up records it was right in 74 of 100');

  await page.goto('./#/ear/own/9Z9');
  await expect(page.getByTestId('nothing-to-ask')).toContainText('has not listened along');
  await page.goto('./#/ear/own');
  await expect(page.getByTestId('nothing-to-ask')).toContainText('No opening of a record is kept');
});

/** Somebody who learned two notes and three ear games three weeks ago, one of them as far as music asks for it. All are due again. */
const rested = () =>
  new HandLog(new Date(2027, 2, 1))
    .learned('reading.treble.60', 'keys.treble.60', 'ear.higher', 'ear.mode', 'ear.tempo')
    .tried(3, 'ear.higher', true, { level: 3, practice: true });

test('a session asks the ear as well: a round is one thing in it, and a lost one comes back', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await installClock(page);
  await open(page);
  const log = rested();
  await withLog(page, log.events, log.noon(24));
  await page.getByTestId('start-session').click();
  const shown = await playSession(page, {
    miss: (skill, _, seen) => skill === 'ear.higher' && seen === 0,
  });
  const ear = shown.filter(({ skill }) => skill.startsWith('ear.'));
  expect(ear.map(({ skill }) => skill)).toEqual(
    expect.arrayContaining(['ear.higher', 'ear.mode', 'ear.tempo']),
  );
  // The lost round came back before the end, and was won then.
  expect(ear.filter(({ skill }) => skill === 'ear.higher').map(({ wrong }) => wrong)).toEqual([
    true,
    false,
  ]);
  expect(ear.filter(({ wrong }) => wrong)).toHaveLength(1);
  // Here the way leads on to the next thing, not to another round of the same.
  expect(new Set(ear.map(({ onward }) => onward))).toEqual(new Set(['Next']));
  // A session asks for no more than music does.
  const here = (await tries(page)).filter(({ drill: by }) => by !== 'by-hand');
  expect(here.every(({ beyond }) => beyond === undefined)).toBe(true);
  const levels = here.filter(({ skill }) => skill === 'ear.higher').map(({ level }) => level);
  expect(levels).toEqual([3, 3]);
});

test('sessions can be made of ear games and of nothing else, and say so while listening is left out', async ({
  page,
}) => {
  await installClock(page);
  await open(page, 'settings/sessions');
  for (const area of ['song', 'reading', 'keys', 'rhythm', 'voice', 'theory'])
    await page.getByTestId(`area-${area}`).click();
  await expect(page.getByTestId('area-ear')).toBeDisabled();
  await expect(page.getByTestId('row-areasOff')).toContainText('Ear stays on');
  await page.goto('./#/');
  const line = page.getByTestId('due-line');
  // No song is worked on, and nothing is played.
  await expect(line).toHaveText('Your first session: 2 ear games.About 2 minutes.');
  await page.getByTestId('start-session').click();
  await expect(page.locator('[data-testid=drill][data-skill="ear.higher"]')).toBeVisible();
  await page.getByTestId('skip-listening').click();
  const summary = page.getByTestId('summary');
  await expect(summary).toContainText('Nothing was tried, so nothing has changed.');
  const until = await page.evaluate(() => {
    const time = Date.now() + 2 * 60 * 60 * 1000;
    return new Date(time).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  });
  await expect(page.getByTestId('left-out-listening')).toContainText(
    `Listening stays out of your sessions until ${until}, as you asked.`,
  );
  await page.getByTestId('summary-home').click();
  await expect(line).toHaveText('Without listening, nothing is due right now.');
  await page.getByTestId('start-session').click();
  await expect(summary).toContainText('Without listening, nothing is due right now, and there is');
  await page.getByTestId('bring-back-listening').click();
  await expect(page.getByTestId('left-out-listening')).toHaveCount(0);
  await expect(summary).toContainText('Nothing is due right now');
  await page.goto('./#/');
  await page.getByTestId('start-session').click();
  const shown = await playSession(page);
  const games = new Set(shown.map(({ skill }) => skill));
  expect(games.size).toBe(2);
  expect([...games].every((skill) => skill.startsWith('ear.'))).toBe(true);
  // The next day brings the next game.
  await page.getByTestId('summary-home').click();
  await travelDays(page, 1);
  await expect(line).toContainText('2 things to bring back, then something new.');
});

test('where nobody can listen, a session goes on without the ear games for two hours', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await installClock(page);
  await open(page);
  const log = rested();
  await withLog(page, log.events, log.noon(24));
  const game = 'Hear major from minor';
  expect(await planned(page)).toContain(game);
  await page.goto('./#/');
  await page.getByTestId('start-session').click();
  const shown = page.getByTestId('drill');
  const skill = () => shown.getAttribute('data-skill');
  await expect(shown).toBeVisible();
  for (let i = 0; i < 20 && !(await skill())!.startsWith('ear.'); i += 1) {
    await expect(page.getByTestId('skip-listening')).toHaveCount(0);
    const now = (await skill())!;
    if (await answerDrill(page, now, (await shown.getAttribute('data-drill'))!, false))
      await page.getByTestId('next').click();
    await expect(page.locator(`[data-testid=drill][data-skill="${now}"]`)).toHaveCount(0);
  }
  await expect(page.getByTestId('skip-singing')).toHaveCount(0);
  const before = (await tries(page)).length;
  await page.getByTestId('skip-listening').click();
  await expect(page.getByTestId('skip-listening')).toHaveCount(0);
  if (await shown.count()) expect(await skill()).not.toMatch(/^ear\./);
  // It is held against nobody: nothing was tried, so nothing is written down.
  expect(await tries(page)).toHaveLength(before);
  const held = async () => (await planned(page)).includes(game);
  expect(await held()).toBe(false);
  // For two hours, and no longer. Whoever plays a game before that can hear where they are.
  const later = async (minutes: number) => {
    const offset = await page.evaluate(() => Number(localStorage.getItem('test.clockOffsetMs')));
    await travelDays(page, offset / 86_400_000 + minutes / 1440);
  };
  await later(115);
  expect(await held()).toBe(false);
  await page.goto('./#/practise/ear.busy');
  await page.getByTestId('try-it').click();
  await answerRound(page);
  await page.getByTestId('next').click();
  expect(await held()).toBe(true);
});
