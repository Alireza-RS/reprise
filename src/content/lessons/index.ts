// The "why" behind every skill, from first principles.
//
// Each lesson is data (see types.ts for its shape). The files hold them by
// subject; the order in which they are listed is set here, and each comes
// after the ones it builds on. tests/lessons.test.ts checks the shape of all
// of them and works out every number they quote.

import { TEXTS } from './all';
import { inEnglish } from './farsi';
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

/** The lessons on avaz, in the order in which they build on each other. */
const AVAZ = TEXTS.inFarsi.map(inEnglish);
const ALL = new Map([...TEXTS.inEnglish, ...AVAZ].map((lesson) => [lesson.id, lesson]));

const chapter = (id: string, title: string, about: string, ids: readonly string[]): Chapter => ({
  id,
  title,
  about,
  lessons: ids.map((name) => ALL.get(name)!),
});

export const CHAPTERS: readonly Chapter[] = [
  chapter(
    'app',
    'How this app works',
    'What a session does, why things come back, and what a wrong answer says.',
    ['start', 'spacing', 'gap'],
  ),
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
    'signs',
    'The signs around the notes',
    'What the dots, curves, waves and small words around the notes ask of whoever plays.',
    ['touch', 'slur', 'waiting', 'way', 'ornaments', 'accidentals', 'triplet'],
  ),
  chapter(
    'instruments',
    'Voice, colour and strings',
    'What makes a sound, and what gives it its character.',
    ['voice', 'steady', 'sung-start', 'one-breath', 'late', 'brightness', 'string', 'tuning'],
  ),
  chapter(
    'piece',
    'How a piece works',
    'What a piece does with its notes: several tunes at once, the sentences of a tune, and what comes back.',
    ['streams', 'following', 'counterpoint', 'sentences', 'returns'],
  ),
  chapter(
    'avaz',
    'Avaz, the singing of Iran',
    'From one note to a whole avaz: how to listen to it, and how to sing its first phrases.',
    AVAZ.map(({ id }) => id),
  ),
  chapter(
    'machine',
    'What this app hears and guesses',
    'How it finds beginnings, keys and your taste in plain sound, and how far to believe it.',
    ['onset', 'key-estimate', 'opening', 'luck', 'model'],
  ),
];

/** Every lesson, each after the ones it builds on. */
export const LESSONS: readonly Lesson[] = CHAPTERS.flatMap((c) => c.lessons);

export function lessonById(id: string): Lesson | null {
  return ALL.get(id) ?? null;
}
