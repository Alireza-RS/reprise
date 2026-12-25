// The beats a flow can lie on.
//
// What makes a beat belong to a style is not only which strokes there are. It
// is how loud each of them is against the others, how late the second of two
// sixteenths comes, how far the snare hangs behind, what the drums are, and
// what the bass does under them. So all of that is written down here: the
// patterns after what producers publish about each style (the sources stand
// with them), and loudness and lateness after 34 performances by five drummers
// (Google's Groove MIDI Dataset, those played as hip-hop). The bass lines and
// the chords were written for this app.

import type { SoundName } from './kit';
import type { Cut } from './snap';

export const GROOVES = ['boombap', 'west', 'trap', 'drill', 'old'] as const;
export type GrooveId = (typeof GROOVES)[number];

/** A beat goes round after so many bars, of sixteen steps each. */
export const ROUND = 4;
export const STEPS = 16;

/**
 * What stands in the rows, one letter for each step:
 *   X x o  struck, loud, as usual and softly
 *   , ;    struck on the second half of the step, as usual and softly
 *   2 3 4  a roll of so many strokes in this step
 */
export interface Row {
  called: 'Hi-hat' | 'Open hat' | 'Snare' | 'Clap' | 'Kick' | 'Tambourine' | 'Cowbell';
  /** What is struck, and how loud: several at once make one sound. */
  sounds: readonly (readonly [SoundName, number])[];
  /** What a soft stroke sounds like, where that is more than the same with less behind it. */
  soft?: readonly [SoundName, number];
  /** Taken in turns with the first sound, so that no two strokes in a row are the same. */
  other?: SoundName;
  bars: readonly string[];
  /** How loud the four sixteenths of a beat are against each other. */
  lean?: readonly [number, number, number, number];
  /** How far behind its step it is struck, in milliseconds. Less than nothing is ahead of it. */
  late?: number;
  /** Where it stands, from -1 on the left to 1 on the right. */
  side?: number;
}

/** A note of the bass or of the keys. `at` and `long` are counted in steps, from the beginning of the round. */
export interface Tone {
  at: number;
  long: number;
  midi: number;
  /** Where it slides to. */
  to?: number;
}

/** Everything that has a line of its own in the picture of a beat. */
export type Lane = Row['called'] | 'Bass' | 'Keys';

export type BassVoice = 'plucked' | '808' | 'synth';
export type KeysVoice = 'chopped' | 'piano' | 'whistle' | 'bell' | 'pad';

export interface Groove {
  id: GrooveId;
  called: string;
  /** How fast it is at home, counted so that the snare falls on two and four. */
  bpm: number;
  /** Faster than this it is counted twice as fast, and the snare falls on three. */
  fastest: number;
  /** The share of an eighth that its first sixteenth gets. One half is straight. */
  swing: number;
  rows: readonly Row[];
  bass: { voice: BassVoice; tones: readonly Tone[] };
  keys: readonly { voice: KeysVoice; loud: number; tones: readonly Tone[] }[];
  /** Whether it crackles, as a record does that was sampled. */
  dust?: true;
  /** How loud all of it is, so that no style is louder than another. */
  level: number;
  /** What to listen for. */
  told: string;
  /** Where that is written. */
  from: readonly { called: string; url: string }[];
}

type Line = readonly (readonly [at: number, midi: number, long: number, to?: number])[];

/** Notes written bar by bar, each as [step, note, how long, where it slides to]. */
const line = (...bars: readonly Line[]): Tone[] =>
  bars.flatMap((bar, i) =>
    bar.map(([at, midi, long, to]) => ({
      at: i * STEPS + at,
      midi,
      long,
      ...(to === undefined ? {} : { to }),
    })),
  );

type Chords = readonly (readonly [at: number, notes: readonly number[], long: number])[];

/** Chords written bar by bar. */
const chords = (...bars: readonly Chords[]): Tone[] =>
  bars.flatMap((bar, i) =>
    bar.flatMap(([at, notes, long]) => notes.map((midi) => ({ at: i * STEPS + at, midi, long }))),
  );

