// Every part of the app: what it is called, in a word or three, and what is
// done there, in one line. The home page, the menu and the heads of the pages
// themselves take all of that from here, so a thing is called the same
// everywhere. A new page gets its door here in the version that brings it, or
// it is said below whose door it lies behind (tests/doors.test.ts looks).

import type { Route } from '../app/router';
import type { Area } from '../engine/skills/types';
import type { Tone } from '../ui/PageTop';
import { lessonById } from './lessons';

export interface Place {
  path: string;
  /** What it is called, on every door that leads to it and over the page itself. */
  name: string;
  /** What is done there. */
  says: string;
  /** The name in Farsi, which is read first. */
  farsi?: string;
  /** It has the whole width of its card. */
  isWide?: boolean;
}

export interface Section {
  id: string;
  /** What one wants to do. */
  name: string;
  says: string;
  tone: Exclude<Tone, 'main'>;
  places: readonly Place[];
}

/** So many free pieces are in the list that comes with the app, and so many hits (tests/doors.test.ts counts them). */
export const FREE_PIECES = 3616;
export const HITS = 742;

const PARTS = [
  {
    id: 'songs',
    name: 'Songs',
    says: 'Find a song and play it',
    tone: 'rust',
    places: [
      {
        path: 'bring',
        name: 'Your own music',
        says: 'Recordings cut into phrases, notes into lessons. They stay on this device.',
        isWide: true,
      },
      { path: 'songs', name: 'My songs', says: 'Yours, and a few short ones' },
      { path: 'hits', name: 'Hits with a band', says: 'Play the chords, a band joins in' },
      { path: 'beats', name: 'Beats', says: 'Four loops to play or sing over' },
      { path: 'write', name: 'Write a tune', says: 'Press the keys, see the notes' },
    ],
  },
  {
    id: 'play',
    name: 'Play',
    says: 'Keyboard, guitar or fingertips',
    tone: 'slate',
    places: [
      { path: 'guitar', name: 'Guitar', says: 'Tuner, first chords, strumming' },
      { path: 'freestyle', name: 'Freestyle', says: 'Your own part over a song' },
      { path: 'instruments', name: 'Instruments', says: 'A violin or a choir on your keys' },
      { path: 'time', name: 'Rhythm', says: 'Metronome, tapping, both hands' },
    ],
  },
  {
    id: 'sing',
    name: 'Sing',
    says: 'Your voice, drawn over the notes',
    tone: 'sage',
    places: [
      { path: 'voice', name: 'Your voice', says: 'Find your range, hold one note' },
      { path: 'line', name: 'Line by line', says: 'Speak a line, then sing it' },
      {
        path: 'avaz',
        name: 'Persian singing',
        farsi: 'آواز سنتی',
        says: 'Ten lessons, with real singers',
      },
      {
        path: 'bring/sing',
        name: 'Phrase by phrase',
        says: 'Your recording, cut into phrases',
      },
    ],
  },
  {
    id: 'listen',
    name: 'Listen',
    says: 'Train your ear, know your taste',
    tone: 'moss',
    places: [
      { path: 'ear', name: 'Ear games', says: 'Higher or lower? Major or minor?' },
      { path: 'listen', name: 'Judge a song', says: 'Do you like it? How fast is it?' },
      { path: 'taste', name: 'What you like', says: 'What your favourites share' },
      { path: 'recommend', name: 'What to hear next', says: 'By the writers of songs you like' },
    ],
  },
  {
    id: 'understand',
    name: 'Understand',
    says: 'Music from the ground up',
    tone: 'bronze',
    places: [
      { path: 'why', name: 'Lessons', says: 'What notes, keys and chords are' },
      { path: 'signs', name: 'Signs', says: 'What each sign on the page means' },
      { path: 'works', name: 'How a piece works', says: 'Follow three violins in “Spring”' },
      { path: 'chords', name: 'Chord patterns', says: 'Which chords follow each other' },
    ],
  },
  {
    id: 'progress',
    name: 'Your progress',
    says: 'What stays, and what is slipping',
    tone: 'umber',
    places: [
      { path: 'week', name: 'This week', says: 'Three sessions make a full one' },
      { path: 'stuck', name: 'What has stuck', says: 'What you know, and for how long' },
      { path: 'skills', name: 'The map', says: 'Everything there is to learn' },
    ],
  },
] as const satisfies readonly Section[];
export const SECTIONS: readonly Section[] = PARTS;

/** What is about the app itself and not about music. */
const APP = [
  { path: 'setup', name: 'Sound check', says: 'Does the app hear your keyboard and your voice?' },
  { path: 'settings', name: 'Settings', says: 'Look, sessions, sound, your record' },
  { path: 'about', name: 'About this app', says: 'What it can know, and what it cannot' },
] as const satisfies readonly Place[];
export const APP_PLACES: readonly Place[] = APP;
/** What is written over these three together. */
export const THE_APP = 'The app itself';

/** The search is no door of its own: its box stands on the home page and in the menu. */
export const FIND = {
  path: 'add',
  name: 'Find a song',
  says: 'Free pieces and hits',
} as const satisfies Place;

/** The address of whatever has a door. */
export type Door =
  | (typeof PARTS)[number]['places'][number]['path']
  | (typeof APP)[number]['path']
  | typeof FIND.path;

const EVERY: ReadonlyMap<string, Place> = new Map(
  [...SECTIONS.flatMap(({ places }) => places), ...APP_PLACES, FIND].map((one) => [one.path, one]),
);

export const placeAt = (path: string): Place | undefined => EVERY.get(path);
export const nameOf = (door: Door): string => EVERY.get(door)!.name;

/** The part of the app that a door stands in. The search belongs to the songs. */
export const sectionOf = (door: string): Section | undefined =>
  SECTIONS.find(({ places }) => places.some(({ path }) => path === door)) ??
  (door === FIND.path ? SECTIONS[0] : undefined);

/** The page on which the skills of an area are practised, where they have one. Notes and keys belong to all of the app. */
export const PAGE_OF: Readonly<Partial<Record<Area, Door>>> = {
  song: 'songs',
  rhythm: 'time',
  ear: 'ear',
  voice: 'voice',
  guitar: 'guitar',
  theory: 'why',
  signs: 'signs',
};

/** Behind which door the pages lie that have none of their own, by the first word of their address. */
export const BEHIND: Readonly<Record<string, Door>> = {
  song: 'songs',
  edit: 'songs',
  drums: 'songs',
  tracks: 'songs',
  walk: 'songs',
  beat: 'beats',
  draft: 'write',
  recording: 'bring',
  chart: 'hits',
  sheet: 'hits',
  licences: 'about',
};

/** The door that a page lies behind, or its own: the menu marks it, and the page wears the colour of its part. */
export function doorOf({ name, args: [first = ''] }: Route): string {
  // (The lessons on avaz are read from its own page.)
  if (name === 'why' && lessonById(first)?.farsi) return 'avaz';
  const whole = `${name}/${first}`;
  return EVERY.has(whole) ? whole : (BEHIND[name] ?? name);
}
