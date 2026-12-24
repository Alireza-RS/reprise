// The ways out of a page: straight to the home page, and one step back to
// where the learner came from. And the cards that lead away from the home page.

import { expect, test, type Page } from '@playwright/test';
import { LESSONS } from '../src/content/lessons';
import { answerDrill, openFresh } from './helpers';

/** The page that is shown, by its address. */
const at = (page: Page, path: string) => expect(page).toHaveURL(new RegExp(`#/${path}$`));

const home = (page: Page) => page.getByTestId('page-home');
const back = (page: Page) => page.getByTestId('page-back');

test('one step back leads to where the learner came from, and home is always one press away', async ({
  page,
}) => {
  await openFresh(page);
  // From the home page straight to a lesson: one step back is home, so there is one button and it says so.
  await page.getByTestId('why-card-link').click();
  await at(page, `why/${LESSONS[0]!.id}`);
  await expect(back(page)).toHaveCount(0);
  await expect(home(page)).toHaveText('Home');
  await home(page).click();
  await expect(page.getByTestId('home')).toBeVisible();

  // The same lesson from the list of lessons, and from the text of another one.
  await page.getByTestId('why-all').click();
  await expect(home(page)).toHaveText('Home');
  await page.getByTestId('lesson-octave').click();
  await expect(back(page)).toHaveText('Lessons');
  await expect(home(page)).toHaveText('');
  await expect(home(page)).toHaveAccessibleName('Home');
  // Both are links with an address, for a new tab or a screen reader.
  await expect(back(page)).toHaveAttribute('href', '#/why');
  await expect(home(page)).toHaveAttribute('href', '#/');
  // From there to a second lesson, and from that one to the first again, to look something up.
  await page.goto('./#/why/scale');
  await expect(back(page)).toHaveAttribute('href', '#/why/octave');
  await page.goto('./#/why/octave');
  await expect(back(page)).toHaveAttribute('href', '#/why/scale');
  await back(page).click();
  await at(page, 'why/scale');
  await back(page).click();
  await at(page, 'why/octave');
  await back(page).click();
  await at(page, 'why');

  // Four pages deep: a step at a time, each button naming the page it leads to.
  await home(page).click();
  await page.getByTestId('link-songs').click();
  await page.getByTestId('song-small-waltz').click();
  await expect(back(page)).toHaveText('Songs');
  await page.locator('[data-testid^="practise-song.small-waltz.notes"]').first().click();
  await expect(page.getByTestId('practise')).toBeVisible();
  const practise = page.url();
  await expect(back(page)).toHaveText('Song');
  await page.getByTestId('to-settings').click();
  await expect(back(page)).toHaveText('Practise');
  await back(page).click();
  expect(page.url()).toBe(practise);
  await back(page).click();
  await at(page, 'song/small-waltz');
  await back(page).click();
  await at(page, 'songs');
  await expect(back(page)).toHaveCount(0);
  // The browser's own button goes on from there: the pages that were left do not come back.
  await page.goBack();
  await expect(page.getByTestId('home')).toBeVisible();
  // Forward again, and it is all known again.
  await page.goForward();
  await page.goForward();
  await at(page, 'song/small-waltz');
  await expect(back(page)).toHaveText('Songs');
  await page.goForward();
  await expect(back(page)).toHaveText('Song');
  // The button that says "Back" when a task is over is the same step.
  await answerDrill(page, decodeURIComponent(page.url().split('/').at(-1)!), 'wait-chunk', false);
  await page.getByTestId('next').click();
  await page.getByTestId('practise-back').click();
  await at(page, 'song/small-waltz');
  await expect(back(page)).toHaveText('Songs');
  await page.goForward();
  await expect(back(page)).toHaveText('Song');
  // And home in one press from the deepest of them.
  await home(page).click();
  await expect(page.getByTestId('home')).toBeVisible();
});

