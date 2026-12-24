// Gaps and why, on the page. A learner who has one thing wrong plays a
// session, and the app has to find out what it is, say it, show it, let it be
// tried, and come back to it until it holds.

import { expect, test, type Page } from '@playwright/test';
import {
  answerDrill,
  choose,
  HandLog,
  installClock,
  offTheSide,
  openFresh,
  playSession,
  storedEvents,
  travelDays,
  wear,
  withLog,
  type Mistaken,
} from './helpers';
import { withPrefs } from './voice';

/** Presses the E beside it for every D. */
const wrongD: Mistaken = { press: (midi) => (midi === 62 ? 64 : midi) };
const D = 'keys.treble.62';

const eventsOf = async (page: Page, type: string) =>
  (await storedEvents(page)).filter((e) => e.type === type).map((e) => e.data);
const field = (page: Page, id: string) => page.locator(`main [data-field="${id}"]`);

test('one note played wrong on purpose: the app finds the pattern, shows what is missing, and comes back to it until it holds', async ({
  page,
}) => {
  await installClock(page);
  await openFresh(page);
  await page.getByTestId('start-session').click();
  const said: string[] = [];
  const shown = await playSession(page, {
    ...wrongD,
    onDiagnosis: async (kind, text) => {
      said.push(kind);
      const card = page.getByTestId('diagnosis');
      // A first miss is met with one remark on what was pressed. The same key again is no slip.
      if (kind === 'again') expect(text).toContain('You have pressed E4 for D4 twice now.');
      if (kind !== 'found') return;
      await expect(card.locator('h2')).toHaveText('What is missing: where D4 lies');
      // One quick question went before it, and was right: so it is not the reading.
      const asked = page.getByTestId('gap-asked').locator('li');
      await expect(asked).toHaveCount(1);
      await expect(asked).toHaveAttribute('data-verdict', 'holds');
      await expect(asked).toContainText('Read D4 on the treble staff');
      await expect(page.getByTestId('gap-seen')).toContainText('your hand went to E4, twice now');
      // The key that was meant and the key that was pressed, each marked in its own way.
      const picture = page.getByTestId('gap-picture');
      await expect(picture.locator('.mark')).toHaveCount(1);
      await expect(picture.getByTestId('key-62')).toHaveClass(/mark/);
      await expect(picture.locator('.miss')).toHaveCount(1);
      await expect(picture.getByTestId('key-64')).toHaveClass(/miss/);
      expect(text).toContain('D is the white key between the two black ones.');
      // The whole way down is there for whoever wants it.
      const lesson = page.getByTestId('gap-lesson');
      const inside = lesson.getByText('Take it apart, step by step');
      await expect(inside).toBeHidden();
      await lesson.locator('summary').first().click();
      await expect(inside).toBeVisible();
    },
  });
  expect(said.slice(0, 3)).toEqual(['hint', 'again', 'found']);
  // Asked underneath, then tried at once: the note itself, another in between, and the note again.
  const at = shown.findIndex((s) => s.label === 'Looking underneath');
  expect(shown.slice(at, at + 4).map((s) => `${s.label}: ${s.skill}`)).toEqual([
    'Looking underneath: reading.treble.62',
    `Trying it out: ${D}`,
    'Trying it out: keys.treble.60',
    `Once more: ${D}`,
  ]);
  await expect(page.getByTestId('summary-found')).toHaveText(
    'Found to be missing: where D4 lies. It is asked again on the next days, until it holds.',
  );
  // The song it worked on, with the part that was played.
  await expect(page.getByTestId('summary-song')).toHaveAttribute('data-touched', '1');
  await expect(page.getByTestId('summary-song').locator('.field.touched')).toHaveCount(1);
  expect(await eventsOf(page, 'gap')).toEqual([
    expect.objectContaining({ skill: D, root: D, rule: 'one-note' }),
  ]);

  // How it can know that is a lesson of its own.
  await expect(page.getByTestId('summary-how')).toHaveAttribute('href', '#/why/gap');

  // It stands on the map as missing, and is asked again on the next days. Two of them close it.
  const onTheMap = async (mark: string) => {
    await page.goto('./#/skills');
    await expect(field(page, D)).toHaveAttribute('data-mark', mark);
  };
  await page.getByTestId('summary-skills').click();
  await onTheMap('gap');
  // From here on nothing new comes in, only what is due.
  await withPrefs(page, { newNotes: 0, newPassages: 0, newOthers: 0, lessonSeconds: 0 });
  for (const day of [1, 2]) {
    await page.goto('./#/');
    await travelDays(page, day);
    await page.getByTestId('start-session').click();
    const next = await playSession(page);
    expect(next.map((s) => s.skill)).toContain(D);
    if (day === 1) await expect(page.getByTestId('summary-closed')).toHaveCount(0);
    else
      await expect(page.getByTestId('summary-closed')).toHaveText(
        'Closed: where D4 lies. That was missing before, and it has held on two later days.',
      );
    await onTheMap(day === 1 ? 'gap' : '');
  }
  await field(page, D).click();
  await expect(page.getByTestId('field-gap')).toHaveAttribute('data-open', 'no');
  await expect(page.getByTestId('field-gap')).toContainText('where D4 lies. Closed on');
});

