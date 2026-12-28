// The signs around the notes, one by one: what each looks like, what it asks
// for, and what it is most easily taken for. The lessons say why
// (content/lessons/signs.ts). This is what the practice asks, what the page of
// signs lists, and how a sign is found in the text of a song.

import type { Instrument } from '../engine/score/players';

/** Notes as the text of a song writes them, and which of them has the sign. */
interface Line {
  notes: readonly string[];
  at: number | 'all';
  meter?: string;
}

interface Told {
  id: string;
  /** What it looks like. */
  name: string;
  /** What books call it. */
  book: string;
  /** What whoever plays does about it. */
  asks: string;
  lesson: string;
  /** The signs it is a stronger, a longer or a mixed form of. They come first. */
  rests?: readonly string[];
  /** How it stands in the text of a song. */
  inText: RegExp;
}

/** A sign at a note, or around some. */
export interface Sign extends Told {
  /** What the text has before the note, or before each of them. */
  before?: string;
  /** What it has before the first of them and behind the last. */
  around?: readonly [string, string];
  on: Line;
  /** The signs that it is taken for. */
  near: readonly string[];
  /** Wrong ideas of it, where no other sign comes close. */
  wrong?: readonly string[];
  /** Those of them that it can be told from by ear. */
  apart?: readonly string[];
  /** It changes nothing that is heard: it is there for whoever plays. */
  isSilent?: boolean;
  who?: Instrument;
}

/** A sign that sends whoever plays elsewhere on the page. */
export interface WaySign extends Told {
  /** Pages of a few bars to find the way through: one note for each bar. */
  pages: readonly string[];
}

// (Under a note in a space, a dot or a line has a space for itself as well. Under a G it would lie on a line.)
const ROW: Line = { notes: ['A', 'A', 'A', 'A'], at: 2 };
const STEPS: Line = { notes: ['G', 'A', 'B', 'G'], at: 2 };
const CURVED: Line = { notes: ['E', 'F', 'A', 'F'], at: 'all' };
const FIGURE: Line = { notes: ['F', 'A', 'F'], at: 1, meter: '3/4' };
const CHORD: Line = { notes: ['F', '[FAc]', 'F'], at: 1, meter: '3/4' };