const NI = 'https://blog.native-instruments.com';
const ATTACK = 'https://www.attackmagazine.com/technique/beat-dissected';

const BOOM_BAP: Groove = {
  id: 'boombap',
  called: 'Boom bap',
  bpm: 90,
  fastest: 118,
  swing: 0.58,
  rows: [
    {
      called: 'Hi-hat',
      sounds: [['hat', 0.72]],
      other: 'hat2',
      bars: ['x.x.x.xxx.x.x.x.', 'x.x.x.x.x.x...x.', 'x.x.x.xxx.x.x.x.', 'x.x.x.x.x.xxx...'],
      lean: [1, 0.55, 0.62, 0.6],
      side: 0.22,
    },
    {
      called: 'Open hat',
      sounds: [['open', 0.36]],
      bars: ['................', '............x...', '................', '..............x.'],
      side: 0.22,
    },
    {
      called: 'Snare',
      sounds: [['snare', 0.86]],
      soft: ['ghost', 0.42],
      bars: ['....X.......X...', '....X.......X..o', '....X.......X...', '....X..o.o..X..x'],
      late: 8,
    },
    {
      called: 'Kick',
      sounds: [['kick', 1]],
      bars: ['X..o......x.....', 'X.....x...x.....', 'X..o...o..x.....', 'X.....x...x.....'],
    },
  ],
  bass: {
    voice: 'plucked',
    tones: line(
      [
        [0, 38, 6],
        [10, 33, 3],
        [13, 36, 3],
      ],
      [
        [0, 34, 5],
        [6, 34, 3],
        [10, 33, 5],
      ],
      [
        [0, 38, 6],
        [10, 41, 3],
        [13, 36, 3],
      ],
      [
        [0, 31, 5],
        [6, 31, 3],
        [10, 33, 3],
        [14, 36, 2],
      ],
    ),
  },
  keys: [
    {
      voice: 'chopped',
      loud: 0.14,
      tones: chords(
        [
          [0, [53, 57, 60, 64], 7],
          [10, [53, 57, 60, 64], 2],
        ],
        [[0, [50, 53, 57, 60], 8]],
        [
          [0, [53, 57, 60, 64], 7],
          [10, [57, 60, 64, 65], 2],
        ],
        [
          [0, [53, 58, 62, 65], 8],
          [10, [55, 61, 65], 3],
          [14, [55, 61, 65], 1.5],
        ],
      ),
    },
  ],
  dust: true,
  level: 0.97,
  told: 'Named after its own sound: boom, the heavy kick, and bap, the hard snare on two and four. The drums are recordings of a real kit, cut up in a sampler. Listen to the small notes: every second sixteenth comes late, and the snare hangs a few thousandths of a second behind. That is what makes heads nod.',
  from: [
    { called: 'Native Instruments, What is boom bap', url: `${NI}/what-is-boom-bap` },
    { called: 'Attack Magazine, 90s boom bap', url: `${ATTACK}/90s-boom-bap-hip-hop/` },
  ],
};

