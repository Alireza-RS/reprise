// Slice 1, "it follows your playing": the plan's test is to do a short
// session today and again tomorrow, and see yesterday's notes come back.
// Everything here runs on simulated input: on-screen keys, a pretend MIDI
// keyboard, and generated sound in place of a microphone.

import { expect, test, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { lessonById } from '../src/content/lessons';
import { nextPart } from '../src/content/lessons/parts';
import { performVoice } from '../src/engine/score/score';
import { builtInSongs } from '../src/engine/songs/library';
import {
  hz,
  installClock,
  installMic,
  installMidi,
  micPlay,
  midiSend,
  midiSendTimed,
  openFresh,
  playSession,
  storedEvents,
  travelDays,
} from './helpers';

const FIRST_SESSION = [
  'reading.treble.60',
  'keys.treble.60',
  'reading.treble.62',
  'keys.treble.62',
  'reading.treble.64',
  'keys.treble.64',
  'song.stepping-stones.notes.1-2',
];

async function practise(page: Page, skill: string, answer: () => Promise<void>): Promise<void> {
  await page.goto(`./#/practise/${skill}`);
  await expect(page.getByTestId('drill')).toBeVisible();
  const tryIt = page.getByTestId('try-it');
  if (await tryIt.isVisible().catch(() => false)) await tryIt.click();
  await answer();
  await page.getByTestId('next').click();
  await expect(page.getByTestId('practise-result')).toBeVisible();
}

test('a new learner completes a first session with the on-screen keys', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openFresh(page);
  await expect(page.getByTestId('due-line')).toContainText('Your first session: 3 notes');
  await expect(page.getByTestId('due-line')).toContainText('Stepping Stones');
  await page.getByTestId('start-session').click();

  // One deliberate miss, on finding D the first time.
  const shown = await playSession(page, {
    miss: (skill, _drill, seen) => skill === 'keys.treble.62' && seen === 0,
  });
  expect(shown.filter((s) => s.label === 'New').map((s) => s.skill)).toEqual(FIRST_SESSION);
  // The lesson is longer than a session has room for: its first steps today, and no question yet.
  expect(shown[1]).toEqual({
    skill: 'theory.staff',
    drill: 'why',
    label: 'Why it works',
    wrong: false,
    asked: false,
  });
  const staff = lessonById('staff')!;
  const part = nextPart(staff, 0);
  expect(part.ends).toBe(false);
  // The missed note comes back inside the session, and the session ends on a success.
  expect(shown.filter((s) => s.skill === 'keys.treble.62').length).toBeGreaterThanOrEqual(2);
  expect(shown[shown.length - 1]!.wrong).toBe(false);

  await expect(page.getByTestId('summary-new')).toContainText('Read C4 on the treble staff');
  await expect(page.getByTestId('summary-new')).toContainText(
    'Play bars 1 to 2 of Stepping Stones',
  );
  await expect(page.getByTestId('summary-new')).not.toContainText(staff.title);
  await expect(page.getByTestId('summary-read')).toHaveText(
    `Read: ${staff.title}, ${part.to} of its ${staff.steps.length} steps. It goes on from there next time.`,
  );
  await expect(page.getByTestId('summary-next')).toContainText('tomorrow');
  await page.getByTestId('summary-home').click();
  await expect(page.getByTestId('week-line')).toContainText('1 session this week');

  // Every try is in the log with its skill.
  const events = await storedEvents(page);
  const attempts = events.filter((e) => e.type === 'attempt');
  expect(attempts.length).toBe(shown.filter((s) => s.asked).length);
  expect(
    attempts.every(
      (a) => typeof a.data.skill === 'string' && /^\d{4}-\d\d-\d\d$/.test(String(a.data.day)),
    ),
  ).toBe(true);
  const miss = attempts.find((a) => a.data.skill === 'keys.treble.62' && a.data.correct === false)!;
  expect(miss.data).toMatchObject({ expected: 'D4', got: 'C4', grade: 1, drill: 'find-note' });
  expect(events.filter((e) => e.type === 'session').map((e) => e.data.newSkills)).toEqual([7]);
  // How far the reading came is written down step by step.
  expect(events.filter((e) => e.type === 'lesson').map((e) => e.data)).toEqual(
    Array.from({ length: part.to }, (_, i) => ({ lesson: 'staff', step: i + 1 })),
  );
  expect(errors).toEqual([]);
});