export const SIGNS: readonly Sign[] = [
  {
    id: 'dot',
    name: 'Dot at the head',
    book: 'staccato',
    asks: 'Let go early. The rest of its time is silence.',
    lesson: 'touch',
    before: '.',
    on: ROW,
    near: ['line', 'accent', 'fermata', 'hat'],
    apart: ['line', 'fermata', 'trill'],
    inText: /\.[[_^=A-Ga-g]|!staccato!|!wedge!/,
  },
  {
    id: 'line',
    name: 'Line at the head',
    book: 'tenuto',
    asks: 'Hold it for all of its time.',
    lesson: 'touch',
    before: '!tenuto!',
    on: ROW,
    near: ['dot', 'accent', 'fermata', 'sfz'],
    apart: ['dot', 'fermata', 'trill'],
    inText: /!tenuto!/,
  },
  {
    id: 'accent',
    name: 'Wedge at the head, >',
    book: 'accent',
    asks: 'Strike it harder than the notes around it.',
    lesson: 'touch',
    before: '!accent!',
    on: ROW,
    near: ['line', 'dot', 'breath', 'fermata'],
    inText: /!(accent|>|emphasis)!/,
  },
  {
    id: 'hat',
    name: 'Hat at the head, ^',
    book: 'marcato',
    asks: 'Strike it much harder than the others, more than with a >.',
    lesson: 'touch',
    before: '!marcato!',
    on: ROW,
    near: ['dot', 'line', 'fermata', 'breath'],
    rests: ['accent'],
    inText: /!(marcato|\^)!/,
  },
  {
    id: 'sfz',
    name: 'The letters sf or sfz',
    book: 'sforzando',
    asks: 'One sudden blow, however soft the notes around it are.',
    lesson: 'touch',
    before: '!sfz!',
    on: ROW,
    near: ['line', 'fermata', 'dot', 'trill'],
    rests: ['accent'],
    inText: /!s?fz?!/,
  },
  {
    id: 'slur',
    name: 'Curve over several notes',
    book: 'slur, legato',
    asks: 'One breath or one stroke of the bow. Only the first note begins anew.',
    lesson: 'slur',
    around: ['(', ')'],
    on: CURVED,
    near: ['dotted-slur', 'line', 'dot'],
    who: 'violin',
    inText: /\((?!\d)/,
  },
  {
    id: 'dotted-slur',
    name: 'Dots under a curve',
    book: 'portato',
    asks: 'On one breath or stroke, but each note gently set apart.',
    lesson: 'slur',
    before: '.',
    around: ['(', ')'],
    on: CURVED,
    near: ['slur', 'dot', 'line'],
    rests: ['dot', 'slur'],
    who: 'violin',
    inText: /\((?!\d)[^)]*\.[[_^=A-Ga-g]/,
  },
  {
    id: 'fermata',
    name: 'Arch with a dot',
    book: 'fermata',
    asks: 'Stop the count and hold it, until somebody goes on.',
    lesson: 'waiting',
    before: '!fermata!',
    on: STEPS,
    near: ['line', 'breath', 'dot', 'accent'],
    apart: ['dot', 'trill', 'tremolo'],
    inText: /!(inverted)?fermata!/,
  },
  {
    id: 'breath',
    name: 'Comma above the lines',
    book: 'breath mark',
    asks: 'Take a breath at the end of the note before. The beat goes on.',
    lesson: 'waiting',
    before: '!breath!',
    on: STEPS,
    near: ['fermata', 'dot', 'line', 'accent'],
    inText: /!(breath|shortphrase|mediumphrase|longphrase)!/,
  },
  {
    id: 'little',
    name: 'Little notes',
    book: 'grace notes',
    asks: 'Quickly, just before the big note, which stays on its beat.',
    lesson: 'ornaments',
    before: '{GB}',
    on: FIGURE,
    near: ['trill', 'turn', 'tremolo', 'upper'],
    apart: ['trill', 'tremolo', 'dot'],
    inText: /\{[^}]+\}/,
  },
  {
    id: 'trill',
    name: 'The letters tr',
    book: 'trill',
    asks: 'To and fro with the note above it, for as long as it lasts.',
    lesson: 'ornaments',
    before: '!trill!',
    on: FIGURE,
    near: ['upper', 'turn', 'tremolo', 'lower'],
    apart: ['tremolo', 'upper', 'little'],
    rests: ['little'],
    inText: /!trill!/,
  },
  {
    id: 'upper',
    name: 'Short wave',
    book: 'upper mordent',
    asks: 'Once up and back: the note, the one above it, the note.',
    lesson: 'ornaments',
    before: '!uppermordent!',
    on: FIGURE,
    near: ['lower', 'trill', 'turn', 'tremolo'],
    apart: ['trill', 'tremolo', 'dot'],
    rests: ['little'],
    inText: /!(uppermordent|pralltriller)!/,
  },
  {
    id: 'lower',
    name: 'Short wave with a stroke',
    book: 'mordent',
    asks: 'Once down and back: the note, the one below it, the note.',
    lesson: 'ornaments',
    before: '!lowermordent!',
    on: FIGURE,
    near: ['upper', 'trill', 'turn', 'tremolo'],
    apart: ['trill', 'tremolo', 'dot'],
    rests: ['upper'],
    inText: /!(lowermordent|mordent)!/,
  },
  {
    id: 'turn',
    name: 'Curl lying on its side',
    book: 'turn',
    asks: 'Once around it: the note above, the note, the one below, the note.',
    lesson: 'ornaments',
    before: '!turn!',
    on: FIGURE,
    near: ['upper', 'lower', 'trill', 'little'],
    apart: ['trill', 'tremolo', 'dot'],
    rests: ['upper'],
    inText: /!(turn|roll)!/,
  },
  {
    id: 'rolled',
    name: 'Upright wave at a chord',
    book: 'arpeggio',
    asks: 'One note of the chord after the other, from the lowest up.',
    lesson: 'ornaments',
    before: '!arpeggio!',
    on: CHORD,
    near: ['tremolo', 'trill', 'fermata', 'line'],
    apart: ['dot', 'tremolo', 'line'],
    inText: /!arpeggio!/,
  },
  {
    id: 'tremolo',
    name: 'Strokes through the stem',
    book: 'tremolo',
    asks: 'The same note again and again, in short ones, until its time is over.',
    lesson: 'ornaments',
    before: '!//!',
    on: FIGURE,
    near: ['trill', 'dot', 'accent', 'rolled'],
    apart: ['trill', 'line', 'dot'],
    inText: /!\/{1,4}!/,
  },
  {
    id: 'sharp',
    name: 'Little fence, ♯',
    book: 'sharp',
    asks: 'One key higher than the plain note, up to the next bar line.',
    lesson: 'accidentals',
    before: '^',
    on: { notes: ['G', 'A', 'F', 'G'], at: 2 },
    near: ['flat', 'natural', 'double-sharp', 'double-flat'],
    inText: /(?<!\^)\^[A-Ga-g]/,
  },
  {
    id: 'flat',
    name: 'Narrow b, ♭',
    book: 'flat',
    asks: 'One key lower than the plain note, up to the next bar line.',
    lesson: 'accidentals',
    before: '_',
    on: { notes: ['c', 'A', 'B', 'A'], at: 2 },
    near: ['sharp', 'natural', 'double-flat', 'double-sharp'],
    inText: /(?<!_)_[A-Ga-g]/,
  },
  {
    id: 'natural',
    name: 'Little box with two legs, ♮',
    book: 'natural',
    asks: 'The plain note again, whatever has raised or lowered it before.',
    lesson: 'accidentals',
    before: '=',
    on: { notes: ['_B', 'A', 'B', 'c'], at: 2 },
    near: ['sharp', 'flat', 'double-sharp', 'double-flat'],
    rests: ['sharp', 'flat'],
    inText: /=[A-Ga-g]/,
  },
  {
    id: 'double-sharp',
    name: 'Little x before the head',
    book: 'double sharp',
    asks: 'Two keys higher than the plain note.',
    lesson: 'accidentals',
    before: '^^',
    on: { notes: ['G', 'A', 'F', 'G'], at: 2 },
    near: ['sharp', 'natural', 'double-flat', 'flat'],
    rests: ['sharp'],
    inText: /\^\^[A-Ga-g]/,
  },
  {
    id: 'double-flat',
    name: 'Two narrow b, ♭♭',
    book: 'double flat',
    asks: 'Two keys lower than the plain note.',
    lesson: 'accidentals',
    before: '__',
    on: { notes: ['c', 'A', 'B', 'A'], at: 2 },
    near: ['flat', 'natural', 'double-sharp', 'sharp'],
    rests: ['flat'],
    inText: /__[A-Ga-g]/,
  },
  {
    id: 'triplet',
    name: 'A 3 over three notes',
    book: 'triplet',
    asks: 'Three in the time of two, all of them equally long.',
    lesson: 'triplet',
    around: ['(3', ''],
    on: { notes: ['B/', 'c/', 'B/'], at: 'all', meter: '1/4' },
    near: [],
    wrong: [
      'Play these notes three times.',
      'Three in the time of three, only a little faster.',
      'Hold the last of them for three beats.',
    ],
    inText: /\(3/,
  },
  {
    id: 'finger',
    name: 'A number at one note',
    book: 'fingering',
    asks: 'Play it with this finger: 1 is the thumb, 5 the little finger. On a guitar 1 is the finger next to the thumb.',
    lesson: 'triplet',
    before: '!3!',
    on: ROW,
    near: [],
    wrong: [
      'Play this note three times.',
      'Hold it for three beats.',
      'Three in the time of two, all of them equally long.',
    ],
    isSilent: true,
    inText: /![0-5]!/,
  },
];

export const WAY_SIGNS: readonly WaySign[] = [
  {
    id: 'repeat',
    name: 'Two dots at a thick line',
    book: 'repeat sign',
    asks: 'Once more, from the dots that face these, or else from the beginning.',
    lesson: 'way',
    pages: ['C | E | G | c :|', 'C | E |: G | F :| C |]', '|: C | E :: G | F :|'],
    inText: /:\||::/,
  },
  {
    id: 'endings',
    name: 'Brackets with a 1 and a 2',
    book: 'first and second ending',
    asks: 'The 1 is for the first round, the 2 for the second, in its place.',
    lesson: 'way',
    pages: ['C | E | G |1 D :|2 C |]', 'C |: E | F |1 G :|2 A | c |]'],
    rests: ['repeat'],
    inText: /(\||\[)[12]/,
  },
  {
    id: 'dacapo',
    name: 'D.C. al Fine',
    book: 'da capo',
    asks: 'Back to the very beginning, and from there to the word Fine.',
    lesson: 'way',
    pages: [
      'C | E | "^Fine"C | F | G | "^D.C. al Fine"D |]',
      'C | G | "^Fine"C | F | "^D.C. al Fine"G |]',
    ],
    rests: ['repeat'],
    inText: /"\^[^"]*(\bD\. ?C\b|[Dd]a capo)/,
  },
  {
    id: 'segno',
    name: 'D.S. and the sign like an S',
    book: 'dal segno, coda',
    asks: 'Back to the sign, and on to Fine, or to the cross and from there to the tail.',
    lesson: 'way',
    pages: [
      'C | !segno!E | "^Fine"C | G | "^D.S. al Fine"F |]',
      'C | !segno!E | F/"^To Coda"!coda!A/ | G | "^D.S. al Coda"A | !coda!C |]',
    ],
    rests: ['dacapo'],
    inText: /"\^[^"]*(\bD\. ?S\b|[Dd]al segno)|!segno!/,
  },
];

/** All of them, in the order in which sessions bring them in. */
const ORDER = [
  ...['dot', 'line', 'accent', 'repeat', 'slur', 'fermata', 'sharp', 'flat', 'natural', 'hat'],
  ...[
    'endings',
    'breath',
    'triplet',
    'finger',
    'little',
    'trill',
    'sfz',
    'dotted-slur',
    'dacapo',
    'rolled',
  ],
  ...['upper', 'lower', 'turn', 'tremolo', 'segno', 'double-sharp', 'double-flat'],
];
const BY_ID = new Map<string, Sign | WaySign>(
  [...SIGNS, ...WAY_SIGNS].map((sign) => [sign.id, sign]),
);
export const ALL_SIGNS: readonly (Sign | WaySign)[] = ORDER.map((id) => BY_ID.get(id)!);

export const isWaySign = (sign: Sign | WaySign): sign is WaySign => 'pages' in sign;
export const signById = (id: unknown): Sign | WaySign | undefined => BY_ID.get(String(id));

/** A line of notes with a sign, as the text of a song has it. It can stand at the notes of another sign, to be told from it. */
export function lineWith(sign: Sign, { notes, at, meter = '4/4' }: Line = sign.on): string {
  const { before = '', around: [open, close] = ['', ''] } = sign;
  const isAll = at === 'all' || !!sign.around;
  const row = notes.map((note, i) => (isAll || i === at ? before + note : note)).join(' ');
  return `X:1\nM:${meter}\nL:1/4\nK:C\n${open}${row}${close} |]\n`;
}

/** The same notes without it. */
export const lineWithout = ({ on: { notes, meter = '4/4' } }: Sign): string =>
  `X:1\nM:${meter}\nL:1/4\nK:C\n${notes.join(' ')} |]\n`;

/** A page of bars with one long note each. */
export const pageText = (bars: string): string => `X:1\nM:4/4\nL:1/1\nK:C\n${bars}\n`;

/** The signs that stand at some notes of a song. (The words over them and the names of chords are none.) */
export const signsAt = (text: string): string[] => {
  const notes = text.replace(/"[^"]*"/g, '');
  return ALL_SIGNS.filter((sign) => !isWaySign(sign) && sign.inText.test(notes)).map(
    ({ id }) => id,
  );
};
/** The signs in the text of a whole song that send whoever plays elsewhere. */
export const waySignsIn = (text: string): string[] =>
  WAY_SIGNS.filter(({ inText }) => inText.test(text)).map(({ id }) => id);
