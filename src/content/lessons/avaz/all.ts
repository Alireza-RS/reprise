// The lessons on avaz, in the order in which they build on each other: from what
// a note is to a whole avaz.

import type { LessonInFarsi } from '../types';
import { BETWEEN_KEYS } from './between';
import { ONE_PHRASE } from './breath';
import { BEGINNING } from './daramad';
import { DASTGAH } from './dastgah';
import { HEIGHT } from './height';
import { NOTE } from './note';
import { COMING_HOME } from './home';
import { POEM } from './poem';
import { SINGING_TAHRIR } from './singing';
import { TAHRIR } from './tahrir';
import { WHOLE } from './whole';

export const IN_FARSI: readonly LessonInFarsi[] = [
  NOTE,
  ONE_PHRASE,
  COMING_HOME,
  BEGINNING,
  POEM,
  DASTGAH,
  BETWEEN_KEYS,
  TAHRIR,
  SINGING_TAHRIR,
  HEIGHT,
  WHOLE,
];
