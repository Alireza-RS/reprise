// Gaps and why inside Obsidian: the pictures are drawn in the tab's own tree,
// the map opens and closes there with the tab's buttons, and what was found
// lies in the owner's vault.

import { installMidi, perform, playSession, runMs, skillTimeline } from '../e2e/helpers';
import { expect, test } from './obsidian';

test('one note wrong on purpose is found out in a tab, stands on the map, and is written into the vault', async ({
  obsidian,
}) => {
  test.setTimeout(120_000);
  const { page } = obsidian;
  await obsidian.openApp();
  await page.getByTestId('start-session').click();
  const said: string[] = [];
  await playSession(page, {
    press: (midi) => (midi === 62 ? 64 : midi),
    onDiagnosis: async (kind) => {
      said.push(kind);
      if (kind !== 'found') return;
      await expect(page.getByTestId('diagnosis').locator('h2')).toHaveText(
        'What is missing: where D4 lies',
      );
      const picture = page.getByTestId('gap-picture');
      await expect(picture.getByTestId('key-62')).toHaveClass(/mark/);
      await expect(picture.getByTestId('key-64')).toHaveClass(/miss/);
      // Each marked by its own sign and colour, neither of them that of a plain key.
      const looks = await Promise.all(
        ['key-60', 'key-62', 'key-64'].map((key) =>
          picture
            .getByTestId(key)
            .evaluate((el) => [
              getComputedStyle(el, '::before').content,
              getComputedStyle(el).backgroundColor,
            ]),
        ),
      );
      expect(looks.map(([sign]) => sign)).toEqual(['none', '"●"', '"✗"']);
      expect(new Set(looks.map(([, colour]) => colour)).size).toBe(3);
    },
  });
  expect(said.slice(0, 3)).toEqual(['hint', 'again', 'found']);
  await expect(page.getByTestId('summary-found')).toContainText('where D4 lies');
  await expect
    .poll(() => obsidian.record()?.events.find((e) => e.type === 'gap')?.data)
    .toMatchObject({ skill: 'keys.treble.62', root: 'keys.treble.62', rule: 'one-note' });

  // The map, with the keyboard, and a field that opens over it.
  await page.getByTestId('summary-skills').click();
  const field = (id: string) => page.locator(`main [data-field="${id}"]`);
  const sheet = page.getByTestId('sheet-skill');
  await expect(field('keys.treble.62')).toHaveAttribute('data-mark', 'gap');
  await field('keys.treble.60').focus();
  await page.keyboard.press('ArrowRight');
  await expect(field('keys.treble.62')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(sheet).toContainText('Find D4 on the keys');
  await expect(page.getByTestId('field-gap')).toHaveAttribute('data-open', 'yes');
  // The chart follows the pointer inside the tab as well.
  const tries = page.getByTestId('belief-chart').locator('.try');
  const count = await tries.count();
  await tries.first().hover();
  await expect(page.getByTestId('belief-says')).toContainText(`Try 1 of ${count}`);
  // Escape closes what lies over the map. The tab's own buttons open and close it too.
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(page.getByTestId('skills')).toBeVisible();
  await obsidian.command('app:go-forward');
  await expect(sheet).toBeVisible();
  await page.getByTestId('rests-on').getByRole('link').first().click();
  await expect(sheet).toContainText('Read D4 on the treble staff');
  await obsidian.command('app:go-back');
  await expect(sheet).toContainText('Find D4 on the keys');
  await page.getByTestId('sheet-close').click();
  await expect(sheet).toHaveCount(0);
  await expect(field('keys.treble.62')).toBeVisible();
});

test('the whole song through the cable without stopping puts the flag up, and it is still up after a restart', async ({
  obsidian,
}) => {
  test.setTimeout(120_000);
  let { page } = obsidian;
  await installMidi(page, 'now');
  await obsidian.openApp();
  const THROUGH = 'song.morning-round.through';
  await obsidian.show('song/morning-round');
  await expect(page.getByTestId('quest-line')).toHaveAttribute('data-won', 'no');
  await page.getByTestId('quest-through').click();
  const drill = page.getByTestId('drill-play-through');
  const timeline = skillTimeline(THROUGH, Number(await drill.getAttribute('data-bpm')));
  await page.getByTestId('start-run').click();
  await perform(
    page,
    'drill-play-through',
    timeline.onsets.map((o) => ({ at: o.ms, kind: 'midi' as const, bytes: [0x90, o.midi!, 80] })),
  );
  await expect(page.getByTestId('outcome')).toHaveAttribute('data-right', 'yes', {
    timeout: runMs(timeline),
  });
  await expect(page.getByTestId('flag-up').locator('.field-flag.up')).toBeVisible();
  await page.getByTestId('next').click();
  await expect
    .poll(() => obsidian.record()?.events.filter((e) => e.data.skill === THROUGH).length)
    .toBe(1);
  await obsidian.closeTabs();
  await obsidian.quit();
  page = await obsidian.start();
  await obsidian.openApp();
  await obsidian.show('song/morning-round');
  await expect(page.getByTestId('quest-won')).toBeVisible();
  await expect(page.locator('[data-testid="song-stands"] .field-flag.up')).toHaveCount(1);
});