const WEST: Groove = {
  id: 'west',
  called: 'West Coast',
  bpm: 95,
  fastest: 125,
  swing: 0.5,
  rows: [
    {
      called: 'Hi-hat',
      sounds: [['hat', 0.6]],
      other: 'hat2',
      bars: ['..x...x...x...x.'],
      side: 0.2,
    },
    {
      called: 'Open hat',
      sounds: [['open', 0.25]],
      bars: ['x...x...x...x...'],
      side: 0.2,
    },
    {
      called: 'Tambourine',
      sounds: [['tambourine', 0.26]],
      bars: ['....x.......x...', '....x.......x.o.'],
      late: -14,
      side: -0.35,
    },
    {
      called: 'Clap',
      sounds: [
        ['clap', 0.5],
        ['snare', 0.6],
        ['clap808', 0.4],
      ],
      soft: ['ghost', 0.4],
      bars: ['....X.......X...', '....X.......X...', '....X.......X...', '....X.......X..o'],
      late: 4,
    },
    {
      called: 'Kick',
      sounds: [
        ['kick', 0.92],
        ['kick808', 0.3],
      ],
      bars: ['X.....x.X.......', 'X.....x.X.x...x.', 'X.....x.X.......', 'X.....x.X..x..x.'],
    },
  ],
  bass: {
    voice: 'synth',
    tones: line(
      [
        [0, 38, 4],
        [6, 38, 1.5],
        [8, 41, 2],
        [10, 38, 4],
      ],
      [
        [0, 36, 4],
        [6, 36, 1.5],
        [8, 33, 4],
        [14, 36, 2, 38],
      ],
      [
        [0, 34, 4],
        [6, 34, 1.5],
        [8, 38, 2],
        [10, 34, 4],
      ],
      [
        [0, 33, 4],
        [6, 33, 1.5],
        [8, 36, 3],
        [14, 36, 2, 38],
      ],
    ),
  },
  keys: [
    {
      voice: 'piano',
      loud: 0.12,
      tones: chords(
        [[0, [57, 60, 65], 14]],
        [[0, [55, 60, 64], 14]],
        [[0, [57, 62, 65], 14]],
        [[0, [55, 61, 64], 14]],
      ),
    },
    {
      voice: 'whistle',
      loud: 0.1,
      tones: line(
        [
          [4, 81, 3],
          [7, 84, 1],
          [8, 81, 4],
          [12, 79, 4],
        ],
        [[0, 76, 8]],
        [
          [4, 77, 3],
          [7, 81, 1],
          [8, 77, 4],
          [12, 76, 4],
        ],
        [
          [0, 76, 4],
          [4, 73, 8],
        ],
      ),
    },
  ],
  level: 0.92,
  told: 'Made for driving slowly. The kick comes on one and three with a push before them, the claps are three sounds on top of each other, and nothing swings: the drums are straight, and the rest slides. The bass is a synthesizer, and high above it whistles another one that glides from note to note.',
  from: [{ called: 'Attack Magazine, West Coast hip-hop', url: `${ATTACK}/west-coast-hip-hop/` }],
};

const TRAP: Groove = {
  id: 'trap',
  called: 'Trap',
  bpm: 70,
  fastest: 95,
  swing: 0.5,
  rows: [
    {
      called: 'Hi-hat',
      sounds: [['hat808', 0.44]],
      bars: ['xxx3xxxxxxx3xxxx', 'xxxxxxxxxxxxxx33', 'xxx3xxxxxxx3xxxx', 'xxxxxxxx2xxx2x34'],
      lean: [1, 0.7, 0.85, 0.7],
      side: 0.12,
    },
    {
      called: 'Open hat',
      sounds: [['open808', 0.34]],
      bars: ['................', '..........x.....', '................', '......x.........'],
      side: 0.12,
    },
    {
      called: 'Clap',
      sounds: [
        ['clap808', 1],
        ['snare808', 0.8],
        ['clap', 0.45],
      ],
      soft: ['snare808', 0.7],
      bars: ['....X.......X...', '....X.......X.oo', '....X.......X...', '....X.......X.oo'],
    },
    {
      called: 'Kick',
      sounds: [['kick', 0.8]],
      bars: ['X.....x...x.....', 'X......x.x......', 'X.....x...x.....', 'X......x.x....x.'],
    },
  ],
  bass: {
    voice: '808',
    tones: line(
      [
        [0, 26, 6],
        [6, 26, 4],
        [10, 29, 6],
      ],
      [
        [0, 24, 7],
        [7, 24, 2],
        [9, 31, 7],
      ],
      [
        [0, 26, 6],
        [6, 26, 4],
        [10, 29, 6],
      ],
      [
        [0, 34, 7],
        [7, 34, 2],
        [9, 33, 5],
        [14, 33, 2, 38],
      ],
    ),
  },
  keys: [
    {
      voice: 'bell',
      loud: 0.16,
      tones: line(
        [
          [0, 74, 3],
          [3, 69, 3],
          [6, 77, 4],
          [10, 76, 3],
          [13, 74, 3],
        ],
        [
          [0, 72, 3],
          [3, 67, 3],
          [6, 76, 4],
          [10, 74, 3],
          [13, 72, 3],
        ],
        [
          [0, 74, 3],
          [3, 69, 3],
          [6, 77, 4],
          [10, 76, 3],
          [13, 74, 3],
        ],
        [
          [0, 70, 3],
          [3, 65, 3],
          [6, 74, 3],
          [9, 73, 3],
          [12, 69, 4],
        ],
      ),
    },
  ],
  level: 1.12,
  told: 'All of it comes out of one machine of 1980, the Roland TR-808, and out of what a computer can do with it. The kick rings on so long that it is the bass, and is tuned to notes. The hi-hats run in sixteenths and break into rolls that no hand could play. Producers write it twice as fast, at 140 for the 70 here: it is the same beat, only counted in smaller steps.',
  from: [
    { called: 'Native Instruments, How to make a trap beat', url: `${NI}/how-to-make-a-trap-beat` },
    { called: 'Native Instruments, Drum patterns', url: `${NI}/drum-patterns` },
  ],
};

