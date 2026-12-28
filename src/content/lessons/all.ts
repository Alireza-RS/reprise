// The texts of all lessons, as the files here hold them: data, and nothing
// else. The plugin reads them from a file beside its code (build/parts.ts),
// because they are long. So whoever wants one asks index.ts, which is the only
// file that reads this one. After a change: npm run lessons.

import { IN_FARSI } from './avaz/all';
import { HARMONY_LESSONS } from './harmony';
import { INSTRUMENT_LESSONS } from './instruments';
import { MACHINE_LESSONS } from './machine';
import { NOTATION_LESSONS } from './notation';
import { PIECE_LESSONS } from './piece';
import { PITCH_LESSONS } from './pitch';
import { SIGN_LESSONS } from './signs';
import { TIME_LESSONS } from './time';
import type { Lesson, LessonInFarsi } from './types';

export const TEXTS: { inEnglish: readonly Lesson[]; inFarsi: readonly LessonInFarsi[] } = {
  inEnglish: [
    ...PITCH_LESSONS,
    ...NOTATION_LESSONS,
    ...TIME_LESSONS,
    ...HARMONY_LESSONS,
    ...SIGN_LESSONS,
    ...INSTRUMENT_LESSONS,
    ...PIECE_LESSONS,
    ...MACHINE_LESSONS,
  ],
  inFarsi: IN_FARSI,
};
