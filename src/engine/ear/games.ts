// The ear games in which one answer is picked out of several: what sounds,
// which answers there are, and which one is right.
//
// Every question is thrown together by dice from a few rules. So the right
// answer is known for certain, no two rounds are alike, and no tune in here
// was ever anybody else's. The words about a question are written with the
// page that asks it; here is only what can be heard and counted.

import { scaleOffsets, type Mode } from '../music/scales';
import { mainChord, makePhrase, pick, type MainChord } from './phrase';

/** One thing that sounds. Times are in seconds from the beginning of the piece. */
export type Sounding =
  | {
      at: number;
      dur: number;
      /** Keys by their MIDI numbers. A fraction lies between two of them. */
      midi: number | readonly number[];
      /** What it sounds like, where the question needs it so. Otherwise as the learner has chosen. */
      voice?: 'keys' | 'pluck' | 'hum';
      gain?: number;
      /** The key that the sound glides to while it lasts. */
      glideTo?: number;
      /** The strength of each harmonic, where the colour of the sound is the question. */
      harmonics?: readonly number[];
    }
  | { at: number; click: 'first' | 'other' };

export type Piece = readonly Sounding[];

/** When a piece is over, in seconds. */
export const endOf = (piece: Piece): number =>
  Math.max(0, ...piece.map((one) => one.at + ('dur' in one ? one.dur : 0.05)));

/** Puts pieces one after the other, with a pause between them. */
export function inTurn(pieces: readonly Piece[], pause = 0.4): Sounding[] {
  const out: Sounding[] = [];
  let from = 0;
  for (const piece of pieces) {
    out.push(...piece.map((one) => ({ ...one, at: one.at + from })));
    from += endOf(piece) + pause;
  }
  return out;
}

/** Something to hear after a miss, with the answer it belongs to. */
export interface Proof {
  answer: string;
  piece: Piece;
  /** The moment of each beat with its number in the bar, where the beats are to be seen as well. */
  count?: readonly { at: number; beat: number }[];
}

export interface Question {
  right: string;
  piece: Piece;
  /** Before this moment not enough has sounded to know, in seconds. */
  tells: number;
  /** What it was in numbers, for the words about it. */
  was: Readonly<Record<string, number>>;
  /** What settles it when somebody has said something else: the right answer first, then what was said. */
  proof: (said: string) => readonly Proof[];
}

export type GameId =
  'higher' | 'step-jump' | 'interval' | 'mode' | 'meter' | 'pace' | 'swing' | 'bright' | 'busy';

export interface Game {
  /** The answers, in the order in which they are shown. */
  answers: readonly string[];
  /** How many levels there are, each harder than the one before. */
  levels: number;
  /** The level that music asks for. What lies beyond is for whoever enjoys it. */
  needed: number;
  /** A question with a certain right answer. */
  make: (level: number, right: string, roll: () => number) => Question;
}

/** A whole number from low to high, both included. */
const between = (low: number, high: number, roll: () => number) =>
  low + Math.floor(roll() * (high - low + 1));

/** Any number from low to high. */
const within = (low: number, high: number, roll: () => number) => low + roll() * (high - low);

const NOTE = 0.75;
/** Two notes, one after the other. */
const two = (first: number, second: number, voice?: 'hum'): Sounding[] =>
  [first, second].map((midi, i) => ({
    at: i * (NOTE + 0.15),
    dur: NOTE,
    midi,
    ...(voice ? { voice } : {}),
  }));

// ---------------------------------------------------------------- Higher or lower

/** How far the two notes are apart, in keys: at least and at most. From the fourth level on less than one. */
const APART = [
  [7, 12],
  [3, 5],
  [1, 2],
  [0.5, 0.5],
  [0.25, 0.25],
  [0.125, 0.125],
] as const;

const higher: Game = {
  answers: ['first', 'second'],
  levels: APART.length,
  needed: 3,
  make(level, right, roll) {
    const [least, most] = APART[level - 1]!;
    const apart = least < 1 ? least : between(least, most, roll);
    const low = between(55, Math.floor(79 - apart), roll);
    const [first, second] = right === 'second' ? [low, low + apart] : [low + apart, low];
    // Between two keys a struck sound dies away before the ear has settled on it.
    const piece = two(first, second, apart < 1 ? 'hum' : undefined);
    return {
      right,
      piece,
      tells: piece[1]!.at,
      was: { first, second },
      // As a slide from one to the other, the way it goes cannot be missed.
      proof: () => [
        {
          answer: right,
          piece: [{ at: 0, dur: 1.4, midi: first, glideTo: second, voice: 'hum' }],
        },
      ],
    };
  },
};