test("tomorrow, yesterday's notes come back first, then something new", async ({ page }) => {
  // Three sessions, and from the second one on they hold rhythm drills that run in real time.
  test.setTimeout(300_000);
  await installClock(page);
  await openFresh(page);
  await page.getByTestId('start-session').click();
  await playSession(page);
  await page.getByTestId('summary-home').click();
  // Later the same day nothing is due: only today's first try counts as the review.
  await expect(page.getByTestId('due-line')).not.toContainText('to bring back');

  await travelDays(page, 1);
  // The lesson begun yesterday is not among them: nothing has been asked about it yet.
  await expect(page.getByTestId('due-line')).toContainText(
    '7 things to bring back, then something new',
  );
  await page.getByTestId('start-session').click();
  const shown = await playSession(page);
  const isReview = (s: { label: string }) => s.label === 'Warm-up' || s.label === 'Bringing back';
  const reviews = shown.filter(isReview);
  // The reviews are one unbroken block at the start (two easy ones to warm up), and nothing new interrupts them.
  expect(shown.slice(0, reviews.length).every(isReview)).toBe(true);
  expect(shown.slice(0, 2).every((s) => s.label === 'Warm-up')).toBe(true);
  expect(reviews.map((s) => s.skill).sort()).toEqual([...FIRST_SESSION].sort());
  // Then the next two bars, the notes they need, and the lesson from where it was left.
  const isLesson = (s: { label: string }) => s.label === 'Why it works';
  const fresh = [...new Set(shown.filter((s) => s.label === 'New').map((s) => s.skill))];
  expect(fresh).toContain('song.stepping-stones.notes.3-4');
  expect(shown.filter(isLesson).map((s) => s.skill)).toEqual(['theory.staff']);
  const staff = lessonById('staff')!;
  const [first, second] = [nextPart(staff, 0), nextPart(staff, nextPart(staff, 0).to)];
  const stepsRead = async () =>
    (await storedEvents(page)).filter((e) => e.type === 'lesson').map((e) => e.data.step);
  expect(await stepsRead()).toEqual(Array.from({ length: second.to }, (_, i) => i + 1));
  expect(second.to).toBeGreaterThan(first.to);
  if (shown.find(isLesson)!.asked) fresh.push('theory.staff');
  // Time starts here too, with the smallest thing: one tap on every click.
  expect(fresh).toContain('rhythm.pulse');
  expect(shown.find((s) => s.skill === 'rhythm.pulse')).toMatchObject({
    drill: 'tap-rhythm',
    label: 'New',
  });
  // A new short drill gets a second go in the same session.
  expect(shown.filter((s) => s.skill === 'rhythm.pulse').map((s) => s.label)).toEqual([
    'New',
    'Once more',
  ]);
  // No timed passage yet: tapping has not come back right on a later day.
  expect(shown.some((s) => s.drill === 'play-time')).toBe(false);
  await expect(page.getByTestId('summary-reviews')).toContainText('7 of 7 right');

  // Spaced further out. What was new on day 1 is due on day 2; what came back
  // right on day 1 waits until day 3.
  await page.getByTestId('summary-home').click();
  await travelDays(page, 2);
  await expect(page.getByTestId('due-line')).toContainText(`${fresh.length} things to bring back`);
  const dayTwo = await storedEvents(page);
  await travelDays(page, 3);
  await expect(page.getByTestId('due-line')).toContainText('to bring back');
  await page.getByTestId('start-session').click();
  const dayThree = await playSession(page);
  const back = dayThree.filter(isReview).map((s) => s.skill);
  for (const skill of [...FIRST_SESSION, ...fresh]) expect(back).toContain(skill);
  // By now the lesson has been read to its end and its question asked.
  expect(dayThree.filter(isLesson)).toHaveLength(1);
  expect((await stepsRead()).slice(0, staff.steps.length)).toEqual(
    staff.steps.map((_, i) => i + 1),
  );
  // The tapping came back right, so the tune's first bars now arrive with the click.
  expect(dayThree.find((s) => s.drill === 'play-time')).toMatchObject({
    skill: 'song.stepping-stones.time.1-2',
    label: 'New',
  });
  expect(dayThree.findIndex((s) => s.drill === 'play-time')).toBeGreaterThan(
    dayThree.findIndex((s) => s.skill === 'rhythm.pulse'),
  );
  // Looking at the calendar moved nothing: the log only grew by the day-3 session.
  expect((await storedEvents(page)).slice(0, dayTwo.length)).toEqual(dayTwo);
});

