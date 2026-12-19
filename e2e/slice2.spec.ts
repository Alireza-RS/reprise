// Slice 2, the Listening lab. The plan's test: judge five of the unheard
// songs. Here the "record" is imaginary: the test presses Start, taps a
// beat at a known speed, waits the real fifteen seconds for each gut
// verdict, and gives a final verdict. The track list is a made-up pack; the
// real one stays on its owner's devices.

import { expect, test, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { installMic, micPlay, storedDocs, storedEvents, tapTimed } from './helpers';

const TRACKS = [
  {
    record: 7,
    side: 'B',
    track: 1,
    title: 'Pretend Song One',
    artist: 'The Nobodies',
    label: 'unheard',
  },
  {
    record: 7,
    side: 'B',
    track: 2,
    title: 'Pretend Song Two',
    artist: 'The Nobodies',
    label: 'unheard',
  },
  {
    record: 8,
    side: 'A',
    track: 1,
    title: 'Pretend Song Three',
    artist: 'A. Stranger',
    label: 'unheard',
  },
  {
    record: 8,
    side: 'A',
    track: 2,
    title: 'Pretend Song Four',
    artist: 'A. Stranger',
    label: 'unheard',
  },
  {
    record: 8,
    side: 'B',
    track: 1,
    title: 'Pretend Song Five',
    artist: 'Someone Else',
    label: 'unheard',
  },
  {
    record: 8,
    side: 'B',
    track: 2,
    title: 'Pretend Song Six',
    artist: 'Someone Else',
    label: 'unheard',
  },
  {
    record: 1,
    side: 'A',
    track: 1,
    title: 'Pretend Old Favourite',
    artist: 'The Nobodies',
    label: 'liked',
  },
  {
    record: 1,
    side: 'A',
    track: 2,
    title: 'Pretend Old Dislike',
    artist: 'The Nobodies',
    label: 'not_liked',
  },
];

async function addPack(page: Page): Promise<void> {
  const file = test.info().outputPath('pack.private.json');
  writeFileSync(
    file,
    JSON.stringify({
      format: 'reprise-private-pack',
      version: 1,
      songs: [],
      vinyl: TRACKS.map((t) => ({
        ...t,
        writers: 'Nobody',
        dagger: 'no',
        recordTitle: `Pretend Record ${t.record}`,
      })),
    }),
  );
  await page.goto('./#/songs');
  await page.getByTestId('song-file').setInputFiles(file);
  await expect(page.getByTestId('import-message')).toContainText('8 tracks for the listening lab');
}

/** Listens to one track from the list: waits for the gut prompt, answers, ends the song, gives the final verdict. */
async function judge(
  page: Page,
  key: string,
  gut: 'like' | 'not',
  sure: number,
  final: 'liked' | 'not',
): Promise<void> {
  await page.getByTestId(`track-${key}`).click();
  await page.getByTestId('listen-start').click();
  await expect(page.getByTestId('gut-prompt')).toHaveCount(0);
  await expect(page.getByTestId('gut-prompt')).toBeVisible({ timeout: 17_000 });
  await page.getByTestId(`gut-${gut}`).click();
  await page.getByTestId(`sure-${sure}`).click();
  await expect(page.getByTestId('gut-given')).toBeVisible();
  await page.getByTestId('song-ended').click();
  await page.getByTestId(`final-${final}`).click();
  await expect(page.getByTestId('listen-saved')).toBeVisible();
  await page.getByTestId('listen-back').click();
  await expect(page.getByTestId('listen')).toBeVisible();
}

test('with no record list the lab says what it needs and invents nothing', async ({ page }) => {
  await page.goto('./#/listen');
  await expect(page.getByTestId('no-vinyl')).toContainText('private file');
  await expect(page.getByTestId('no-verdicts')).toBeVisible();
  await expect(page.locator('[data-testid^=track-]')).toHaveCount(0);
  await expect(page.getByTestId('export-verdicts')).toHaveCount(0);
});

test('five unheard songs are judged at fifteen seconds and at the end', async ({ page }) => {
  test.setTimeout(170_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await addPack(page);
  await page.goto('./#/listen');
  // The six unheard songs wait, in the order of the box; the two already marked on paper are kept apart.
  await expect(page.locator('[data-testid=waiting-list] [data-testid^=track-]')).toHaveCount(6);
  await expect(page.locator('[data-testid=waiting-list] a').first()).toContainText(
    'Pretend Song One',
  );
  await expect(page.getByTestId('waiting-list')).not.toContainText('Pretend Old Favourite');

  // The first song, with every tool.
  await page.getByTestId('track-7B1').click();
  await expect(page.locator('h1')).toHaveText('Pretend Song One');
  await expect(page.getByTestId('tap-pad')).toHaveCount(0); // nothing to do before the song starts
  await page.getByTestId('listen-start').click();
  await expect(page.getByTestId('tap-count')).toHaveText('No taps yet.');
  // Three taps are not enough for a number.
  await tapTimed(page, 'tap-pad', 3, 500);
  await expect(page.getByTestId('tap-count')).toContainText('3 taps. Keep going.');
  await tapTimed(page, 'tap-pad', 9, 500);
  const bpm = Number(await page.getByTestId('tempo-bpm').getAttribute('data-bpm'));
  expect(bpm).toBeGreaterThan(117);
  expect(bpm).toBeLessThan(123);
  await expect(page.getByTestId('tempo-half')).toHaveText(String(Math.round(bpm / 2)));
  await expect(page.getByTestId('tempo-double')).toHaveText(String(Math.round(bpm * 2)));
  await expect(page.getByTestId('tempo-steady')).toContainText('even');
  // The verdict is not offered early.
  await expect(page.getByTestId('gut-prompt')).toHaveCount(0);
  const before = Number(await page.getByTestId('listen-clock').getAttribute('data-seconds'));
  expect(before).toBeLessThan(15);
  await page.getByTestId('voice-in').click();
  await expect(page.getByTestId('voice-at')).toContainText('The voice came in at 0:');
  await page.getByTestId('inst-strings').click();
  await page.getByTestId('inst-piano').click();
  // The resting note by trying keys, then its colour, then what a streaming app shows.
  await page.getByTestId('key-65').click();
  await page.getByTestId('key-69').click();
  await expect(page.getByTestId('tonic')).toHaveAttribute('data-pc', '9');
  await page.getByTestId('mode-minor').click();
  await expect(page.getByTestId('key-by-ear')).toContainText('A minor');
  await page.getByTestId('service-bpm').fill('240');
  await expect(page.getByTestId('service-tempo')).toHaveAttribute('data-relation', 'double');
  await page.getByTestId('service-key').fill('C');
  await expect(page.getByTestId('service-key-relation')).toHaveAttribute(
    'data-relation',
    'relative',
  );
  await expect(page.getByTestId('service-key-relation')).toContainText('same seven notes');
  await page.getByTestId('service-key').fill('something else');
  await expect(page.getByTestId('service-key-unread')).toBeVisible();
  await page.getByTestId('service-key').fill('Am');
  await expect(page.getByTestId('service-key-relation')).toHaveAttribute('data-relation', 'same');
  await page.getByTestId('listen-note').fill('slow, with a "big" ending');
  // Fifteen seconds in, the gut verdict is asked for, and it needs a sureness.
  await expect(page.getByTestId('gut-prompt')).toBeVisible({ timeout: 17_000 });
  await page.getByTestId('gut-like').click();
  await expect(page.getByTestId('gut-given')).toHaveCount(0);
  await page.getByTestId('sure-4').click();
  await expect(page.getByTestId('gut-given')).toContainText('like, sure');
  await expect(page.getByTestId('gut-prompt')).toHaveCount(0);
  await page.getByTestId('song-ended').click();
  await page.getByTestId('final-liked').click();
  await expect(page.getByTestId('listen-saved')).toContainText('The opening told you.');
  await page.getByTestId('listen-back').click();

  // It has left the waiting list. Opened again, its first verdict stands.
  await expect(page.locator('[data-testid=waiting-list] [data-testid^=track-]')).toHaveCount(5);
  await expect(page.getByTestId('judged-7B1')).toContainText(
    'At 15 seconds: like (sure). At the end: liked.',
  );
  await expect(page.getByTestId('judged-7B1')).toContainText('A minor by ear');
  await page.getByTestId('judged-7B1').click();
  await expect(page.getByTestId('heard-before')).toBeVisible();
  await page.goto('./#/listen');

  // Four more, verdicts only.
  await judge(page, '7B2', 'like', 2, 'not');
  await judge(page, '8A1', 'not', 5, 'not');
  await judge(page, '8A2', 'not', 1, 'liked');
  await judge(page, '8B1', 'like', 5, 'liked');

  await expect(page.getByTestId('summary-counts')).toHaveText(
    '5 songs judged, 3 liked. Your fifteen-second verdict matched your final one for 3 of 5.',
  );
  await expect(page.getByTestId('summary-sure')).toContainText(
    'When you were sure or certain: 3 of 3. When you were less sure: 0 of 2.',
  );
  await expect(page.getByTestId('summary-sure')).toContainText('counts, not rates');
  await expect(page.locator('[data-testid=waiting-list] [data-testid^=track-]')).toHaveCount(1);

  // The verdicts leave the app as a spreadsheet file.
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-verdicts').click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^reprise-verdicts-\d{4}-\d\d-\d\d\.csv$/);
  const lines = readFileSync(await download.path(), 'utf8')
    .trimEnd()
    .split('\r\n');
  expect(lines.length).toBe(6);
  expect(lines[0]).toContain('gut_verdict,sureness,gut_at_seconds,final_verdict');
  expect(lines[1]).toMatch(
    /^7B1,7,B,1,Pretend Song One,The Nobodies,1,[^,]+,like,4,1[5-9](\.\d)?,liked,/,
  );
  expect(lines[1]).toContain(',A,0,key,minor,strings; piano,');
  expect(lines[1]).toContain(',240,Am,"slow, with a ""big"" ending"');
  expect(lines[3]).toMatch(
    /^8A1,8,A,1,Pretend Song Three,A\. Stranger,1,[^,]+,not,5,[^,]+,not_liked,/,
  );

  // Stored on the device as documents, and not as practice attempts.
  const docs = await storedDocs(page, 'verdict');
  expect(docs.map((d) => d.id).sort()).toEqual(['7B1', '7B2', '8A1', '8A2', '8B1']);
  expect((await storedEvents(page)).filter((e) => e.type === 'attempt')).toEqual([]);
  expect(errors).toEqual([]);
});

test('a hummed note is read as the resting note, whatever its octave', async ({ page }) => {
  test.setTimeout(90_000);
  await installMic(page);
  await page.goto('./#/listen');
  await page.getByTestId('other-title').fill('Any Old Song / Live');
  await page.getByTestId('other-artist').fill('Somebody & Co');
  await page.getByTestId('other-start').click();
  await expect(page.locator('h1')).toHaveText('Any Old Song / Live');
  await page.getByTestId('listen-start').click();

  // A hum on the A below middle C, a little flat and with a slow wobble, after a short slide up to it.
  await page.getByTestId('hum-start').click();
  await expect(page.getByTestId('hum-start')).toContainText('Listening');
  await micPlay(page, [
    { hz: 196, at: 0.3, dur: 0.25, type: 'sawtooth', gain: 0.3 },
    { hz: 220 * 2 ** (-20 / 1200), at: 0.55, dur: 2.2, type: 'sawtooth', gain: 0.3, vibrato: 15 },
  ]);
  const tonic = page.getByTestId('tonic');
  await expect(tonic).toHaveAttribute('data-pc', '9', { timeout: 10_000 });
  await expect(tonic).toHaveAttribute('data-by', 'hum');
  await expect(tonic).toContainText('Resting note: A');
  await expect(tonic).toContainText('cents flat');
  await page.getByTestId('mode-major').click();
  await expect(page.getByTestId('key-by-ear')).toContainText('A major');
  await page.getByTestId('service-key').fill('F# minor');
  await expect(page.getByTestId('service-key-relation')).toHaveAttribute(
    'data-relation',
    'relative',
  );

  // Silence (once the test tone has died away): after eight seconds the lab says that it heard nothing, and keeps the earlier note.
  await page.waitForTimeout(2000);
  await page.getByTestId('hum-start').click();
  await expect(page.getByTestId('hum-failed')).toBeVisible({ timeout: 12_000 });
  await expect(tonic).toHaveAttribute('data-pc', '9');

  // Ending the song before fifteen seconds leaves no gut verdict, and the lab says what that means.
  await page.getByTestId('song-ended').click();
  await page.getByTestId('final-liked').click();
  await expect(page.getByTestId('listen-saved')).toContainText(
    'does not count towards the opening test',
  );
  await page.getByTestId('listen-back').click();
  await expect(page.getByTestId('no-verdicts')).toBeVisible();
  await expect(page.getByTestId('judged-list')).toContainText('No complete verdict yet.');
  const docs = await storedDocs(page, 'verdict');
  expect(docs.length).toBe(1);
  expect(docs[0]!.data).toMatchObject({
    title: 'Any Old Song / Live',
    artist: 'Somebody & Co',
    source: 'other',
  });
});

test('uneven tapping is called rough, and a pause starts a new count', async ({ page }) => {
  await page.goto('./#/listen/x-rough/Rough%20Song');
  await page.getByTestId('listen-start').click();
  const pad = page.getByTestId('tap-pad');
  for (const wait of [0, 300, 650, 380, 700, 340, 620]) {
    await page.waitForTimeout(wait);
    await pad.dispatchEvent('pointerdown');
  }
  await expect(page.getByTestId('tempo-steady')).toContainText('uneven');
  // The space bar taps too. After three seconds of nothing the count starts again.
  await page.waitForTimeout(3200);
  await page.keyboard.press(' ');
  await expect(page.getByTestId('tap-count')).toContainText('Keep going.');
  await page.getByTestId('tempo-reset').waitFor({ state: 'detached' });
});
