// Music of the learner's own. A file is chosen, or dropped on whatever page is
// open. The app looks at it and asks what is to become of it. And any voice
// that sings alone, phrase by phrase, in English.

import { expect, test, type Page } from '@playwright/test';
import { DARAMAD, solo } from '../tests/helpers/avaz';
import { openFresh, storedDocs } from './helpers';
import { wavOf } from './records';
import { installRoom } from './room';

const sound = (name: string, buffer: Buffer) => ({ name, mimeType: 'audio/wav', buffer });
/** Five phrases, sung by nobody. */
const VOICE = sound('Blue Lamp.wav', wavOf(solo(DARAMAD, { home: 52 }).sound, 48_000));
/** So many minutes of nothing, as small as a file of that length can be. */
const quiet = (minutes: number) =>
  sound('Long.wav', wavOf(new Float32Array(minutes * 60 * 3000), 3000));

const choose = (page: Page, ...files: ReturnType<typeof sound>[]) =>
  page.getByTestId('song-file').setInputFiles(files);
const asked = (page: Page) => page.getByTestId('what-to-do');

/** Lets go of a file over the page that is open. Says whether the browser was kept from opening it itself. */
async function drop(page: Page, { name, buffer }: ReturnType<typeof sound>): Promise<boolean> {
  return page.evaluate(
    ([text, called]) => {
      const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([bytes], called, { type: 'audio/wav' }));
      const how = { dataTransfer, bubbles: true, cancelable: true };
      const main = document.querySelector('main')!;
      return ['dragover', 'drop']
        .map((type) => !main.dispatchEvent(new DragEvent(type, how)))
        .every(Boolean);
    },
    [buffer.toString('base64'), name] as const,
  );
}

test('of a recording the app asks what is to become of it, and a voice is then learned phrase by phrase, in English', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await installRoom(page);
  await openFresh(page);
  await page.getByTestId('door-bring').click();
  await expect(page.getByTestId('what-you-brought')).toHaveCount(0);
  await choose(page, VOICE);
  await expect(asked(page)).toBeFocused();
  await expect(asked(page).locator('h2')).toHaveText('What would you like to do with “Blue Lamp”?');
  await expect(asked(page).locator('.label')).toHaveText(/^A recording, 0:2\d$/);
  // Nothing has been kept yet.
  expect(await storedDocs(page, 'solo')).toEqual([]);

  await page.getByTestId('do-voice').click();
  await expect(page.getByTestId('solo')).toHaveAttribute('data-ready', 'yes', { timeout: 30_000 });
  await expect(page).toHaveURL(/#\/bring\/sing\/[^/]+$/);
  const its = new URL(page.url()).hash.slice(2);
  await expect(page.locator('h1')).toHaveText('Blue Lamp');
  await expect(page.locator('[data-testid^="phrase-"]')).toHaveCount(5);

  // The page, what is folded away on it, and a phrase, heard and sung: not a word of it is in Farsi.
  const isEnglish = async (what: string) => {
    expect(await page.locator('main').textContent(), what).not.toMatch(/[\u0600-\u06ff]/);
    await expect(page.locator('main :is([lang=fa], [dir=rtl])'), what).toHaveCount(0);
    await expect(page.locator('.menu-lists [aria-current=page]'), what) //
      .toHaveText('Phrase by phrase');
  };
  await isEnglish('the recording');
  await page.getByTestId('phrase-1').click();
  const attempt = page.getByTestId('solo-try');
  await expect(attempt).toBeVisible();
  await isEnglish('a phrase');
  await page.getByTestId('only-hear').click();
  await expect(attempt).toHaveAttribute('data-phase', 'playing');
  await isEnglish('a phrase that is heard');
  await expect(page.getByTestId('only-sing')).toBeVisible({ timeout: 20_000 });
  await isEnglish('a phrase that has been heard');
  await expect(page.getByTestId('page-back')).toHaveText('Blue Lamp');
  await page.getByTestId('page-back').click();
  await expect(page.getByTestId('solo')).toBeVisible();

  // It is there again behind both doors, and not among the singers of avaz.
  await page.goto('./#/bring');
  await expect(page.getByTestId(`own-${its}`)).toHaveText(/^Blue Lamp\s*A voice, .*5 phrases/);
  await page.goto('./#/bring/sing');
  await expect(page.getByTestId('a-voice')).toHaveAttribute('href', `#/${its}`);
  await page.goto('./#/avaz');
  await expect(page.getByTestId('solos')).toBeVisible();
  await expect(page.getByTestId('a-solo')).toHaveCount(0);
});

