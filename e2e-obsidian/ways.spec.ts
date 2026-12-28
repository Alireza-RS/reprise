// The ways out of a page inside Obsidian, where every tab has back and forward
// buttons of its own. The app's buttons and those have to agree.

import { expect, test } from './obsidian';

test('one step back, and straight home, go together with the back and forward buttons of the tab', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  const [home, back] = [page.getByTestId('page-home'), page.getByTestId('page-back')];
  const isAt = (name: string) => expect(page.getByTestId(name)).toBeVisible();
  await obsidian.openApp();
  await page.getByTestId('door-songs').click();
  await expect(back).toHaveCount(0);
  await expect(home).toHaveText('Home');
  await page.getByTestId('song-small-waltz').click();
  await expect(back).toHaveText('My songs');
  await page.locator('[data-testid^="practise-song.small-waltz.notes"]').first().click();
  await isAt('practise');
  await expect(back).toHaveText('Song');
  await back.click();
  await isAt('song');
  await back.click();
  await isAt('songs');
  // The steps were taken back and not made anew: the tab's own button goes on from here, and not into the song again.
  await obsidian.command('app:go-back');
  await isAt('home');
  for (const name of ['songs', 'song', 'practise']) {
    await obsidian.command('app:go-forward');
    await isAt(name);
  }
  await expect(back).toHaveText('Song');
  // Home in one press. From there the tab's button leads to where the learner was.
  await home.click();
  await isAt('home');
  await obsidian.command('app:go-back');
  await isAt('practise');
  await expect(back).toHaveText('Song');
});

test('a tab that Obsidian puts back when it starts still knows the way back, and a page that is gone back to is where it was left', async ({
  obsidian,
}) => {
  const { page } = obsidian;
  await obsidian.openApp();
  await page.getByTestId('door-why').click();
  const app = page.getByTestId('reprise-app');
  const scrolled = () => app.evaluate((el) => Math.round(el.scrollTop));
  await app.evaluate((el) => el.scrollTo(0, 500));
  const lesson = page.getByTestId('lesson-octave');
  await lesson.evaluate((el) => (el as HTMLElement).click());
  await expect(page.getByTestId('why-screen')).toBeVisible();
  await expect.poll(scrolled).toBe(0);
  await page.getByTestId('page-back').click();
  await expect(lesson).toBeAttached();
  await expect.poll(scrolled).toBe(500);

  // Obsidian writes down which tabs are open a moment after they have changed. Each page has to be
  // written down by itself, also when nothing else has happened since the last time.
  const noted = (path: string) =>
    expect
      .poll(() => obsidian.read('.obsidian/workspace.json'), { message: path })
      .toContain(`"path": "${path}"`);
  await noted('why');
  await page.waitForTimeout(1500);
  await lesson.evaluate((el) => (el as HTMLElement).click());
  await expect(page.getByTestId('why-screen')).toBeVisible();
  await noted('why/octave');
  await obsidian.quit();
  const again = await obsidian.start();
  await expect(again.getByTestId('why-screen')).toBeVisible();
  await expect(again.getByTestId('page-back')).toHaveText('Lessons');
  await again.getByTestId('page-back').click();
  await expect(again.getByTestId('lesson-octave')).toBeAttached();
  await again.getByTestId('page-home').click();
  await expect(again.getByTestId('home')).toBeVisible();
});
