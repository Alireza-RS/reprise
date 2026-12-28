import type { ComponentType } from 'preact';
import { parse } from '../app/router';
import { nameOf, placeAt } from '../content/places';

/**
 * What a button that leads to a page says: a word or two. Where a part of the
 * app has a page that lists things and a page for each of them, both. Where
 * there are more kinds of pages, the rest of the address decides. A page that
 * has a door is called what stands on the door (content/places.ts).
 */
type Called = string | readonly [list: string, one: string] | ((args: string[]) => string);

/** Screens added by later parts of the app, by the first word of their address. */
export const SCREENS: Record<string, ComponentType<{ args: string[] }>> = {};

/** What a page is called that has no door, or more than one name. */
const CALLED: Record<string, Called> = {
  '': 'Home',
  today: 'Today',
  session: 'Session',
  look: 'Session',
  song: 'Song',
  practise: 'Practise',
  skills: [nameOf('skills'), 'Skill'],
  why: [nameOf('why'), 'Lesson'],
};

/** The same on a page that is read in Farsi, for the pages from which one gets there. */
const IN_FARSI: Record<string, Called> = {
  '': 'صفحه اول',
  session: 'تمرین',
  practise: 'تمرین',
  settings: 'تنظیمات',
  voice: 'صدا',
  why: ['درس‌ها', 'درس'],
};

export function registerScreen(
  name: string,
  component: ComponentType<{ args: string[] }>,
  called?: Called,
  inFarsi?: Called,
): void {
  SCREENS[name] = component;
  if (called) CALLED[name] = called;
  if (inFarsi) IN_FARSI[name] = inFarsi;
}

/** The name of a page, for a button that leads to it. */
export function nameOfPage(path: string, isFarsi = false): string {
  const { name, args } = parse(path);
  const called = isFarsi
    ? (IN_FARSI[name] ?? 'برگرد')
    : (CALLED[name] ?? placeAt(name)?.name ?? 'Back');
  if (typeof called === 'function') return called(args);
  return typeof called === 'string' ? called : called[args.length > 0 ? 1 : 0];
}