const DRILL: Groove = {
  id: 'drill',
  called: 'Drill',
  bpm: 71,
  fastest: 95,
  swing: 0.5,
  rows: [
    {
      called: 'Hi-hat',
      sounds: [['hat808', 0.44]],
      bars: ['x,.xx,.2x,.xx,.x', 'x,.xx,.2x,.xx,.x', 'x,.xx,.2x,.xx,.x', 'x,.xx,.2x,.x3,33'],
      side: 0.12,
    },
    {
      called: 'Snare',
      sounds: [
        ['snare808', 1],
        ['clap808', 0.6],
        ['rim808', 0.4],
        ['snare', 0.3],
      ],
      bars: ['....X.........X.'],
    },
    {
      called: 'Kick',
      sounds: [['kick', 0.8]],
      bars: ['X......xx,.x...x', 'X......x...x....', 'X......xx,.x...x', 'X......xx,.x.x..'],
    },
  ],
  bass: {
    voice: '808',
    tones: line(
      [
        [0, 38, 8],
        [8, 33, 6],
        [14, 33, 2, 50],
      ],
      [
        [0, 34, 7],
        [7, 34, 4],
        [11, 33, 5],
      ],
      [
        [0, 38, 8],
        [8, 33, 6],
        [14, 33, 2, 50],
      ],
      [
        [0, 31, 7],
        [7, 31, 4],
        [11, 33, 3],
        [14, 33, 2, 45],
      ],
    ),
  },
  keys: [
    {
      voice: 'pad',
      loud: 0.11,
      tones: chords(
        [[0, [57, 62, 65], 16]],
        [[0, [58, 62, 65], 16]],
        [[0, [57, 62, 65], 16]],
        [
          [0, [58, 62, 67], 11],
          [11, [57, 61, 64], 5],
        ],
      ),
    },
    {
      voice: 'bell',
      loud: 0.1,
      tones: line(
        [
          [0, 81, 3],
          [3, 82, 3],
          [6, 81, 2],
          [8, 77, 8],
        ],
        [],
        [
          [0, 81, 3],
          [3, 82, 3],
          [6, 81, 2],
          [8, 86, 8],
        ],
        [],
      ),
    },
  ],
  level: 1.06,
  told: 'Two things give it away. The second snare does not come on four but half a beat later, so that every bar leans over its own edge. And the hi-hats fall in threes, three, three and two, across the beat. Under it the bass slides from one note up to the next. Producers write it at about 142: here it is counted half as fast.',
  from: [{ called: 'Native Instruments, Drill', url: `${NI}/drill` }],
};

