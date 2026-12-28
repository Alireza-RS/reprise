// The "why" behind every skill, from first principles.
//
// Each lesson is data (see types.ts for its shape). The files hold them by
// subject; the order in which they are listed is set here, and each comes
// after the ones it builds on. tests/lessons.test.ts checks the shape of all
// of them and works out every number they quote.

import { AVAZ_LESSONS } from './avaz';
import { HARMONY_LESSONS } from './harmony';
import { INSTRUMENT_LESSONS } from './instruments';
import { MACHINE_LESSONS } from './machine';
import { NOTATION_LESSONS } from './notation';
import { PIECE_LESSONS } from './piece';
import { PITCH_LESSONS } from './pitch';
import { TIME_LESSONS } from './time';
import type { Lesson } from './types';

export { asShown } from './types';
export type { Guess, Lesson, LessonQuestion, LessonShown, LessonStep, Source } from './types';

export interface Chapter {
  id: string;
  title: string;
  /** What the chapter as a whole explains. */
  about: string;
  lessons: readonly Lesson[];
}

const ALL = new Map(
  [
    ...PITCH_LESSONS,
    ...NOTATION_LESSONS,
    ...TIME_LESSONS,
    ...HARMONY_LESSONS,
    ...INSTRUMENT_LESSONS,
    ...PIECE_LESSONS,
    ...AVAZ_LESSONS,
    ...MACHINE_LESSONS,
  ].map((lesson) => [lesson.id, lesson]),
);

const chapter = (id: string, title: string, about: string, ids: readonly string[]): Chapter => ({
  id,
  title,
  about,
  lessons: ids.map((name) => ALL.get(name)!),
});

export const CHAPTERS: readonly Chapter[] = [
  chapter(
    'pitch',
    'What a note is',
    'From shaken air to the twelve notes and the gaps between them.',
    ['sound', 'octave', 'semitone', 'interval', 'cents'],
  ),
  chapter('reading', 'Finding and reading notes', 'Why keys and lines are laid out as they are.', [
    'keyboard',
    'staff',
    'loudness',
  ]),
  chapter('time', 'Time', 'Beat, bar and rhythm, and how the app hears yours.', [
    'beat',
    'meter',
    'note-values',
    'tie',
    'two-hands',
    'swing',
    'latency',
    'flow',
    'strum',
  ]),
  chapter(
    'harmony',
    'Notes that belong together',
    'Scales, keys and chords, and why one note is home.',
    ['scale', 'key', 'mode', 'chord', 'transpose', 'degree'],
  ),
  chapter(
    'instruments',
    'Voice, colour and strings',
    'What makes a sound, and what gives it its character.',
    [
      'voice',
      'steady',
      'sung-start',
      'one-breath',
      'late',
      'between-keys',
      'tahrir',
      'brightness',
      'string',
      'tuning',
    ],
  ),
  chapter(
    'piece',
    'How a piece works',
    'What a piece does with its notes: several tunes at once, the sentences of a tune, and what comes back.',
    ['streams', 'following', 'counterpoint', 'sentences', 'returns'],
  ),
  chapter('app', 'How this app works', 'What it hears, what it guesses, and when it asks again.', [
    'onset',
    'key-estimate',
    'opening',
    'luck',
    'model',
    'gap',
    'spacing',
  ]),
];

/** Every lesson, each after the ones it builds on. */
export const LESSONS: readonly Lesson[] = CHAPTERS.flatMap((c) => c.lessons);

export function lessonById(id: string): Lesson | null {
  return ALL.get(id) ?? null;
}
