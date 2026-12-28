// The openings on which the lessons on avaz are built, as the tests have them:
// a made-up singer stands in for the real one, and sings for as long as the
// longest of them. No test asks the archive, and nothing of what it has is here.

import { expect, type Page } from '@playwright/test';
import { DARAMAD, solo } from '../tests/helpers/avaz';
import { RATE } from '../tests/helpers/voice';
import { joined, wavOf } from './records';
import { installWeb } from './web';

/** The last passage of any lesson ends before this, in seconds. */
const LONG = 135;
/** Those that the lessons take apart: Mahur, Shur, Segah and Dashti. (Of all others they play the first breath.) */
const TAKEN_APART = ['o:127122', 'o:127377', 'o:127131', 'o:127352'];

/** One of every so many samples is enough for a voice. */
const EVERY = 3;

function sung(): Buffer {
  const { sound, seconds } = solo(DARAMAD, { home: 57.2, singer: { breath: 0.2 } });
  const once = sound.filter((_, i) => i % EVERY === 0);
  return wavOf(joined(Array(Math.ceil(LONG / seconds)).fill(once)), RATE / EVERY);
}

/** Fetches the openings that the lessons take apart, the way a learner does: from the list on the page of avaz. */
export async function fetchOpenings(page: Page): Promise<void> {
  const file = sung();
  await installWeb(page, (url) => (TAKEN_APART.some((id) => url.includes(id)) ? file : 'silence'));
  for (const id of TAKEN_APART) {
    await page.goto('./#/avaz');
    const list = page.getByTestId('daramads');
    if (!(await list.evaluate((fold: HTMLDetailsElement) => fold.open)))
      await list.locator('summary').click();
    await page.getByTestId(`daramad-${id}`).click();
    await expect(page.getByTestId('map')).toBeVisible({ timeout: 60_000 });
  }
}
