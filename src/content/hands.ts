// Rhythms for two hands, to be tapped with one finger of each. Two bars each,
// first what the right hand has and then what the left one has. As in
// ./rhythms only the lengths matter, and one of several is drawn each time.

export interface HandsSet {
  /** Skill id is "hands.<id>". */
  id: string;
  title: string;
  /** A word for maps. */
  short: string;
  /** What the learner is told to do. */
  prompt: string;
  meter: '4/4' | '3/4';
  bpm: number;
  builds: string[];
  /** Right hand, left hand. */
  patterns: [string, string][];
}

const QUARTERS = 'B B B B | B B B B |';
const HALVES = 'B2 B2 | B2 B2 |';
const WHOLES = 'B4 | B4 |';
const EIGHTHS = 'B/2B/2 B/2B/2 B/2B/2 B/2B/2 | B/2B/2 B/2B/2 B2 |';

export const HANDS_SETS: HandsSet[] = [
  {
    id: 'hold',
    title: 'One hand holds, the other walks',
    short: 'Hold',
    prompt: 'Both begin together. Then one hand stays where it is while the other goes on.',
    meter: '4/4',
    bpm: 72,
    builds: ['rhythm.one-two'],
    patterns: [
      [QUARTERS, WHOLES],
      [QUARTERS, HALVES],
      [WHOLES, QUARTERS],
      [HALVES, QUARTERS],
      ['B B B2 | B B B2 |', HALVES],
    ],
  },
  {
    id: 'turns',
    title: 'The hands take turns',
    short: 'Turns',
    prompt: 'Never both at once: when one hand has finished, the other begins.',
    meter: '4/4',
    bpm: 76,
    builds: ['rhythm.rest', 'hands.hold'],
    patterns: [
      ['z B z B | z B z B |', 'B z B z | B z B z |'],
      ['B z B z | B z B z |', 'z B z B | z B z B |'],
      ['z2 B B | z2 B B |', 'B B z2 | B B z2 |'],
      ['z B B B | z B B B |', 'B z2 z | B z2 z |'],
    ],
  },
  {
    id: 'waltz',
    title: 'Bass and chords in three',
    short: 'Waltz',
    prompt:
      'The left hand has the first beat and holds it, the right one has the second and third.',
    meter: '3/4',
    bpm: 96,
    builds: ['rhythm.waltz', 'hands.turns'],
    patterns: [
      ['z B B | z B B |', 'B3 | B3 |'],
      ['z B B | z B2 |', 'B3 | B3 |'],
      ['B B B | B2 B |', 'B3 | B3 |'],
      ['B2 B | B3 |', 'B B B | B B B |'],
    ],
  },
  {
    id: 'eighths',
    title: 'Twice as fast on one side',
    short: '2 to 1',
    prompt: 'One hand has every beat, the other one two notes for each of them.',
    meter: '4/4',
    bpm: 66,
    builds: ['rhythm.eighths', 'hands.hold'],
    patterns: [
      [EIGHTHS, QUARTERS],
      ['B/2B/2 B B/2B/2 B | B/2B/2 B B2 |', QUARTERS],
      [QUARTERS, 'B B/2B/2 B B/2B/2 | B B/2B/2 B2 |'],
      ['B B/2B/2 B B | B/2B/2 B B2 |', HALVES],
    ],
  },
  {
    id: 'dotted',
    title: 'Long and short over even beats',
    short: 'Dotted',
    prompt: 'The short note comes by itself, just before the other hand has its next beat.',
    meter: '4/4',
    bpm: 66,
    builds: ['rhythm.dotted', 'hands.eighths'],
    patterns: [
      ['B3/2 B/2 B3/2 B/2 | B3/2 B/2 B2 |', QUARTERS],
      ['B3/2 B/2 B B | B3/2 B/2 B2 |', 'B B B2 | B B B2 |'],
      ['B B3/2 B/2 B | B3/2 B/2 B2 |', QUARTERS],
    ],
  },
  {
    id: 'offbeat',
    title: 'Between the beats',
    short: 'Offbeat',
    prompt: 'One hand keeps the beat. The other one answers in the middle between two beats.',
    meter: '4/4',
    bpm: 66,
    builds: ['hands.eighths', 'hands.turns'],
    patterns: [
      ['z/2B/2 z/2B/2 z/2B/2 z/2B/2 | z/2B/2 z/2B/2 B2 |', QUARTERS],
      [QUARTERS, 'z/2B/2 z z/2B/2 z | z/2B/2 z z/2B/2 z |'],
      ['z/2B/2 B z/2B/2 B | z/2B/2 B B2 |', QUARTERS],
    ],
  },
  {
    id: 'three-two',
    title: 'Three against two',
    short: '3 to 2',
    prompt:
      'Three even notes in one hand, two in the other, in the same time. Together they say: nice cup of tea.',
    meter: '3/4',
    bpm: 76,
    builds: ['hands.offbeat', 'hands.waltz'],
    patterns: [
      ['B B B | B B B |', 'B3/2 B3/2 | B3/2 B3/2 |'],
      ['B3/2 B3/2 | B3/2 B3/2 |', 'B B B | B B B |'],
    ],
  },
];

/** Both hands on two staves, each on its middle line. */
export function handsAbc(meter: string, [right, left]: readonly [string, string]): string {
  const lower = left.replaceAll('B', 'D,');
  return [
    'X:1',
    `M:${meter}`,
    'L:1/4',
    '%%score {1 2}',
    'V:1 clef=treble',
    'V:2 clef=bass',
    'K:C',
    `[V:1] ${right}]`,
    `[V:2] ${lower}]`,
    '',
  ].join('\n');
}
