// Made-up recordings for the tests of "A recording into notes": the app's own
// songs, played by a hand that is not quite even, as files that can be opened.

import { expect, type Locator, type Page } from '@playwright/test';
import type { Score } from '../src/engine/score/score';
import { played, type Played, type Playing } from '../tests/helpers/recordings';
import { wavOf } from './records';

export { played, type Played };

export const fileOf = (sound: Float32Array, name = 'Some tune.wav') => ({
  name,
  mimeType: 'audio/wav',
  buffer: wavOf(sound),
});

export const recording = (page: Page): Locator => page.getByTestId('recording');

/** Opens a recording on its page and waits until everything is heard. */
export async function openFile(
  page: Page,
  file: ReturnType<typeof fileOf>,
  patience = 40_000,
): Promise<void> {
  await page.getByTestId('recording-file').setInputFiles(file);
  await expect(recording(page)).toHaveAttribute('data-stage', 'done', { timeout: patience });
}

/** One of the app's own songs, or another one, played and opened. */
export async function openPlayed(
  page: Page,
  song: string | Score,
  how: Playing = {},
  name?: string,
): Promise<Played> {
  const one = played(song, how);
  await openFile(page, fileOf(one.sound, name));
  return one;
}

/** What the page says about it. */
export async function facts(page: Page) {
  const text = async (id: string) => (await page.getByTestId(id).textContent())!.trim();
  return {
    bpm: Number(await text('take-bpm')),
    meter: await text('take-meter'),
    key: await text('take-key'),
    right: await text('take-right'),
  };
}