test('wait mode moves on only for the right note and logs the wrong ones', async ({ page }) => {
  await page.goto('./#/practise/song.stepping-stones.notes.1-2');
  const drill = page.getByTestId('drill-wait-chunk');
  await expect(drill).toHaveAttribute('data-total', '6');
  await expect(drill).toHaveAttribute('data-index', '0');
  await expect(page.locator('.notation .n-current').first()).toBeVisible();
  await expect(page.locator('.notation .n-dim').first()).toBeVisible();

  await page.getByTestId('key-64').click(); // E, but the first note is C
  await expect(page.getByTestId('slip')).toHaveText('That was E4, not C4.');
  await expect(drill).toHaveAttribute('data-index', '0');
  await page.getByTestId('key-60').click();
  await expect(drill).toHaveAttribute('data-index', '1');
  await expect(page.getByTestId('slip')).toHaveCount(0);
  // The computer keyboard plays too: S is D, D is E.
  await page.keyboard.press('s');
  await expect(drill).toHaveAttribute('data-index', '2');
  await page.keyboard.press('d');
  await expect(drill).toHaveAttribute('data-index', '3');
  // The repeated E needs its own press.
  await page.keyboard.press('d');
  await expect(drill).toHaveAttribute('data-index', '4');
  await page.keyboard.press('s');
  await page.keyboard.press('a');
  await expect(page.getByTestId('outcome')).toContainText('6 notes with 1 wrong key');
  await page.getByTestId('next').click();
  await expect(page.getByTestId('practise-result')).toContainText('Not yet');

  const attempts = (await storedEvents(page)).filter((e) => e.type === 'attempt');
  expect(attempts.length).toBe(2);
  expect(attempts[0]!.data).toMatchObject({
    skill: 'song.stepping-stones.notes.1-2',
    correct: false,
    wrong: 1,
    total: 6,
    expected: 'C4',
    got: 'E4',
    drill: 'wait-chunk',
  });
  expect(attempts[1]!.data).toMatchObject({
    skill: 'keys.treble.60',
    correct: false,
    practice: true,
    expected: 'C4',
    got: 'E4',
  });

  // A clean run passes.
  await page.getByTestId('again').click();
  for (const key of ['a', 's', 'd', 'd', 's', 'a']) await page.keyboard.press(key);
  await expect(page.getByTestId('outcome')).toContainText('All 6 notes, none wrong');
});

test('the practice record survives a reload', async ({ page }) => {
  await practise(page, 'reading.treble.60', () => page.getByTestId('answer-C').click());
  await practise(page, 'reading.treble.62', () => page.getByTestId('answer-E').click());
  const before = await storedEvents(page);
  expect(before.length).toBe(2);
  await page.reload();
  await page.goto('./');
  await expect(page.getByTestId('due-line')).not.toContainText('Your first session');
  expect(await storedEvents(page)).toEqual(before);
  await page.goto('./#/settings/record');
  await expect(page.getByTestId('log-count')).toContainText('2');
});

test('export, wipe and import bring the record back', async ({ page }) => {
  await practise(page, 'reading.treble.60', () => page.getByTestId('answer-C').click());
  await practise(page, 'keys.treble.60', () => page.getByTestId('key-60').click());
  const before = await storedEvents(page);
  await page.goto('./#/settings/record');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export').click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^reprise-backup-\d{4}-\d\d-\d\d\.json$/);
  const file = await download.path();

  await page.getByTestId('wipe').click();
  await page.getByTestId('confirm-wipe').click();
  await expect(page.getByTestId('log-count')).toContainText('0');
  expect(await storedEvents(page)).toEqual([]);
  await page.goto('./');
  await expect(page.getByTestId('due-line')).toContainText('Your first session');

  await page.goto('./#/settings/record');
  await page.getByTestId('backup-file').setInputFiles(file);
  await expect(page.getByTestId('backup-message')).toContainText('2 new log entries added');
  expect(await storedEvents(page)).toEqual(before);
  await page.goto('./');
  await expect(page.getByTestId('due-line')).not.toContainText('Your first session');

  // A file that is not a backup is refused and changes nothing.
  await page.goto('./#/settings/record');
  const bad = test.info().outputPath('not-a-backup.json');
  writeFileSync(bad, JSON.stringify({ hello: 'world' }));
  await page.getByTestId('backup-file').setInputFiles(bad);
  await expect(page.getByTestId('backup-message')).toHaveClass(/bad/);
  expect((await storedEvents(page)).length).toBe(2);
});