// ---------------------------------------------------------------- Step or jump

/** How many steps of the scale a jump goes, at least and at most, and how many notes of a tune come before it. */
const JUMPS = [
  { least: 4, most: 7, before: 0 },
  { least: 3, most: 5, before: 0 },
  { least: 2, most: 2, before: 0 },
  { least: 2, most: 3, before: 3 },
] as const;

const stepJump: Game = {
  answers: ['step', 'jump'],
  levels: JUMPS.length,
  needed: 3,
  make(level, right, roll) {
    const { least, most, before } = JUMPS[level - 1]!;
    const home = between(55, 66, roll);
    const scale = scaleOffsets('major');
    const heightOf = (place: number) => home + 12 * Math.floor(place / 7) + scale[place % 7]!;
    const far = right === 'step' ? 1 : between(least, most, roll);
    const up = roll() < 0.5;
    const from = between(up ? 0 : far, up ? 9 - far : 9, roll);
    const to = up ? from + far : from - far;
    // What comes before is walked backwards from the first of the two notes.
    const places = [from];
    for (let i = 0; i < before; i += 1) {
      const near = [-2, -1, 1, 2].map((by) => places[0]! + by).filter((p) => p >= 0 && p <= 9);
      places.unshift(pick(near, roll));
    }
    const beat = before > 0 ? 0.5 : NOTE + 0.15;
    const tune = [...places, to];
    const piece = tune.map((place, i) => ({
      at: i * beat,
      dur: i < tune.length - 1 && before > 0 ? 0.45 : NOTE,
      midi: heightOf(place),
    }));
    const pair = (a: number, b: number) => two(heightOf(a), heightOf(b));
    /** The two notes, then every note of the scale from one to the other. */
    const filled = (a: number, b: number): Sounding[] => {
      const way = Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => a + i * Math.sign(b - a));
      const run = way.map((place, i) => ({ at: i * 0.32, dur: 0.3, midi: heightOf(place) }));
      return inTurn([pair(a, b), run]);
    };
    const other = up ? (from + 2 <= 9 ? from + 2 : from - 2) : from - 2 >= 0 ? from - 2 : from + 2;
    const step = up ? (from + 1 <= 9 ? from + 1 : from - 1) : from - 1 >= 0 ? from - 1 : from + 1;
    return {
      right,
      piece,
      tells: piece.at(-1)!.at,
      was: { first: heightOf(from), second: heightOf(to), between: far - 1 },
      proof: () =>
        right === 'jump'
          ? [
              { answer: 'jump', piece: filled(from, to) },
              { answer: 'step', piece: pair(from, step) },
            ]
          : [
              { answer: 'step', piece: pair(from, to) },
              { answer: 'jump', piece: filled(from, other) },
            ],
    };
  },
};

// ---------------------------------------------------------------- Naming a distance

/** One note after the other going up, then either way, then both at once. */
const WAYS = 3;

/** Naming the distance between two notes. The answers are the distances themselves, counted in keys. */
export function intervalGame(set: readonly number[]): Game {
  return {
    answers: set.map(String),
    levels: WAYS,
    needed: 2,
    make(level, right, roll) {
      const far = Number(right);
      const low = between(50, 76 - far, roll);
      const isDown = level === 2 && roll() < 0.5;
      const [first, second] = isDown ? [low + far, low] : [low, low + far];
      const heard = (by: number): Sounding[] =>
        level === 3
          ? [{ at: 0, dur: 1.6, midi: [low, low + by] }]
          : two(first, isDown ? first - by : first + by);
      return {
        right,
        piece: heard(far),
        tells: level === 3 ? 0.2 : heard(far)[1]!.at,
        was: { first, second, low },
        proof: (said) => [right, said].map((answer) => ({ answer, piece: heard(Number(answer)) })),
      };
    },
  };
}

// ---------------------------------------------------------------- Major or minor

const chordAt = (
  home: number,
  which: MainChord,
  mode: Mode,
  at: number,
  dur: number,
): Sounding[] => {
  const { midi, bass } = mainChord(which, mode);
  return [
    { at, dur, midi: midi.map((m) => home + m), gain: 0.3 },
    { at, dur, midi: home + bass, voice: 'pluck', gain: 0.16 },
  ];
};