test('two different wrong keys in a row send the session looking underneath as well', async ({
  page,
}) => {
  await openFresh(page);
  await page.getByTestId('start-session').click();
  const said: [string, string][] = [];
  const first = [60, 65];
  const shown = await playSession(page, {
    press: (midi) => (midi === 62 ? (first.shift() ?? 62) : midi),
    onDiagnosis: (kind, text) => void said.push([kind, text]),
  });
  expect(said.map(([kind]) => kind)).toEqual(['hint', 'gap', 'found']);
  expect(said[0]![1]).toContain('You played C4, the key right next to D4');
  expect(said[1]![1]).toContain('Two misses in a row');
  expect(said[2]![1]).toContain('You read it rightly: you called it D.');
  const tries = shown.filter((s) => s.skill === D);
  expect(tries.map((s) => s.wrong).slice(0, 4)).toEqual([true, true, false, false]);
  expect(shown.at(-1)!.wrong).toBe(false);
  // Only the first try of the day moved the schedule: the later ones are marked as practice.
  const attempts = (await eventsOf(page, 'attempt')).filter((data) => data.skill === D);
  expect(attempts[0]!.practice).toBeUndefined();
  expect(attempts.slice(1).every((data) => data.practice === true)).toBe(true);
});

test('what goes on being wrong after it has been explained is left for another day', async ({
  page,
}) => {
  await openFresh(page);
  await page.getByTestId('start-session').click();
  const said: [string, string][] = [];
  const shown = await playSession(page, {
    ...wrongD,
    onDiagnosis: (kind, text) => void said.push([kind, text]),
  });
  expect(said.map(([kind]) => kind)).toEqual([
    'hint',
    'again',
    'found',
    'hint',
    'reminder',
    'enough',
  ]);
  expect(said.at(-1)![1]).toContain('It comes round again another day');
  const last = shown.findLastIndex((s) => s.wrong);
  expect(shown.slice(last + 1).filter((s) => s.skill === D || s.skill.includes('.notes.'))).toEqual(
    [],
  );
  // Nothing is asked twice running, and it ends on something that goes well.
  shown.slice(1).forEach((s, i) => expect(s.skill, `${i}`).not.toBe(shown[i]!.skill));
  expect(shown.at(-1)!.wrong).toBe(false);
});