test("a second device's file merges in with no duplicates", async ({ browser }) => {
  const laptop = await (await browser.newContext()).newPage();
  const phone = await (await browser.newContext()).newPage();
  const base = test.info().project.use.baseURL!;
  await laptop.goto(base);
  await phone.goto(base);
  const go = (page: Page, skill: string, answer: () => Promise<void>) =>
    practise(page, skill, answer);
  await go(laptop, 'reading.treble.60', () => laptop.getByTestId('answer-C').click());
  await go(laptop, 'reading.treble.62', () => laptop.getByTestId('answer-D').click());
  await go(phone, 'reading.treble.64', () => phone.getByTestId('answer-E').click());

  await laptop.goto(`${base}#/settings/record`);
  const [download] = await Promise.all([
    laptop.waitForEvent('download'),
    laptop.getByTestId('export').click(),
  ]);
  const file = await download.path();

  await phone.goto(`${base}#/settings/record`);
  await phone.getByTestId('backup-file').setInputFiles(file);
  await expect(phone.getByTestId('backup-message')).toContainText(
    '2 new log entries added, 0 were already here',
  );
  await expect(phone.getByTestId('log-count')).toContainText('3');
  // The same file again adds nothing.
  await phone.getByTestId('backup-file').setInputFiles(file);
  await expect(phone.getByTestId('backup-message')).toContainText(
    '0 new log entries added, 2 were already here',
  );
  const merged = await storedEvents(phone);
  expect(merged.length).toBe(3);
  expect(new Set(merged.map((e) => e.id)).size).toBe(3);
  expect(new Set(merged.map((e) => e.deviceId)).size).toBe(2);
  expect(merged.map((e) => e.data.skill).sort()).toEqual([
    'reading.treble.60',
    'reading.treble.62',
    'reading.treble.64',
  ]);
  // The phone's model now knows what was practised on the laptop.
  await phone.goto(`${base}#/practise/reading.treble.60`);
  await expect(phone.getByTestId('drill')).toBeVisible();
  await expect(phone.getByTestId('teach')).toHaveCount(0); // not new any more
});

