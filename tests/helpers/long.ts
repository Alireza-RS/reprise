// Songs as long as real ones: six minutes, ten, a quarter of an hour. They are
// thrown together by a die that always falls the same way, with verses, choruses
// and what lies between, so that everything that handles a song can be tried on
// one that goes on for hundreds of bars.

import { dice } from './learners';

export interface LongSong {
  /** How long it takes at its own tempo, about. */
  minutes: number;
  /** Quarter notes in a minute. */
  tempo?: number;
  /** Whether verse and chorus come back with the same notes, as in most songs, or everything is new. */
  comesBack?: boolean;
  /** A second staff for the left hand. */
  isPiano?: boolean;
  /** Words under the notes. */
  isSung?: boolean;
  seed?: number;
}

const STEPS = 'C D E F G A B c d e f g'.split(' ');
/** The lengths of a bar's notes, in eighths. */
const RHYTHMS = [[4, 4], [2, 2, 4], [2, 2, 2, 2], [6, 2], [3, 1, 2, 2], [1, 1, 1, 1, 2, 2], [8]];
const CHORDS = [
  { name: 'C', low: ['C,', 'G,', 'E,', 'G,'] },
  { name: 'Am', low: ['A,,', 'E,', 'C,', 'E,'] },
  { name: 'F', low: ['F,,', 'C,', 'A,,', 'C,'] },
  { name: 'G7', low: ['G,,', 'D,', 'F,', 'D,'] },
];
const SYLLABLES = ['la', 'ma', 'no', 'dee', 'ru', 'so'];
const SHAPE = ['intro', 'verse', 'chorus', 'verse', 'chorus', 'bridge', 'solo', 'chorus'];
const BARS: Record<string, number> = { intro: 8, verse: 16, chorus: 16, bridge: 8, solo: 32 };

interface Bar {
  upper: string;
  lower: string;
  words: string[];
}

/** So many bars that a die throws together, each going on from where the last one ended. */
function thrower(seed: number): (length: number) => Bar[] {
  const roll = dice(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(roll() * list.length)]!;
  let at = 4;
  const bar = (chord: (typeof CHORDS)[number]): Bar => {
    const words: string[] = [];
    const notes = pick(RHYTHMS).map((length) => {
      at = Math.max(0, Math.min(STEPS.length - 1, at + pick([-2, -1, -1, 0, 1, 1, 2])));
      words.push(pick(SYLLABLES));
      return STEPS[at]! + (length > 1 ? length : '');
    });
    return {
      upper: `"${chord.name}"${notes.join(' ')}`,
      lower: chord.low.map((note) => `${note}2`).join(' '),
      words,
    };
  };
  return (length) =>
    Array.from({ length }, (_, i) => bar(CHORDS[Math.floor(i / 2) % CHORDS.length]!));
}

/**
 * A song in a shape: "A8 A8 B8| z4 A8" is eight bars that come three times with others between them,
 * four bars of rest before the last, and a double line on the page after B. "A8~" is A with its last
 * bar changed.
 */
export function shaped(shape: string, seed = 1): string {
  const section = thrower(seed);
  const known = new Map<string, Bar[]>();
  const bars = shape.split(/\s+/).flatMap((part) => {
    const [, name, length, isOther, isMarked] = /^([A-Za-z])(\d+)(~?)(\|?)$/.exec(part)!;
    if (name !== 'z' && !known.has(name!)) known.set(name!, section(Number(length)));
    const its =
      name === 'z'
        ? Array<string>(Number(length)).fill('z8')
        : known.get(name!)!.map(({ upper }) => upper);
    if (isOther) its.splice(-1, 1, section(1)[0]!.upper);
    return its.map((upper, i) => `${upper} ${isMarked && i === its.length - 1 ? '||' : '|'}`);
  });
  return ['X:1', 'T:In a shape', 'M:4/4', 'L:1/8', 'Q:1/4=120', 'K:C', ...bars, ''].join('\n');
}

/** The song as ABC text, with four bars to a line. */
export function longSong(wish: LongSong): string {
  const { minutes, tempo = 120, comesBack = true, isPiano = false, isSung = false } = wish;
  const section = thrower(wish.seed ?? 1);
  const wanted = Math.round((minutes * tempo) / 4);
  const known = new Map<string, Bar[]>();
  const bars: Bar[] = [];
  for (let i = 0; bars.length < wanted; i += 1) {
    const name = SHAPE[i % SHAPE.length]!;
    const made = (comesBack && known.get(name)) || section(BARS[name]!);
    known.set(name, made);
    bars.push(...made);
  }
  bars.length = wanted;
  const lines: string[] = [];
  for (let from = 0; from < bars.length; from += 4) {
    const four = bars.slice(from, from + 4);
    const end = from + 4 >= bars.length ? ' |]' : ' |';
    const upper = four.map((b) => b.upper).join(' | ') + end;
    lines.push(isPiano ? `[V:1] ${upper}` : upper);
    if (isSung) lines.push(`w: ${four.flatMap((b) => b.words).join(' ')}`);
    if (isPiano) lines.push(`[V:2] ${four.map((b) => b.lower).join(' | ')}${end}`);
  }
  return [
    'X:1',
    `T:A song of ${minutes} minutes`,
    'C:Nobody, a die threw it',
    'M:4/4',
    'L:1/8',
    `Q:1/4=${tempo}`,
    ...(isPiano ? ['%%score {1 2}', 'V:1 clef=treble', 'V:2 clef=bass'] : []),
    'K:C',
    ...lines,
    '',
  ].join('\n');
}