const THIRD: Readonly<Record<Mode, number>> = { major: 4, minor: 3 };
const other = (mode: Mode): Mode => (mode === 'major' ? 'minor' : 'major');

const modeGame: Game = {
  answers: ['major', 'minor'],
  levels: 5,
  needed: 4,
  make(level, right, roll) {
    const mode = right as Mode;
    const home = between(55, 66, roll);
    /** The home chord by itself, one note after the other and then together. */
    const spelled = (as: Mode): Sounding[] => {
      const chord = [home, home + THIRD[as], home + 7];
      return [
        ...chord.map((midi, i) => ({ at: i * 0.42, dur: 0.4, midi })),
        { at: 1.35, dur: 1.3, midi: chord },
      ];
    };
    // Which of its notes lies lowest, and how high the whole of it lies.
    const turn = level === 3 ? between(0, 2, roll) : 0;
    const laid = (as: Mode): Sounding[] => {
      const notes = [0, THIRD[as], 7].map((m, i) => home + m + (i < turn ? 12 : 0));
      const midi = [...notes, notes[0]! + (turn === 0 ? 12 : 0)];
      return [{ at: 0, dur: 1.7, midi: [...new Set(midi)].sort((a, b) => a - b) }];
    };
    const cadence = (as: Mode): Sounding[] =>
      (['one', 'four', 'five', 'one'] as const).flatMap((which, i) =>
        chordAt(home, which, as, i * 0.75, i < 3 ? 0.7 : 1.3),
      );
    const phrase = level === 5 ? makePhrase(mode, roll, true) : null;
    const piece = phrase
      ? phrase.tune
      : level === 1
        ? spelled(mode)
        : level === 4
          ? cadence(mode)
          : laid(mode);
    // The home chord of a tune that ends high up is struck an octave lower, where a third is easier to hear.
    const root = phrase ? phrase.rest - (phrase.rest > 68 ? 12 : 0) : home;
    const chord = (as: Mode): Piece => [
      { at: 0, dur: 1.5, midi: [root, root + THIRD[as], root + 7] },
    ];
    return {
      right,
      piece,
      tells: level === 1 ? 0.42 : level >= 4 ? endOf(piece) * 0.4 : 0.2,
      was: { home: root, third: root + THIRD[mode], otherThird: root + THIRD[other(mode)] },
      proof: () => [mode, other(mode)].map((as) => ({ answer: as, piece: chord(as) })),
    };
  },
};

// ---------------------------------------------------------------- Three or four

/** As many beats either way, so that the length gives nothing away. */
const BEATS = 12;

const meter: Game = {
  answers: ['3', '4'],
  levels: 3,
  needed: 2,
  make(level, right, roll) {
    const home = between(55, 64, roll);
    const mode: Mode = roll() < 0.7 ? 'major' : 'minor';
    const beat = 60 / between(104, 138, roll);
    const bars = (size: number, how: number, clicks = false): Sounding[] => {
      const count = BEATS / size;
      const plan: MainChord[] =
        count === 4 ? ['one', 'four', 'five', 'one'] : ['one', 'five', 'one'];
      const out: Sounding[] = [];
      for (let i = 0; i < BEATS; i += 1) {
        const which = plan[Math.floor(i / size)]!;
        const { midi, bass } = mainChord(which, mode);
        const isFirst = i % size === 0;
        const at = i * beat;
        const chord = { at, dur: beat * 0.8, midi: midi.map((m) => home + m) };
        // A low note on the first beat; then only a louder first beat; then only the change of chord.
        if (how === 1 && isFirst)
          out.push({ at, dur: beat * 0.95, midi: home + bass, voice: 'pluck', gain: 0.32 });
        else out.push({ ...chord, gain: how === 1 ? 0.2 : how === 2 && isFirst ? 0.42 : 0.22 });
        if (clicks) out.push({ at, click: isFirst ? 'first' : 'other' });
      }
      // The first beat of a bar that nothing follows: the ear needs it to close the last one.
      out.push({
        at: BEATS * beat,
        dur: 1.1,
        midi: [0, 4, 7].map((m) => home + (m === 4 ? THIRD[mode] : m)),
        gain: 0.3,
      });
      return out;
    };
    const size = Number(right);
    return {
      right,
      piece: bars(size, level),
      tells: 4 * beat,
      was: { size, bpm: 60 / beat },
      proof: () =>
        [size, 7 - size].map((as) => ({
          answer: String(as),
          piece: bars(as, 1, true),
          count: Array.from({ length: BEATS + 1 }, (_, i) => ({
            at: i * beat,
            beat: (i % as) + 1,
          })),
        })),
    };
  },
};