test('a page opened by its address, or loaded again, still has a sensible step back', async ({
  page,
}) => {
  await page.goto('./#/song/small-waltz');
  await expect(back(page)).toHaveText('Songs');
  await back(page).click();
  await at(page, 'songs');
  await expect(home(page)).toHaveText('Home');

  await page.goto('./#/');
  await page.getByTestId('why-card-link').click();
  await expect(page.getByTestId('why-screen')).toBeVisible();
  await page.goto('./#/roadmap');
  await expect(page.getByTestId('roadmap')).toBeVisible();
  await page.goto('./#/about');
  await expect(page.getByTestId('about')).toBeVisible();
  await page.reload();
  await expect(back(page)).toHaveText('Roadmap');
  await back(page).click();
  await at(page, 'roadmap');
  await expect(back(page)).toHaveText('Lesson');
});

test('what opens over the home page is gone back to as well, and a session that is over is not', async ({
  page,
}) => {
  await openFresh(page);
  await page.getByTestId('today-card-link').click();
  await page.getByTestId('sheet-today').getByRole('link', { name: 'Set-up check' }).click();
  await at(page, 'setup');
  await expect(back(page)).toHaveText('Today');
  await back(page).click();
  await expect(page.getByTestId('sheet-today')).toBeVisible();
  await page.getByTestId('sheet-close').click();
  await expect(page.locator('.sheet')).toHaveCount(0);
  await expect(page.getByTestId('home')).toBeVisible();

  await page.getByTestId('start-session').click();
  await expect(page.getByTestId('session')).toBeVisible();
  await page.goto('./#/songs');
  await expect(back(page)).toHaveCount(0);
  await expect(home(page)).toHaveText('Home');
});

test('a page that is gone back to is where it was left, and a new one begins at its top', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await openFresh(page);
  await page.getByTestId('why-all').click();
  const lesson = page.getByTestId(`lesson-${LESSONS[20]!.id}`);
  await lesson.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const scrolled = () => page.evaluate(() => Math.round(window.scrollY));
  // Where the page is at the moment of the click. (The test's own click may scroll a little first.)
  await page.evaluate(() =>
    window.addEventListener('click', () => Object.assign(window, { leftAt: scrollY }), true),
  );
  await lesson.click();
  const before = await page.evaluate(() => (window as unknown as { leftAt: number }).leftAt);
  expect(before).toBeGreaterThan(600);
  await expect(page.getByTestId('why-screen')).toBeVisible();
  await expect.poll(scrolled).toBe(0);
  await back(page).click();
  await expect(lesson).toBeInViewport();
  await expect.poll(async () => Math.abs((await scrolled()) - before)).toBeLessThanOrEqual(2);
  // The browser's own button does the same.
  await lesson.evaluate((el) => (el as HTMLElement).click());
  await expect.poll(scrolled).toBe(0);
  await page.goBack();
  await expect.poll(async () => Math.abs((await scrolled()) - before)).toBeLessThanOrEqual(2);
  // Home begins at its top, where the thing to press is.
  await lesson.click();
  await home(page).click();
  await expect(page.getByTestId('home')).toBeVisible();
  await expect.poll(scrolled).toBe(0);
});

test('every card says without words that it can be pressed, and all of them say it the same way', async ({
  page,
}) => {
  await openFresh(page);
  const cards = page.locator('.board-card');
  await expect(cards).toHaveCount(10);
  for (const card of await cards.all()) {
    await expect(card.locator('.card-arrow')).toHaveCount(1);
    await expect(card.locator('.card-arrow')).toBeVisible();
    await expect(card).not.toContainText(/for detail|^open$/i);
    // The whole of it is one link, with the title for a name.
    const link = card.locator('h2 a');
    await expect(link).toHaveAccessibleName((await card.locator('h2').innerText()).trim());
    // The arrow stands in the corner, clear of the title however long that is.
    const [arrow, title] = [
      (await card.locator('.card-arrow').boundingBox())!,
      (await card.locator('h2').boundingBox())!,
    ];
    const box = (await card.boundingBox())!;
    expect(box.x + box.width - (arrow.x + arrow.width)).toBeLessThan(24);
    expect(arrow.y - box.y).toBeLessThan(24);
    const words = await link.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return Math.max(...[...range.getClientRects()].map((r) => r.right));
    });
    expect(arrow.y + arrow.height <= title.y || words <= arrow.x).toBe(true);
  }
});
