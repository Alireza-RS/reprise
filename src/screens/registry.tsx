import type { ComponentType } from 'preact';
import { parse } from '../app/router';

/**
 * What a button that leads to a page says: a word or two. Where a part of the
 * app has a page that lists things and a page for each of them, both. Where
 * there are more kinds of pages, the rest of the address decides.
 */
type Called = string | readonly [list: string, one: string] | ((args: string[]) => string);

/** Screens added by later parts of the app, by the first word of their address. */
export const SCREENS: Record<string, ComponentType<{ args: string[] }>> = {};

/** The screens the app's frame always has, whatever parts have been added, and what each is called. */
const CALLED: Record<string, Called> = {
  '': 'Home',
  today: 'Today',
  week: 'This week',
  stuck: 'Memory',
  session: 'Session',
  look: 'Session',
  setup: 'Set-up check',
  songs: 'Songs',
  song: 'Song',
  practise: 'Practise',
  settings: 'Settings',
  roadmap: 'Roadmap',
  skills: ['What I know', 'Skill'],
  why: ['Lessons', 'Lesson'],
};

const CORE_SCREENS = Object.keys(CALLED);

/** The same on a page that is read in Farsi, for the pages from which one gets there. */
const IN_FARSI: Record<string, Called> = {
  '': 'صفحهٔ اول',
  session: 'تمرین',
  practise: 'تمرین',
  settings: 'تنظیمات',
  roadmap: 'نقشهٔ راه',
  voice: 'صدا',
  why: ['درس‌ها', 'درس'],
};

export function registerScreen(
  name: string,
  called: Called,
  component: ComponentType<{ args: string[] }>,
  inFarsi?: Called,
): void {
  SCREENS[name] = component;
  CALLED[name] = called;
  if (inFarsi) IN_FARSI[name] = inFarsi;
}

/** The name of a page, for a button that leads to it. */
export function nameOfPage(path: string, isFarsi = false): string {
  const { name, args } = parse(path);
  const called = isFarsi ? (IN_FARSI[name] ?? 'برگرد') : (CALLED[name] ?? 'Back');
  if (typeof called === 'function') return called(args);
  return typeof called === 'string' ? called : called[args.length > 0 ? 1 : 0];
}

/**
 * Whether an address leads to a screen that exists in this build. The app is
 * published while it is still being built, so a link to a part that is not
 * there yet is left out, or marked as not built, instead of leading nowhere.
 */
export function isBuilt(name: string): boolean {
  return CORE_SCREENS.includes(name) || name in SCREENS;
}