test('a keyboard on channel 1 is followed; its backing band on channels 2, 3 and 10 is ignored', async ({
  page,
}) => {
  await installMidi(page);
  await page.goto('./#/setup');
  await page.getByTestId('midi-start').click();
  await expect(page.getByTestId('midi-inputs')).toContainText('Test Keyboard');
  await expect(page.getByTestId('midi-last')).toContainText('No key has arrived yet');
  // Timing bytes prove the cable works but are not notes.
  await midiSend(page, [0xfe]);
  await midiSend(page, [0xf8]);
  await expect(page.getByTestId('midi-extra')).toContainText('Timing signals seen: 2');
  await expect(page.getByTestId('midi-last')).toContainText('No key has arrived yet');
  await midiSend(page, [0x99, 36, 110]); // a drum on channel 10
  await expect(page.getByTestId('midi-last')).toContainText('Channel 10');
  await expect(page.getByTestId('midi-extra')).toContainText(
    'Notes on other channels (ignored): 1',
  );
  await expect(page.getByTestId('heard')).toContainText('Nothing played yet');
  await midiSend(page, [0x90, 60, 100]);
  await expect(page.getByTestId('midi-last')).toHaveText(
    'Last message: Channel 1, note C4 (60), velocity 100',
  );
  await expect(page.getByTestId('heard')).toContainText('Heard C4 from the cable');

  // The same in wait mode: the first note of the passage is C4 (60).
  await page.goto('./#/practise/song.stepping-stones.notes.1-2');
  const drill = page.getByTestId('drill-wait-chunk');
  await expect(drill).toHaveAttribute('data-index', '0');
  for (const status of [0x91, 0x92, 0x99]) await midiSend(page, [status, 60, 100]);
  await midiSend(page, [0x91, 67, 100]);
  await page.waitForTimeout(200);
  await expect(drill).toHaveAttribute('data-index', '0');
  await expect(page.getByTestId('slip')).toHaveCount(0);
  await midiSend(page, [0x90, 60, 0]); // a release is not a press
  await page.waitForTimeout(100);
  await expect(drill).toHaveAttribute('data-index', '0');
  // The right key with a harmony note 10 ms behind it, as a keyboard's duet effect sends them: one step, no slip.
  await midiSendTimed(page, [
    { bytes: [0x90, 60, 90], at: 0 },
    { bytes: [0x90, 64, 80], at: 10 },
  ]);
  await expect(drill).toHaveAttribute('data-index', '1');
  await page.waitForTimeout(150);
  await expect(page.getByTestId('slip')).toHaveCount(0);
  // A wrong key on its own is named, after the short wait that forgives chords.
  await midiSend(page, [0x90, 65, 90]);
  await expect(page.getByTestId('slip')).toHaveText('That was F4, not D4.');
  // A harmony note arriving 10 ms before the right one is forgiven too.
  await page.waitForTimeout(150);
  await midiSendTimed(page, [
    { bytes: [0x90, 69, 90], at: 0 },
    { bytes: [0x90, 62, 90], at: 10 },
  ]);
  await expect(drill).toHaveAttribute('data-index', '2');
  await expect(page.getByTestId('slip')).toHaveCount(0);
  // Finish the passage: E E D C. Exactly one wrong key was counted.
  for (const midi of [64, 64, 62, 60]) {
    await page.waitForTimeout(80);
    await midiSend(page, [0x90, midi, 90]);
    await midiSend(page, [0x80, midi, 0]);
  }
  await expect(page.getByTestId('outcome')).toContainText('6 notes with 1 wrong key');
  await page.getByTestId('next').click();
  await expect(page.getByTestId('practise-result')).toBeVisible();
  const events = await storedEvents(page);
  expect(events.filter((e) => e.type === 'setup').length).toBeGreaterThan(0);
  expect(events.find((e) => e.type === 'attempt')!.data).toMatchObject({
    wrong: 1,
    total: 6,
    source: 'midi',
    expected: 'D4',
    got: 'F4',
  });
});

test('the Set-up check reads a 261.63 Hz tone as C4 within 10 cents', async ({ page }) => {
  await installMic(page);
  await page.goto('./#/setup');
  await expect(page.getByTestId('mic-state')).toContainText('Not switched on');
  await page.getByTestId('mic-start').click();
  await expect(page.getByTestId('mic-state')).toHaveText('Listening.');
  await expect(page.getByTestId('mic-note')).toContainText('Play or sing one steady note');
  await micPlay(page, [{ hz: 261.63, at: 0, dur: 4 }]);
  const note = page.getByTestId('mic-note');
  await expect(note).toHaveAttribute('data-midi', '60');
  await expect(note).toContainText('C4');
  const cents = Number(await note.getAttribute('data-cents'));
  expect(Math.abs(cents)).toBeLessThan(10);
  await expect(page.getByTestId('heard')).toContainText('Heard C4 from the microphone');
  const level = Number(await page.getByTestId('mic-level').getAttribute('data-level'));
  expect(level).toBeGreaterThan(0.05);

  // A note 30 cents flat is reported as flat, not rounded away.
  await page.waitForTimeout(4200);
  await micPlay(page, [{ hz: hz(64) * 2 ** (-30 / 1200), at: 0, dur: 3 }]);
  await expect(note).toHaveAttribute('data-midi', '64');
  await expect(note).toContainText('flat');
  const flat = Number(await note.getAttribute('data-cents'));
  expect(flat).toBeGreaterThan(-38);
  expect(flat).toBeLessThan(-22);
});