test('notes that all go wrong in the same way are one mistake: the bass clef read as if it were the treble', async ({
  page,
}) => {
  await openFresh(page);
  // The bottom three places of the staff in the bass clef: G, A and B, called what they are in the treble.
  const asTreble: Mistaken = { call: (letter) => ({ G: 'E', A: 'F', B: 'G' })[letter] ?? letter };
  const result = page.getByTestId('practise-result');
  for (const midi of [43, 45, 47]) {
    const skill = `reading.bass.${midi}`;
    await page.goto(`./#/practise/${skill}`);
    await answerDrill(page, skill, 'name-note', false, asTreble);
    await page.getByTestId('next').click();
    await expect(result).toContainText('Not yet');
    // Any miss can be looked into. It is put first once there is something to be found.
    await expect(page.getByTestId('find-gap')).toBeVisible();
    const isPlain = midi === 47;
    if (isPlain) await expect(page.getByTestId('find-gap')).toHaveClass(/primary/);
    else await expect(page.getByTestId('find-gap')).not.toHaveClass(/primary/);
  }
  await expect(page.getByTestId('diagnosis')).toContainText('have something in common');
  await page.getByTestId('find-gap').click();
  const card = page.getByTestId('diagnosis');
  await expect(card).toHaveAttribute('data-kind', 'found');
  await expect(card).toHaveAttribute('data-root', 'theory.staff');
  await expect(page.getByTestId('gap-seen')).toContainText('on 3 different notes');
  await expect(page.getByTestId('gap-seen')).toContainText(
    'The last one was B, and you called it G.',
  );
  // The same place in both clefs, side by side.
  await expect(page.getByTestId('gap-staff-treble').locator('figcaption')).toHaveText(
    'G in the treble clef',
  );
  await expect(page.getByTestId('gap-staff-bass').locator('figcaption')).toHaveText(
    'B in the bass clef, the one you were shown',
  );
  for (const clef of ['treble', 'bass'])
    await expect(page.getByTestId(`gap-staff-${clef}`).locator('svg').first()).toBeVisible();
  // It is tried on the notes it was seen on, and that is all: this was no session.
  const shown = await playSession(page);
  expect(shown.map((s) => s.skill).sort()).toEqual([43, 45, 47].map((m) => `reading.bass.${m}`));
  await expect(page.getByTestId('summary')).toContainText('Looked into');
  await expect(page.getByTestId('summary-found')).toContainText(
    'the bass clef read as if it were the treble',
  );
  expect(await eventsOf(page, 'session')).toEqual([]);
  expect(await eventsOf(page, 'gap')).toEqual([
    expect.objectContaining({ root: 'theory.staff', rule: 'bass-as-treble' }),
  ]);
  await page.getByTestId('summary-practise').click();
  await expect(page.getByTestId('drill-name-note')).toBeVisible();
});

test('a passage in which one bar goes wrong: all beneath it holds, and that bar is tried by itself', async ({
  page,
}) => {
  const WALK = 'song.five-finger-walk.notes';
  await installClock(page);
  await openFresh(page);
  const notes = [60, 62, 64, 65, 67].flatMap((m) => [`reading.treble.${m}`, `keys.treble.${m}`]);
  const log = new HandLog(new Date(2027, 0, 4)).learned(...notes, `${WALK}.1-2`, `${WALK}.3-4`);
  await withLog(page, log.events, log.noon(5));

  // The third bar goes wrong, twice: a strange key before each of its notes.
  const passage = `${WALK}.1-4`;
  const { builtInSongs } = await import('../src/engine/songs/library');
  const tune = builtInSongs()
    .find((s) => s.id === 'five-finger-walk')!
    .score.melody.filter((n) => n.bar <= 4);
  await page.goto(`./#/practise/${passage}`);
  for (let round = 0; round < 2; round += 1) {
    for (const [i, note] of tune.entries()) {
      if (note.bar === 3) await page.getByTestId(`key-${[71, 69, 72][(i + round) % 3]}`).click();
      await page.getByTestId(`key-${note.midi}`).click();
    }
    await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'no');
    await page.getByTestId('next').click();
    if (round === 0) await page.getByTestId('again').click();
  }
  await page.getByTestId('find-gap').click();
  await expect(page.getByTestId('practise-result')).toHaveCount(0);
  const said: string[] = [];
  const asked: string[] = [];
  const shown = await playSession(page, {
    onDrill: (skill, _drill, label, bars) => void asked.push(`${label}: ${skill} ${bars ?? ''}`),
    onDiagnosis: async (kind, text) => {
      said.push(kind);
      if (kind !== 'found') return;
      expect(text).toContain('Most of it goes wrong in bar 3');
      const verdicts = page.getByTestId('gap-asked').locator('li');
      for (const verdict of await verdicts.all())
        await expect(verdict).toHaveAttribute('data-verdict', 'holds');
    },
  });
  expect(said).toEqual(['found']);
  // Only that bar is on the page, and then all four of them again.
  expect(asked.at(-2)).toBe(`Trying it out: ${passage} 3-3`);
  expect(asked.at(-1)).toBe(`Once more: ${passage} 1-4`);
  expect(shown.every((s) => !s.wrong)).toBe(true);
  const last = (await eventsOf(page, 'attempt')).slice(-2);
  expect(last[0]).toMatchObject({ skill: passage, part: [3, 3], practice: true, correct: true });
  expect(last[1]!.part).toBeUndefined();
  // Nothing underneath was missing, so no gap is kept: it only takes more playing.
  expect(await eventsOf(page, 'gap')).toEqual([]);
});

