// The list of free pieces inside Obsidian. The plugin is built with one, and
// looks for a newer one where its code is kept when "Add a song" is opened,
// once a day at most. Here its questions go through Obsidian, which reads
// what a web page may not, and the list it fetches has to outlast Obsidian
// being closed.

import { readFileSync } from 'node:fs';
import {
  isForTheList,
  LATER,
  laterList,
  LIST_HOME,
  plenty,
  stampOf,
  withList,
  type Question,
} from '../e2e/web';
import { factsOf } from '../src/engine/songs/freshlist';
import { expect, test } from './obsidian';

const OWN = factsOf(readFileSync('src/content/catalogue.txt', 'utf8'));
const STAMP = `${LIST_HOME}/catalogue-1.stamp`;
const LIST = `${LIST_HOME}/catalogue-1.txt`;

/** So many pieces, however the computer writes its thousands. */
const counts = (pieces: number) =>
  new RegExp(`has ${String(pieces).replace(/(\d)(\d{3})$/, '$1\\D?$2')} free pieces`);

test('a newer list of free pieces is fetched when “Add a song” is opened, and stays the list after Obsidian was closed and no site answers', async ({
  obsidian,
}) => {
  let { page } = obsidian;
  const { web } = obsidian;
  const later = laterList();
  const questions: Question[] = [];
  const answers = withList(later, stampOf(later), plenty);
  web.answer = (url, question) => {
    if (isForTheList(url)) questions.push(question);
    return answers(url);
  };

  await obsidian.openApp();
  // Opening the app asks nobody: the look belongs to "Add a song".
  await page.waitForTimeout(2500);
  expect(web.asked).toEqual([]);

  await obsidian.show('add');
  const said = page.getByTestId('list-said');
  await expect(said).toHaveAttribute('data-found', 'newer');
  await expect(said.getByTestId('list-new')).toHaveText([
    'Lied von Niemand (N. Niemand)',
    'A Waltz That Nobody Wrote (N. Nobody)',
  ]);
  await expect(page.getByTestId('list-line')).toHaveAttribute('data-made', LATER);
  await expect(page.getByTestId('list-facts')).toHaveText(counts(OWN.pieces + 2));
  expect(web.asked).toEqual([STAMP, LIST]);
  // Two addresses are read, and nothing is sent with them.
  for (const { method, body, headers } of questions) {
    expect(method).toBe('GET');
    expect(body).toBe('');
    expect(headers.cookie).toBeUndefined();
    expect(headers.authorization).toBeUndefined();
  }

  // A piece of the new list is found and, inside Obsidian, fetched from a library that keeps its files from web pages.
  await said.getByTestId('list-new').nth(1).click();
  const first = page.locator('.find').first();
  await expect(first.getByTestId('look')).toHaveText('A Waltz That Nobody Wrote');
  await expect(first.locator('.find-notes svg')).toBeVisible();
  expect(web.asked.filter((url) => url.includes('NobodyN/waltz-nobody')).length).toBeGreaterThan(0);

  await obsidian.quit();
  web.answer = () => 'silence';
  const before = web.asked.length;
  page = await obsidian.start();
  await obsidian.icon.click();
  await obsidian.show('add');
  await expect(page.getByTestId('list-line')).toHaveAttribute('data-made', LATER);
  await expect(page.getByTestId('list-facts')).toHaveText(counts(OWN.pieces + 2));
  await page.getByTestId('which-song').fill('lied von niemand');
  await expect(page.getByTestId('results')).toHaveAttribute('data-for', 'lied von niemand');
  await expect(page.locator('.find').first().getByTestId('look')).toHaveText('Lied von Niemand');
  // It has looked today. Nobody is asked for the list again.
  await page.waitForTimeout(1500);
  expect(web.asked.slice(before).filter(isForTheList)).toEqual([]);
});

test('only the very list is taken: not a page that asks to sign in, not a list that was changed, and the plugin says so when it is asked', async ({
  obsidian,
}) => {
  const { page, web } = obsidian;
  const later = laterList();
  const forTheList = () => web.asked.filter(isForTheList);
  web.answer = (url) => (isForTheList(url) ? '<html>Sign in to this network first</html>' : 404);

  await obsidian.openApp();
  await obsidian.show('add');
  await expect.poll(forTheList).toEqual([STAMP]);
  // Unasked, it says nothing of it.
  await page.waitForTimeout(700);
  const said = page.getByTestId('list-said');
  await expect(said).toHaveCount(0);

  const button = page.getByTestId('list-look');
  await button.click();
  await expect(said).toHaveAttribute('data-found', 'no list');
  await expect(said).toHaveText('What came was not the list, so it stays as it is.');
  expect(forTheList()).toEqual([STAMP, STAMP]);

  // The line names the list, and one letter of the list is another.
  web.answer = withList(later.replace('Lied von Niemand', 'Lied von Niemanx'), stampOf(later));
  await button.click();
  await expect.poll(forTheList).toEqual([STAMP, STAMP, STAMP, LIST]);
  await expect(button).toBeEnabled();
  await expect(said).toHaveAttribute('data-found', 'no list');

  web.answer = () => 'silence';
  await button.click();
  await expect(said).toHaveAttribute('data-found', 'no answer');
  await expect(said).toHaveText('The list could not be reached, so it stays as it is.');
  await expect(page.getByTestId('list-line')).toHaveAttribute('data-made', OWN.made);
  await expect(page.getByTestId('list-facts')).toHaveText(counts(OWN.pieces));

  // What is looked for now is not found: the list on the device does not have it.
  await page.getByTestId('which-song').fill('lied von niemand');
  await expect(page.getByTestId('results')).toHaveAttribute('data-for', 'lied von niemand');
  await expect(page.locator('.find', { hasText: 'N. Niemand' })).toHaveCount(0);

  // The very list, at last. What was looked for is looked for again in it.
  web.answer = withList(later, stampOf(later), plenty);
  await button.click();
  await expect(said).toHaveAttribute('data-found', 'newer');
  await expect(page.getByTestId('list-line')).toHaveAttribute('data-made', LATER);
  await expect(page.locator('.find').first().getByTestId('look')).toHaveText('Lied von Niemand');
});