test('the microphone follows a passage in wait mode, repeated notes included', async ({ page }) => {
  await installMic(page);
  await page.goto('./#/setup');
  await page.getByTestId('mic-start').click();
  await expect(page.getByTestId('mic-state')).toHaveText('Listening.');
  await page.goto('./#/practise/song.stepping-stones.notes.1-2');
  const drill = page.getByTestId('drill-wait-chunk');
  await expect(drill).toHaveAttribute('data-index', '0');
  // C D E E D C as struck notes that fade, like a piano voice.
  const tune = [60, 62, 64, 64, 62, 60];
  await micPlay(
    page,
    tune.map((m, i) => ({ hz: hz(m), at: i * 0.6, dur: 0.5, decay: true })),
  );
  await expect(page.getByTestId('outcome')).toContainText('All 6 notes, none wrong', {
    timeout: 15_000,
  });
  await page.getByTestId('next').click();
  await expect(page.getByTestId('practise-result')).toBeVisible();
  const attempt = (await storedEvents(page)).find((e) => e.type === 'attempt')!;
  expect(attempt.data).toMatchObject({ correct: true, grade: 3, source: 'mic' });
});

test("Chrome's own pretend microphone reaches the app through the real permission path", async ({
  page,
}) => {
  await page.goto('./#/setup');
  await page.getByTestId('mic-start').click();
  await expect(page.getByTestId('mic-state')).toHaveText('Listening.');
  // The pretend device gives a beep a fiftieth of a second long twice a second.
  // The level bar falls back slowly, so even that stays visible.
  await expect
    .poll(async () => Number(await page.getByTestId('mic-level').getAttribute('data-level')), {
      timeout: 15_000,
    })
    .toBeGreaterThan(0.2);
});

test('a private pack is brought in like any file, and its song becomes the session song', async ({
  page,
}) => {
  await page.goto('./#/songs');
  await expect(page.getByTestId('no-songs')).toBeVisible();
  await page.getByTestId('add-song').click();
  const pack = test.info().outputPath('pack.private.json');
  writeFileSync(
    pack,
    JSON.stringify({
      format: 'reprise-private-pack',
      version: 1,
      songs: [
        {
          id: 'test-tune',
          title: 'Test Tune',
          abc: 'X:1\nT:Test Tune\nM:4/4\nL:1/4\nK:C\nG A B c | c B A G | G2 B2 | c4 |]\n',
          source: 'made up for this test',
        },
        { title: 'Broken' },
      ],
      vinyl: [
        {
          record: 1,
          side: 'A',
          track: 1,
          title: 'First Pretend Track',
          writers: 'Nobody',
          artist: 'No One',
          label: 'liked',
          dagger: 'no',
        },
        {
          record: 1,
          side: 'A',
          track: 2,
          title: 'Second Pretend Track',
          writers: 'Nobody',
          artist: 'No One',
          label: 'unheard',
          dagger: 'yes',
        },
      ],
    }),
  );
  await page.getByTestId('song-file').setInputFiles(pack);
  await expect(page.getByTestId('import-message')).toContainText('Added 1 song and 2 tracks');
  await expect(page.getByTestId('import-message')).toContainText('skipped');
  await page.goto('./#/songs');
  await expect(page.getByTestId('song-test-tune')).toContainText('session song');

  await page.goto('./');
  await expect(page.getByTestId('due-line')).toContainText('Test Tune');
  await page.getByTestId('start-session').click();
  await expect(page.getByTestId('drill')).toHaveAttribute('data-skill', 'reading.treble.67');

  // The song page: notation, parts to practise, and removal.
  await page.goto('./#/song/test-tune');
  await expect(page.locator('.notation svg')).toBeVisible();
  await expect(page.getByTestId('practise-song.test-tune.notes.1-2')).toBeVisible();
  await page.getByTestId('play-song').click();
  await expect(page.locator('.notation .n-current').first()).toBeVisible();
  await page.getByTestId('play-song').click();
  await page.getByTestId('remove-song').click();
  await page.getByTestId('confirm-remove').click();
  await expect(page.getByTestId('no-songs')).toBeVisible();

  // Files that are not packs are refused with a reason; a plain ABC tune is accepted.
  await page.goto('./#/add');
  const wrong = test.info().outputPath('other.json');
  writeFileSync(wrong, JSON.stringify({ format: 'something-else' }));
  await page.getByTestId('song-file').setInputFiles(wrong);
  await expect(page.getByTestId('import-message')).toContainText('not a Reprise song pack');
  const abc = test.info().outputPath('plain.abc');
  writeFileSync(abc, 'X:1\nT:Plain Tune\nM:3/4\nL:1/4\nK:G\nG A B | d2 B | A3 |]\n');
  await page.getByTestId('song-file').setInputFiles(abc);
  await page.getByTestId('add-practise').click();
  await expect(page.getByTestId('song')).toContainText('Plain Tune');
  await page.goto('./#/songs');
  await expect(page.getByTestId('song-plain-tune')).toContainText('session song');
});

