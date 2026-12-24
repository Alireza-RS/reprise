// Where a note stands and where its key lies, said so that it can be worked
// out again: from a place that is easy to be sure of, and from there step by
// step.

import {
  fromDiatonicIndex,
  diatonicIndex,
  noteAtStaffStep,
  staffPlace,
  staffStep,
  type Clef,
  type SpelledNote,
} from '../../engine/music/notes';
import { pitchClass } from '../../engine/music/pitch';

/** The few places on each staff that are worth knowing by heart. Every other is read from them. */
const LANDMARKS: Readonly<Record<Clef, readonly { step: number; where: string }[]>> = {
  treble: [
    { step: 2, where: 'the line that the clef curls round' },
    { step: -2, where: 'middle C, on a short line of its own just below the staff' },
    { step: 5, where: 'the third space from below' },
    { step: 8, where: 'the top line' },
    { step: 0, where: 'the bottom line' },
  ],
  bass: [
    { step: 6, where: 'the line between the two dots of the clef' },
    { step: 10, where: 'middle C, on a short line of its own just above the staff' },
    { step: 3, where: 'the second space from below' },
    { step: 0, where: 'the bottom line' },
    { step: 8, where: 'the top line' },
  ],
};

export interface Way {
  /** The place that it is counted from, as a step on the staff. The note's own when it is one of them. */
  from: number;
  /** The letters on the way, first and last included. */
  letters: string[];
  text: string;
}

/** How to get to a note on the staff from the nearest place that is easy to know. */
export function wayToRead(note: SpelledNote, clef: Clef): Way {
  const step = staffStep(note, clef);
  const near = [...LANDMARKS[clef]].sort(
    (a, b) => Math.abs(a.step - step) - Math.abs(b.step - step),
  );
  const { step: from, where } = near[0]!;
  const start = noteAtStaffStep(from, clef);
  const away = Math.abs(step - from);
  const up = step > from ? 1 : -1;
  const letters = Array.from(
    { length: away + 1 },
    (_, i) => fromDiatonicIndex(diatonicIndex(start) + i * up).letter,
  );
  if (away === 0) {
    const text = where.startsWith('middle C')
      ? `This is ${where}.`
      : `${start.letter} is ${where}.`;
    return {
      from,
      letters,
      text: `${text} It is one of a few places worth knowing by heart, because every other is counted from them.`,
    };
  }
  const known = where.startsWith('middle C')
    ? `Start from ${where}`
    : `${start.letter} is ${where}`;
  const text =
    `${known}. From there it is ${away === 1 ? 'one place' : `${COUNT[away] ?? away} places`} ` +
    `${up > 0 ? 'up' : 'down'}, and each place, line or space, is one letter: ${letters.join(', ')}. ` +
    `So the note ${staffPlace(step)} is ${note.letter}.`;
  return { from, letters, text };
}

const COUNT: Readonly<Record<number, string>> = {
  2: 'two',
  3: 'three',
  4: 'four',
  5: 'five',
  6: 'six',
  7: 'seven',
  8: 'eight',
};

/** Where each of the twelve keys lies beside the black ones. */
const BY_THE_BLACK_KEYS: readonly string[] = [
  'the white key just left of the two black ones',
  'the left one of the two black keys',
  'the white key between the two black ones',
  'the right one of the two black keys',
  'the white key just right of the two black ones',
  'the white key just left of the three black ones',
  'the left one of the three black keys',
  'between the first and the second of the three black keys',
  'the middle one of the three black keys',
  'between the second and the third of the three black keys',
  'the right one of the three black keys',
  'the white key just right of the three black ones',
];

/** Where a key lies: beside which black keys, and how far from middle C. */
export function wayToFind(midi: number, name: string): string {
  const octaves = Math.floor(midi / 12) - 5;
  const far = Math.abs(octaves) === 1 ? 'an octave' : `${COUNT[Math.abs(octaves)]} octaves`;
  const which =
    octaves === 0
      ? ' The one meant here is in the stretch of keys that begins with middle C.'
      : ` The one meant here is ${far} ${octaves > 0 ? 'above' : 'below'} the stretch that begins with middle C.`;
  return `${name} is ${BY_THE_BLACK_KEYS[pitchClass(midi)]}.${which}`;
}