// ---------------------------------------------------------------- How fast

/** The speed that others are held against. */
export const PACE = 100;

/** How far from it the beat goes, as a share, at least and at most. */
const OFF_PACE = [
  [0.4, 0.55],
  [0.25, 0.32],
  [0.14, 0.18],
  [0.07, 0.09],
] as const;

/** Bass and chords in turn, with a click on every beat. */
function marked(bpm: number, seconds: number, home: number, mode: Mode): Sounding[] {
  const beat = 60 / bpm;
  const beats = Math.max(4, Math.round(seconds / beat));
  const plan: MainChord[] = ['one', 'one', 'four', 'five'];
  return Array.from({ length: beats }, (_, i): Sounding[] => {
    const { midi, bass } = mainChord(plan[Math.floor(i / 2) % plan.length]!, mode);
    const at = i * beat;
    return [
      { at, click: 'other' },
      i % 2 === 0
        ? { at, dur: beat * 0.9, midi: home + bass, voice: 'pluck', gain: 0.24 }
        : { at, dur: beat * 0.6, midi: midi.map((m) => home + m), gain: 0.2 },
    ];
  }).flat();
}

const pace: Game = {
  answers: ['slower', 'faster'],
  levels: OFF_PACE.length,
  needed: 3,
  make(level, right, roll) {
    const [least, most] = OFF_PACE[level - 1]!;
    const off = 1 + within(least, most, roll);
    const bpm = Math.round(right === 'faster' ? PACE * off : PACE / off);
    const home = between(55, 64, roll);
    const mode: Mode = roll() < 0.6 ? 'major' : 'minor';
    return {
      right,
      piece: marked(bpm, 5, home, mode),
      tells: (2 * 60) / bpm,
      was: { bpm },
      proof: () => [
        { answer: 'pace', piece: marked(PACE, 3, home, mode) },
        { answer: right, piece: marked(bpm, 3, home, mode) },
      ],
    };
  },
};

// ---------------------------------------------------------------- Straight or swung

/** How much longer the first half of a swung beat is than the second. */
const SWINGS = [2, 3 / 2, 4 / 3] as const;

const swing: Game = {
  answers: ['straight', 'swung'],
  levels: SWINGS.length,
  needed: 2,
  make(level, right, roll) {
    const beat = 60 / between(88, 126, roll);
    const home = between(57, 66, roll);
    const scale = [0, 2, 4, 7, 9, 12];
    let place = between(1, 3, roll);
    const tune = Array.from({ length: 13 }, () => {
      place = Math.min(5, Math.max(0, place + pick([-1, -1, 1, 1, 2, -2], roll)));
      return home + scale[place]!;
    });
    const ratio = SWINGS[level - 1]!;
    const played = (long: number): Sounding[] => [
      ...tune.map((midi, i) => {
        const isBetween = i % 2 === 1;
        const at = (Math.floor(i / 2) + (isBetween ? long / (1 + long) : 0)) * beat;
        return { at, dur: beat * 0.42, midi, gain: isBetween ? 0.18 : 0.26 };
      }),
      ...Array.from({ length: 7 }, (_, i) => ({ at: i * beat, click: 'other' as const })),
    ];
    return {
      right,
      piece: played(right === 'swung' ? ratio : 1),
      tells: 1.5 * beat,
      was: { ratio: right === 'swung' ? ratio : 1, bpm: 60 / beat },
      proof: (said) =>
        [right, said].map((answer) => ({
          answer,
          piece: played(answer === 'swung' ? ratio : 1),
        })),
    };
  },
};

// ---------------------------------------------------------------- Bright or dark

/** How much higher the balance point of the brighter sound lies, as a factor. */
const BRIGHTER = [2.4, 1.7, 1.35, 1.15] as const;

/** The harmonics of a sound that loses strength upwards: the steeper, the darker. */
const sloping = (steep: number, count: number) =>
  Array.from({ length: count }, (_, i) => (i + 1) ** -steep);