test('a song can be chosen for the sessions, and nothing is locked', async ({ page }) => {
  await page.goto('./#/song/five-finger-walk');
  await page.getByTestId('make-session-song').click();
  await expect(page.getByTestId('session-song')).toBeVisible();
  await page.goto('./');
  await expect(page.getByTestId('due-line')).toContainText('Five Finger Walk');
  // Any part can be started on day one, however far along the path it is.
  await page.goto('./#/practise/song.five-finger-walk.notes.9-12');
  await expect(page.getByTestId('drill-wait-chunk')).toBeVisible();
  await expect(page.getByTestId('listen')).toBeVisible();

  // The whole song, cold: no listening first, every note in playing order, one wrong key on the way.
  await page.goto('./#/practise/song.five-finger-walk.whole');
  await expect(page.getByTestId('drill')).toHaveAttribute('data-drill', 'whole-song');
  await expect(page.getByTestId('listen')).toHaveCount(0);
  const song = builtInSongs().find((s) => s.id === 'five-finger-walk')!;
  const order = performVoice(song.score, 0).map((p) => Math.round(p.note.midi));
  const drill = page.getByTestId('drill-wait-chunk');
  await expect(drill).toHaveAttribute('data-total', String(order.length));
  const stranger = order[0] === 71 ? 69 : 71;
  await page.getByTestId(`key-${stranger}`).click();
  for (const midi of order) await page.getByTestId(`key-${midi}`).click();
  await expect(page.getByTestId('outcome')).toContainText(`${order.length} notes with 1 wrong key`);
  await page.getByTestId('next').click();
  await expect(page.getByTestId('practise-result')).toContainText('Through');
  const attempts = (await storedEvents(page)).filter((e) => e.type === 'attempt');
  expect(attempts[0]!.data).toMatchObject({
    skill: 'song.five-finger-walk.whole',
    drill: 'whole-song',
    correct: true,
    grade: 2,
    wrong: 1,
    total: order.length,
  });
});

test('two misses in a row send the session looking for the gap underneath', async ({ page }) => {
  await openFresh(page);
  await page.getByTestId('start-session').click();
  const notes: { kind: string; text: string }[] = [];
  // Miss "find D" on its first two tries.
  const shown = await playSession(page, {
    miss: (skill, _drill, seen) => skill === 'keys.treble.62' && seen < 2,
    onDiagnosis: (kind, text) => notes.push({ kind, text }),
  });
  const gap = notes.find((n) => n.kind === 'gap')!;
  expect(gap.text).toContain('Two misses in a row');
  expect(gap.text).toContain('the key right next to D4');
  // After the second miss: what it rests on is checked, its lesson is shown, and it is tried again.
  const tries = shown.map((s, i) => ({ ...s, i })).filter((s) => s.skill === 'keys.treble.62');
  expect(tries.length).toBeGreaterThanOrEqual(3);
  const between = shown.slice(tries[1]!.i + 1, tries[2]!.i).map((s) => s.skill);
  expect(between).toEqual(['theory.keyboard', 'reading.treble.62']);
  expect(tries[2]!.wrong).toBe(false);
  expect(shown[shown.length - 1]!.wrong).toBe(false);
  // The belief fell with the misses and the note is not counted as known.
  const attempts = (await storedEvents(page)).filter(
    (e) => e.type === 'attempt' && e.data.skill === 'keys.treble.62',
  );
  expect(attempts.slice(0, 2).every((a) => a.data.correct === false)).toBe(true);
  // Only the first try of the day moved the schedule: the later ones are marked as practice.
  expect(attempts[0]!.data.practice).toBeUndefined();
  expect(attempts.slice(1).every((a) => a.data.practice === true)).toBe(true);
});