const OLD: Groove = {
  id: 'old',
  called: 'Old school',
  bpm: 104,
  fastest: 135,
  swing: 0.54,
  rows: [
    {
      called: 'Hi-hat',
      sounds: [['hat808', 0.42]],
      bars: ['xxxxxxxxxxxxxxxx', 'xxxxxxxxxxxxxx..'],
      lean: [1, 0.42, 0.7, 0.42],
      side: 0.15,
    },
    {
      called: 'Open hat',
      sounds: [['open808', 0.34]],
      bars: ['................', '..............x.'],
      side: 0.15,
    },
    {
      called: 'Cowbell',
      sounds: [['bell808', 0.2]],
      bars: ['x..x..x.x..x..x.', '................'],
      side: -0.3,
    },
    {
      called: 'Clap',
      sounds: [
        ['clap808', 0.95],
        ['snare808', 0.8],
      ],
      soft: ['snare808', 0.45],
      bars: ['....X.......X...', '....X.......X...', '....X.......X...', '....X.......X.oo'],
    },
    {
      called: 'Kick',
      sounds: [
        ['kick808', 0.8],
        ['kick', 0.45],
      ],
      bars: ['X..x..x...x.....', 'X.....x...x..x..'],
    },
  ],
  bass: {
    voice: 'synth',
    tones: line(
      [
        [0, 38, 1.5],
        [3, 38, 1],
        [6, 36, 1.5],
        [10, 33, 1.5],
        [12, 36, 1],
      ],
      [
        [0, 38, 1.5],
        [3, 38, 1],
        [6, 41, 1.5],
        [10, 36, 2],
      ],
      [
        [0, 38, 1.5],
        [3, 38, 1],
        [6, 36, 1.5],
        [10, 33, 1.5],
        [12, 36, 1],
      ],
      [
        [0, 34, 1.5],
        [3, 34, 1],
        [6, 33, 1.5],
        [10, 33, 1.5],
        [13, 36, 1],
        [14, 37, 1.5],
      ],
    ),
  },
  keys: [
    {
      voice: 'piano',
      loud: 0.18,
      tones: chords(
        [[0, [62, 65, 69, 74], 1]],
        [[14, [60, 64, 67, 72], 1]],
        [[0, [62, 65, 69, 74], 1]],
        [
          [10, [57, 61, 64, 69], 1],
          [13, [57, 61, 64, 69], 1],
        ],
      ),
    },
  ],
  level: 1.08,
  told: 'The drum machine as itself, with nothing sampled: handclaps on two and four, a cowbell, sixteenths on the hi-hat with a slightly lazy swing, and the kick firmly on one. It is quicker than what came after it, because it was made for dancing.',
  from: [
    {
      called: 'Berklee, Essential features of hip-hop production',
      url: 'https://www.berklee.edu/news/essential-features-hip-hop-production-tempo-instrumentation-rhythmic-feel-and-sonic-density',
    },
    {
      called: 'MusicRadar, An old-school hip-hop beat',
      url: 'https://www.musicradar.com/how-to/how-to-program-an-old-school-hip-hop-beat-in-your-daw',
    },
  ],
};

const ALL: Readonly<Record<GrooveId, Groove>> = {
  boombap: BOOM_BAP,
  west: WEST,
  trap: TRAP,
  drill: DRILL,
  old: OLD,
};
export const grooveOf = (id: GrooveId): Groove => ALL[id];
/** A later version may know more of them than this one. */
export const isGroove = (id: unknown): id is GrooveId =>
  (GROOVES as readonly unknown[]).includes(id);

/** How a beat is counted at a tempo: at which speed it is played, how many beats of the count one of its own is, and how many bars, as they are counted, one of its rounds takes. */
export function countedAt(groove: Groove, bpm: number): { bpm: number; of: number; bars: number } {
  let of = 1;
  while (bpm / of > groove.fastest) of *= 2;
  while (bpm / of < groove.fastest / 2.4) of /= 2;
  return { bpm: bpm / of, of, bars: ROUND * of };
}

/** What comes late: the second half of every so many steps, and how large a share the first half gets. */
export interface Feel {
  steps: 2 | 4;
  share: number;
}

