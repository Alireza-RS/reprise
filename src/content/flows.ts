// A flow to look at before the first one has been tapped. The words were
// written for this app. They say what they do: on the first beat of the last
// two bars there is nothing.

import type { Flow, Rhyme, Syllable } from '../engine/flow/flow';

/** Slot by slot: a letter for a syllable that rhymes, "S" for one that is stressed, "x" for any other, "." for none. */
const BARS = ['A.xS.xAxxxAxSxA.', 'S.xS.xSxxxSxSxA.', '.xxS.SxxSxSxSxB.', '.SxS.xSxSxxxSxB.'];

const syllables = BARS.flatMap((bar, b) =>
  [...bar].flatMap((sign, s): Syllable[] => {
    if (sign === '.') return [];
    const slot = 16 * b + s;
    if (sign === 'x') return [{ slot }];
    if (sign === 'S') return [{ slot, stress: true }];
    return [{ slot, stress: true, rhyme: sign as Rhyme }];
  }),
);

export const EXAMPLE_ID = 'example';

export const EXAMPLE: Flow = {
  title: 'Skip the one',
  artist: 'Written for this app',
  // The recorded beat of the same name was written for it (see borrowed/beats).
  beat: 'skip-the-one',
  bpm: 88,
  cut: 4,
  bars: BARS.length,
  syllables,
  words: [
    'Four beats cut in four, that is a floor with six-teen doors.',
    'Knock on two or three and let the oth-ers wait for more.',
    'What you leave out is a drum that on-ly you can hear.',
    'Skip the one, and then the si-lence is the loud-est here.',
  ].join('\n'),
  made: 0,
};
