// The instruments of the page on which each can be played, by family: by how
// their sound is made, which is also how an orchestra seats them.

import { CALLED, type Instrument } from '../../engine/score/players';

export type Playable = Instrument | 'piano';

export const FAMILIES: readonly { name: string; of: readonly Playable[] }[] = [
  { name: 'Keys', of: ['piano', 'organ', 'harpsichord'] },
  { name: 'Bowed', of: ['violin', 'viola', 'cello', 'bass'] },
  { name: 'Plucked', of: ['guitar', 'harp', 'pluckedbass'] },
  { name: 'Blown: wood', of: ['flute', 'recorder', 'oboe', 'clarinet', 'bassoon', 'saxophone'] },
  { name: 'Blown: brass', of: ['trumpet', 'horn', 'trombone', 'tuba'] },
  { name: 'Struck', of: ['marimba', 'xylophone', 'vibraphone', 'glockenspiel', 'kettledrums'] },
  { name: 'Sung', of: ['choir'] },
];

export const PLAYABLE: readonly Playable[] = FAMILIES.flatMap((family) => family.of);

/** What an instrument is called in a sentence: "cello", "double bass". */
export const wordFor = (name: Playable): string => (name === 'piano' ? 'piano' : CALLED[name]);

/** The lowest and highest key of a piano. */
export const PIANO_KEYS: readonly [number, number] = [21, 108];
