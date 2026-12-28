import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from '../src/app/router';
import {
  APP_PLACES,
  BEHIND,
  doorOf,
  FIND,
  FREE_PIECES,
  HITS,
  nameOf,
  placeAt,
  sectionOf,
  SECTIONS,
} from '../src/content/places';
import { readBook } from '../src/engine/charts/book';
import { readCatalogue } from '../src/engine/songs/pieces';

// Everything there is in the app has a door on the home page and in the menu, or lies behind one that
// says so. A part that nobody can find might as well not have been built.

const src = new URL('../src/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, src), 'utf8');
const doors = [...SECTIONS.flatMap(({ places }) => places), ...APP_PLACES];

/** The first words of the addresses that lead somewhere: the pages of the app itself, and those that its parts add. */
const pages = [
  ...[...read('app/start.tsx').matchAll(/case '([a-z]+)':/g)].map((match) => match[1]!),
  ...readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((path) => /\.tsx?$/.test(path) && !path.includes('registry'))
    .flatMap((path) => [...read(path).matchAll(/registerScreen\(\s*'([a-z]+)'/g)])
    .map((match) => match[1]!),
];

describe('the doors on the home page and in the menu', () => {
  it('lead to every page there is, and none leads nowhere', () => {
    expect(pages.length).toBeGreaterThan(35);
    // The session, what is in it, and what is practised by itself: the first card of the home page leads there.
    const first = ['today', 'session', 'look', 'practise'];
    const found = pages.filter((page) => !first.includes(page));
    expect(found.filter((page) => !placeAt(page) && !BEHIND[page])).toEqual([]);
    const paths = [...doors.map(({ path }) => path), FIND.path, ...Object.keys(BEHIND)];
    expect(paths.filter((path) => !pages.includes(path.split('/')[0]!))).toEqual([]);
    // What has a door of its own does not lie behind another one as well.
    expect(Object.keys(BEHIND).filter((page) => placeAt(page))).toEqual([]);
  });

  it('each have a name of their own, and a line that says what is behind them', () => {
    const names = [...doors, FIND].map(({ name }) => name);
    expect(new Set(names).size).toBe(names.length);
    for (const { path, name, says, isWide } of doors) {
      expect(name, path).toMatch(/^[A-Z].{3,19}$/);
      expect(says, path).toMatch(/^[A-Z]/);
      // On a card it stands on one line beside another door, or has the whole width of the card.
      if (sectionOf(path)) expect(says.length, path).toBeLessThanOrEqual(isWide ? 80 : 36);
    }
    const tones = SECTIONS.map(({ tone }) => tone);
    expect(new Set(tones).size).toBe(tones.length);
  });

  it('are known from every page that lies behind them', () => {
    const at = (path: string) => doorOf(parse(path));
    expect(['songs', 'song/waltz', 'edit/waltz', 'add', 'add/waltz'].map(at)).toEqual([
      ...['songs', 'songs', 'songs', 'add', 'add'],
    ]);
    // Two doors lead into the same part of the app: to one's own music, and to a voice in it.
    expect(['bring', 'bring/sing', 'bring/sing/made-1/2', 'recording'].map(at)).toEqual([
      ...['bring', 'bring/sing', 'bring/sing', 'bring'],
    ]);
    // A lesson lies behind the lessons, and one about avaz behind avaz.
    expect([at('why/staff'), at('avaz/made-1')]).toEqual(['why', 'avaz']);
    expect(sectionOf('bring/sing')!.name).toBe('Sing');
    expect(sectionOf(FIND.path)).toBe(SECTIONS[0]);
    expect(sectionOf('settings')).toBeUndefined();
  });

  it('say how many pieces and hits there are, and it is true', () => {
    expect(readCatalogue(read('content/catalogue.txt'))).toHaveLength(FREE_PIECES);
    expect(readBook(readFileSync('borrowed/billboard/charts.txt', 'utf8'))).toHaveLength(HITS);
  });

  it('are called by their names in the README too', () => {
    const readme = readFileSync('README.md', 'utf8');
    expect(doors.filter(({ name }) => !readme.includes(name))).toEqual([]);
    expect(readme).toContain(nameOf('add'));
  });
});