test('looking underneath of one’s own accord: what was found before is said to be, and where nothing is missing that is said', async ({
  page,
}) => {
  await installClock(page);
  await openFresh(page);
  const both = [60, 62].flatMap((midi) => [`reading.treble.${midi}`, `keys.treble.${midi}`]);
  const log = new HandLog(new Date(2027, 0, 4)).learned(...both);
  log.add(1, 'gap', { day: '2027-01-05', skill: D, root: D }).tried(4, D, false);
  // C was missing once as well, and has held on two days since.
  const C = 'keys.treble.60';
  log.add(0, 'gap', { day: '2027-01-04', skill: C, root: C }).tried(4, C);
  await withLog(page, log.events, log.noon(5));
  const said: string[] = [];
  const look = async (skill: string) => {
    await page.goto('./#/');
    await expect(page.getByTestId('home')).toBeVisible();
    await page.goto(`./#/look/${skill}`);
    return playSession(page, {
      onDiagnosis: async (kind, text) => {
        said.push(text.split('\n')[0]!);
        if (kind !== 'found') return;
        const isFine = skill !== D;
        await expect(page.getByTestId('continue')).toHaveText(isFine ? 'Carry on' : 'Try it');
        await expect(page.getByTestId('gap-before')).toHaveCount(isFine ? 0 : 1);
        if (!isFine)
          await expect(page.getByTestId('gap-before')).toContainText(
            /found before, on (5 January|January 5)\./,
          );
      },
    });
  };
  const missing = await look(D);
  expect(said).toEqual(['What is missing: where D4 lies']);
  expect(missing.at(-1)!.skill).toBe(D);
  await expect(page.getByTestId('summary-found')).toBeVisible();
  // The C was right the last time, and so is what it rests on: there is nothing to try and nothing to keep.
  const fine = await look(C);
  expect(said.at(-1)).toBe('Nothing is missing here');
  expect(fine.every(({ label }) => label === 'Looking underneath')).toBe(true);
  await expect(page.getByTestId('summary')).toBeVisible();
  await expect(page.getByTestId('summary-found')).toHaveCount(0);
  await expect(page.getByTestId('summary-how')).toHaveCount(0);
  // That C has closed was told on the day it did.
  await expect(page.getByTestId('summary-closed')).toHaveCount(0);
  expect(await eventsOf(page, 'gap')).toHaveLength(3);
});

test('what is found fits the narrowest phone with the largest letters, whatever the picture', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openFresh(page);
  const cut: string[] = [];
  const asTreble: Mistaken = { call: (letter) => ({ G: 'E', A: 'F', B: 'G' })[letter] ?? letter };
  const asG: Mistaken = { call: (letter) => (letter === 'D' ? 'G' : letter) };
  for (const look of ['folio', 'charcoal'] as const) {
    await openFresh(page);
    await wear(page, look);
    await choose(page, { textSize: 140 });
    await page.addStyleTag({ content: '* { letter-spacing: 0.08em }' });
    const check = async (where: string) => {
      await page.evaluate(() => document.fonts.ready);
      const wide = await offTheSide(page);
      if (wide.length > 0) cut.push(`${look}, ${where}: ${wide.slice(0, 4).join()}`);
    };
    for (const [skills, drill, how, picture] of [
      [['keys.treble.62', 'keys.treble.62'], 'find-note', wrongD, 'keys'],
      [['reading.treble.62', 'reading.treble.62'], 'name-note', asG, 'staff'],
      [[43, 45, 47].map((midi) => `reading.bass.${midi}`), 'name-note', asTreble, 'clefs'],
    ] as const) {
      for (const skill of skills) {
        await page.goto('./#/');
        await expect(page.getByTestId('home')).toBeVisible();
        await page.goto(`./#/practise/${skill}`);
        await expect(page.locator('.drill')).toBeVisible();
        await answerDrill(page, skill, drill, false, how);
        await page.getByTestId('next').click();
        await expect(page.getByTestId('find-gap')).toBeVisible();
      }
      await check(`before ${picture}`);
      await page.getByTestId('find-gap').click();
      await expect(page.getByTestId('practise-result')).toHaveCount(0);
      await playSession(page, {
        onDiagnosis: async (kind) => {
          if (kind === 'found') {
            await expect(page.getByTestId('gap-picture')).toHaveAttribute('data-kind', picture);
            await page.getByTestId('gap-lesson').locator('summary').first().click();
          }
          await check(`${picture}, ${kind}`);
        },
      });
      await check(`the summary after ${picture}`);
    }
  }
  expect(cut).toEqual([]);
});