/** Where the harmonics of a sound are in balance, as a multiple of its lowest one. */
export function balanceOf(harmonics: readonly number[]): number {
  const all = harmonics.reduce((sum, a) => sum + a, 0);
  return harmonics.reduce((sum, a, i) => sum + a * (i + 1), 0) / all;
}

/** How steeply a sound must fall off to be in balance at a given point. */
function steepFor(balance: number, count: number): number {
  let [low, high] = [0, 6];
  for (let i = 0; i < 40; i += 1) {
    const mid = (low + high) / 2;
    if (balanceOf(sloping(mid, count)) > balance) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

const bright: Game = {
  answers: ['first', 'second'],
  levels: BRIGHTER.length,
  needed: 2,
  make(level, right, roll) {
    const midi = between(50, 62, roll);
    const count = 20;
    const dark = within(1.5, 1.9, roll);
    const lit = dark * BRIGHTER[level - 1]!;
    const sound = (balance: number, at: number) => ({
      at,
      dur: 1,
      midi,
      harmonics: sloping(steepFor(balance, count), count),
    });
    const [first, second] = right === 'first' ? [lit, dark] : [dark, lit];
    return {
      right,
      piece: [sound(first, 0), sound(second, 1.2)],
      tells: 1.2,
      was: { factor: BRIGHTER[level - 1]! },
      proof: () => [
        {
          answer: right,
          piece: [0, 1, 2, 3].map((i) => ({
            ...sound(i % 2 === 0 ? dark : lit, i * 0.55),
            dur: 0.5,
          })),
        },
      ],
    };
  },
};

// ---------------------------------------------------------------- Calm or busy

/** How many notes the two have in the same four beats. */
const CROWDS = [
  [4, 11],
  [6, 12],
  [7, 11],
  [8, 10],
] as const;

/**
 * The longest silence inside one of them, in sixteenths, and the pause between
 * the two, in seconds. The pause is always clearly the longest silence of all:
 * otherwise nobody could hear where the second one begins.
 */
const HUSH = 5;
const BREAK = 1.1;

/** So many of the sixteen places in four beats, the first of them always. */
function crowd(count: number, roll: () => number): number[] {
  for (let tries = 0; tries < 200; tries += 1) {
    const places = new Set([0]);
    while (places.size < count) places.add(between(1, 15, roll));
    const all = [...places].sort((a, b) => a - b);
    if ([...all.slice(1), 16].every((place, i) => place - all[i]! <= HUSH)) return all;
  }
  return Array.from({ length: count }, (_, i) => Math.round((i * 15) / (count - 1)));
}

const busy: Game = {
  answers: ['first', 'second'],
  levels: CROWDS.length,
  needed: 2,
  make(level, right, roll) {
    const slot = 60 / between(84, 100, roll) / 4;
    const home = between(57, 66, roll);
    const [few, many] = CROWDS[level - 1]!;
    const pattern = (count: number): Sounding[] =>
      crowd(count, roll).map((place) => ({
        at: place * slot,
        dur: slot * 0.9,
        midi: home + pick([0, 0, 7, 12], roll),
        voice: 'pluck',
        gain: 0.22,
      }));
    const rest = 16 * slot + BREAK;
    const counts = right === 'first' ? [many, few] : [few, many];
    const both = [pattern(counts[0]!), pattern(counts[1]!)];
    const piece = [...both[0]!, ...both[1]!.map((one) => ({ ...one, at: one.at + rest }))];
    return {
      right,
      piece,
      tells: rest + 4 * slot,
      was: { first: counts[0]!, second: counts[1]!, seconds: 16 * slot },
      proof: () => (['first', 'second'] as const).map((answer, i) => ({ answer, piece: both[i]! })),
    };
  },
};

const GAMES: Readonly<Record<Exclude<GameId, 'interval'>, Game>> = {
  higher,
  'step-jump': stepJump,
  mode: modeGame,
  meter,
  pace,
  swing,
  bright,
  busy,
};

/** The game that a skill is practised with, by what the skill says of itself. */
export function gameFor(params: Readonly<Record<string, unknown>>): Game | null {
  if (params.game === 'interval') return intervalGame(params.set as number[]);
  return GAMES[params.game as Exclude<GameId, 'interval'>] ?? null;
}