test('what a recording is too long for says so, and can still be used for the rest', async ({
  page,
}) => {
  await openFresh(page);
  await page.goto('./#/bring');
  await choose(page, quiet(13));
  await expect(asked(page).locator('.label')).toHaveText('A recording, 13:00');
  await expect(page.getByTestId('do-beat')).toBeDisabled();
  await expect(page.getByTestId('do-beat')).toContainText('up to 12 min');
  for (const id of ['voice', 'avaz', 'notes'])
    await expect(page.getByTestId(`do-${id}`)).toBeEnabled();
  await choose(page, quiet(31));
  await expect(asked(page).locator('.label')).toHaveText('A recording, 31:00');
  await expect(page.getByTestId('do-notes')).toBeDisabled();
  await expect(page.getByTestId('do-notes')).toContainText('up to 30 min');
  await expect(page.getByTestId('do-voice')).toBeEnabled();
});

test('a file may be dropped on any page, and only in the middle of playing it is left alone', async ({
  page,
}) => {
  await openFresh(page);
  for (const path of ['', 'songs', 'why/octave', 'guitar']) {
    await page.goto(`./#/${path}`);
    await expect(page.locator('main[data-testid]:not([data-testid="loading"])')).toBeVisible();
    expect(await drop(page, VOICE), path).toBe(true);
    await expect(page, path).toHaveURL(/#\/bring$/);
    await expect(asked(page), path).toContainText('Blue Lamp');
  }
  await page.goto('./');
  await page.getByTestId('start-session').click();
  await expect(page.getByTestId('session')).toBeVisible();
  // The browser does not open it either, which would end the session.
  expect(await drop(page, VOICE)).toBe(true);
  await page.waitForTimeout(500);
  await expect(page.getByTestId('session')).toBeVisible();
  // It does not wait for the next visit to the page.
  await page.goto('./#/bring');
  await expect(page.getByTestId('choose-file')).toBeEnabled();
  await expect(asked(page)).toHaveCount(0);
});

test('several recordings at once are the instruments of one song, or come one at a time', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await openFresh(page);
  await page.goto('./#/bring');
  const { buffer } = VOICE;
  const two = ['Blue Lamp (Voice).wav', 'Blue Lamp (Echo).wav'].map((name) => sound(name, buffer));
  await choose(page, ...two);
  await expect(asked(page).locator('h2')).toHaveText('Are they the instruments of one song?');
  const picker = page.waitForEvent('filechooser');
  await page.getByTestId('one-by-one').click();
  await (await picker).setFiles(two[0]!);
  await expect(asked(page).locator('h2')).toContainText('What would you like to do with');
  await choose(page, ...two);
  await page.getByTestId('do-tracks').click();
  await expect(page.getByTestId('tracks')).toContainText('Blue Lamp', { timeout: 30_000 });
  await expect(page.locator('[data-testid="part-rows"] [aria-pressed]')).toHaveCount(2);
  // A recording and a page of notes are no song together.
  await page.goto('./#/bring');
  await choose(page, two[0]!, { ...sound('page.abc', Buffer.from('X:1\nK:C\nCDEF|')) });
  await expect(page.getByTestId('import-message')).toContainText('Choose one file at a time');
});

test('each thing one can have leads to where it is used', async ({ page }) => {
  await openFresh(page);
  for (const [way, there] of [
    ['way-voice', 'any-voice'],
    ['way-avaz', 'solos'],
    ['way-notes', 'recording'],
    ['way-write', 'editor'],
    ['way-chords', 'sheet'],
  ] as const) {
    await page.goto('./#/bring');
    await page.getByTestId(way).click();
    await expect(page.getByTestId(there), way).toBeVisible();
    // One step back is the page it came from.
    await page.getByTestId('page-back').click();
    await expect(page.getByTestId('bring'), way).toBeVisible();
  }
  for (const [way, areMany] of [
    ['way-file', true],
    ['way-beat', false],
    ['way-tracks', true],
  ] as const) {
    const picker = page.waitForEvent('filechooser');
    await page.getByTestId(way).click();
    expect((await picker).isMultiple(), way).toBe(areMany);
  }
});