/**
 * How a beat swings. Every second sixteenth is late, by as much as belongs to the
 * style. Under a flow with three slots to a beat it is the half of that beat that is
 * late instead, so that it falls on the third slot.
 */
export function feelOf(groove: Groove, cut: Cut = 4, of = 1): Feel {
  if (cut === 3 && of >= 1) return { steps: of === 1 ? 4 : 2, share: 2 / 3 };
  return { steps: 2, share: groove.swing };
}

/** Where a step lies in time, in steps. */
export function swung(step: number, { steps, share }: Feel): number {
  const from = Math.floor(step / steps) * steps;
  const x = (step - from) / steps;
  return from + steps * (x < 0.5 ? 2 * x * share : share + (2 * x - 1) * (1 - share));
}

export interface Stroke {
  /** When, in steps from the beginning of the round, swing and all. */
  at: number;
  /** When, as it is written. */
  step: number;
  /** From 0 to 1. */
  loud: number;
  soft: boolean;
}

const LOUD = { X: 1, x: 0.8, o: 0.45, ',': 0.8, ';': 0.45 } as const;

/** The strokes of one row, over the whole round. */
export function strokesOf(row: Row, feel: Feel): Stroke[] {
  const out: Stroke[] = [];
  for (let bar = 0; bar < ROUND; bar += 1)
    [...row.bars[bar % row.bars.length]!].forEach((letter, i) => {
      if (letter === '.') return;
      const step = bar * STEPS + i;
      // Where a beat has three slots, its last sixteenth would only stand between them.
      if (feel.steps === 4 && row.called === 'Hi-hat' && i % 4 === 3 && letter === 'x') return;
      const lean = row.lean?.[i % 4] ?? 1;
      const strike = (at: number, loud: number, soft = false) =>
        out.push({ at: swung(at, feel), step: at, loud, soft });
      const times = Number(letter);
      // A roll swells towards the next stroke.
      if (times)
        for (let k = 0; k < times; k += 1)
          strike(step + k / times, 0.8 * (0.62 + (0.38 * (k + 1)) / times));
      else {
        const isLater = letter === ',' || letter === ';';
        const loud = LOUD[letter as keyof typeof LOUD];
        strike(step + (isLater ? 0.5 : 0), loud * lean, letter === 'o' || letter === ';');
      }
    });
  return out;
}

/** What can be done to a beat, to hear what each thing in it is good for. */
export interface Changes {
  /** What is left out. */
  without?: readonly Lane[];
  /** Nothing comes late: no swing, and no snare that hangs behind. */
  straight?: boolean;
  /** Every stroke is as loud as the next. */
  even?: boolean;
}

export const lanesOf = (groove: Groove): Lane[] => [
  ...groove.rows.map((row) => row.called),
  'Bass',
  'Keys',
];

/** The beat with something taken out of it, or ironed flat. */
export function changed(groove: Groove, { without = [], straight, even }: Changes): Groove {
  const flat = (row: Row): Row => {
    const { lean: _lean, soft: _soft, ...rest } = row;
    const level = (letter: string) => ({ X: 'x', o: 'x', ';': ',' })[letter] ?? letter;
    return { ...rest, bars: row.bars.map((bar) => [...bar].map(level).join('')) };
  };
  return {
    ...groove,
    swing: straight ? 0.5 : groove.swing,
    rows: groove.rows
      .filter((row) => !without.includes(row.called))
      .map((row) => (even ? flat(row) : row))
      .map((row) => (straight ? { ...row, late: 0 } : row)),
    bass: without.includes('Bass') ? { ...groove.bass, tones: [] } : groove.bass,
    keys: without.includes('Keys') ? [] : groove.keys,
  };
}

/** The style that a tempo suits best, for a flow of which nobody has said. */
export function fitting(bpm: number): GrooveId {
  const off = (id: GrooveId) => {
    const groove = grooveOf(id);
    return Math.abs(Math.log(countedAt(groove, bpm).bpm / groove.bpm));
  };
  return [...GROOVES].sort((a, b) => off(a) - off(b))[0]!;
}