test('a key that goes wrong again and again is looked into once, and then left for another day', async ({
  page,
}) => {
  await openFresh(page);
  await page.getByTestId('start-session').click();
  const kinds: string[] = [];
  const shown = await playSession(page, {
    miss: (skill) => skill === 'keys.treble.62',
    onDiagnosis: (kind) => kinds.push(kind),
  });
  // Missed, missed again and looked into from underneath, missed a third time: then the session goes on without it.
  expect(shown.filter((s) => s.skill === 'keys.treble.62').map((s) => s.wrong)).toEqual([
    true,
    true,
    true,
  ]);
  expect(kinds.filter((kind) => kind === 'gap')).toHaveLength(1);
  expect(kinds.filter((kind) => kind === 'enough')).toHaveLength(1);
  expect(shown.at(-1)!.wrong).toBe(false);
});

test('"Stop here" ends a session early and keeps what was done', async ({ page }) => {
  await openFresh(page);
  await page.getByTestId('start-session').click();
  // Two drills, and between them a part of a lesson, which is read and not counted as a try.
  const shown = await playSession(page, { maxDrills: 3, stopAfter: true });
  expect(shown.map((s) => s.asked)).toEqual([true, false, true]);
  await page.getByTestId('stop-session').click();
  await expect(page.getByTestId('summary')).toContainText('2 drills');
  const events = await storedEvents(page);
  expect(events.filter((e) => e.type === 'attempt').length).toBe(2);
  expect(events.filter((e) => e.type === 'session')[0]!.data).toMatchObject({
    attempts: 2,
    right: 2,
  });
});

test('a try counts from the moment its result is shown, also for someone who stops while reading a miss', async ({
  page,
}) => {
  await openFresh(page);
  await page.getByTestId('start-session').click();
  await page.getByTestId('try-it').click();
  // The first drill asks for C. The answer is B, and nobody presses Next.
  await page.getByTestId('answer-B').click();
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'no');
  const attempts = async () => (await storedEvents(page)).filter((e) => e.type === 'attempt');
  await expect.poll(async () => (await attempts()).length).toBe(1);
  expect((await attempts())[0]!.data).toMatchObject({ skill: 'reading.treble.60', correct: false });
  await page.getByTestId('stop-session').click();
  await expect(page.getByTestId('summary')).toBeVisible();
  // It is written once, not again when the learner moves on, and the session's own entry counts it.
  await expect
    .poll(async () => (await storedEvents(page)).find((e) => e.type === 'session')?.data)
    .toMatchObject({ attempts: 1, right: 0 });
  expect((await attempts()).length).toBe(1);
});

test('after about 25 minutes in one sitting the app suggests stopping on a success, once', async ({
  page,
}) => {
  await openFresh(page);
  // Pretend this sitting began 26 minutes ago and its last try was half a minute ago.
  await page.evaluate(() => {
    const t = Date.now();
    sessionStorage.setItem(
      'reprise.run',
      JSON.stringify({ start: t - 26 * 60_000, last: t - 30_000 }),
    );
  });
  await page.getByTestId('start-session').click();
  await playSession(page, { maxDrills: 1, stopAfter: true });
  await expect(page.getByTestId('stop-suggestion')).toContainText('about 26 minutes');
  // It is advice, not a lock: carrying on works, and the advice is not repeated.
  await page.getByTestId('carry-on').click();
  await playSession(page, { maxDrills: 2, stopAfter: true });
  await expect(page.getByTestId('stop-suggestion')).toHaveCount(0);
  await expect(page.getByTestId('drill')).toBeVisible();
});

test('a short sitting gets no such suggestion', async ({ page }) => {
  await openFresh(page);
  await page.getByTestId('start-session').click();
  await playSession(page, { maxDrills: 2, stopAfter: true });
  await expect(page.getByTestId('stop-suggestion')).toHaveCount(0);
});

test('the page of limits opens and says how the app was tested', async ({ page }) => {
  await page.goto('./#/about');
  await expect(page.getByTestId('about')).toContainText('What it cannot see');
  await expect(page.getByTestId('about')).toContainText('simulated input');
  await expect(page.getByTestId('about-voice')).toContainText('It has not yet heard a person.');
  await expect(page.getByTestId('version')).toContainText('version');
});
