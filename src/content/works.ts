// How a piece works: the subjects of this part of the app, and the stretches
// of real pieces on which they are heard. A stretch is named by the bars of
// its printed page, so that it stays where it is whatever the app learns to
// play better. What is said about a stretch is counted from its notes when
// the page is opened (see engine/works), and tests/works.test.ts holds the
// counts against the file.

import type { Place } from '../engine/works/lines';

/** A stretch of a piece from the free list. */
export interface Stretch {
  /** The number of the piece at Mutopia, and which of its movements, the first being 0. */
  piece: string;
  page: number;
  from: Place;
  to: Place;
}

/**
 * The birdsong of Vivaldi's "Spring", first movement. The solo violin begins
 * it on the third beat of bar 13, over the last chord of the opening tune, and
 * from the next beat on nobody plays but three violins: that is where the
 * stretch begins. It ends before the upbeat on which everybody comes back,
 * half a beat before bar 28.
 */
export const BIRDS: Stretch = {
  piece: '301',
  page: 0,
  from: { bar: 13, beats: 3 },
  to: { bar: 27, beats: 3.5 },
};

/** The bars right after it: the same three violins, and now they have one tune between them. */
export const AFTER_THE_BIRDS: Stretch = {
  piece: '301',
  page: 0,
  from: { bar: 27, beats: 3.5 },
  to: { bar: 31, beats: 0 },
};

/** A stretch in which a tune stands, and the line of the piece that has it. */
export interface Tune extends Stretch {
  /** The part of the piece, by the number of its voice on the page. */
  line: string;
}

/**
 * The tune that the first movement of "Spring" keeps coming back to: the
 * second half of its opening tune, where it stands for the first time. It
 * runs from the first beat of bar 7 to the note on the first beat of bar 10,
 * and the first violins have it.
 */
export const SPRING_TUNE: Tune = {
  piece: '301',
  page: 0,
  line: '1',
  from: { bar: 7, beats: 0 },
  to: { bar: 10, beats: 0.5 },
};

/** The first half of the opening tune: three bars, without the upbeat into the next. */
export const SPRING_FIRST_HALF: Tune = {
  piece: '301',
  page: 0,
  line: '1',
  from: { bar: 1, beats: 0 },
  to: { bar: 3, beats: 3.5 },
};

/**
 * What the poem tells of that was printed with the concerto, in its order.
 * The stretches between the returns of the tune come in the same order.
 */
export const SPRING_POEM = [
  'the birds greet the spring',
  'the streams run',
  'thunder and lightning',
  'the birds sing again',
] as const;

/**
 * The tune of the "Ode to Joy" in a setting for four voices: sixteen bars, and
 * the highest voice has the tune.
 */
export const ODE: Pick<Tune, 'piece' | 'page' | 'line'> = { piece: '528', page: 0, line: '0' };

/** What a listener has to learn to hear in a piece, beyond what its notes are made of. */
export interface Subject {
  id: string;
  title: string;
  /** What it is, in a sentence or two, without a word that has not been explained. */
  text: string;
  /** What musicians call it. */
  term: string;
  /** Whether there is something to hear and do. What is not there yet says so. */
  isBuilt: boolean;
}

export const SUBJECTS: readonly Subject[] = [
  {
    id: 'lines',
    title: 'Several tunes at once',
    text: 'Three violins play at the same time, and you can follow one of them. How an ear pulls one wave of sound apart, and what a composer does to help it or to stop it.',
    term: 'Lines, or voices. Music made of several of them is polyphony, and the craft of writing it is counterpoint.',
    isBuilt: true,
  },
  {
    id: 'sentences',
    title: 'Musical sentences',
    text: 'A tune comes in pieces a breath long. One of them asks, the next one answers, and each ends more or less finally, like a comma or a full stop.',
    term: 'Phrases, and the cadences that end them.',
    isBuilt: true,
  },
  {
    id: 'tension',
    title: 'Tension and release',
    text: 'Why one moment of a piece asks for another, and where the answer comes. What a composer holds back, and for how long.',
    term: 'Dissonance and resolution, and on a larger scale the build-up to a high point.',
    isBuilt: false,
  },
  {
    id: 'idea',
    title: 'The small idea a tune grows from',
    text: 'A handful of notes that you would know again anywhere. A piece repeats it, moves it up or down, turns it over and takes it apart, and so it holds together.',
    term: 'A motif, and what is done with it: sequence, inversion, development.',
    isBuilt: false,
  },
  {
    id: 'shape',
    title: 'What comes back',
    text: 'The plan of a whole piece: what returns, what is new, and how you know where you are in it. “Spring” keeps coming back to its opening tune between the birds, the streams and the storm.',
    term: 'Form: verse and chorus, ritornello, theme and variations, sonata.',
    isBuilt: true,
  },
  {
    id: 'away',
    title: 'Leaving home',
    text: 'In the middle of a piece another note becomes the one that everything leans on, and later the first one takes that place again.',
    term: 'Modulation: a change of key.',
    isBuilt: false,
  },
  {
    id: 'roles',
    title: 'Who plays what',
    text: 'Who has the tune, who carries it from below, who fills the room between them, and what changes when another instrument takes the tune over.',
    term: 'Texture and orchestration. The lowest line is the bass, and it is a tune of its own.',
    isBuilt: false,
  },
  {
    id: 'changed',
    title: 'The same piece, changed',
    text: 'What can be altered in a piece while it stays itself, and what cannot. How a tune is dressed up, and how somebody rewrites Vivaldi nearly three hundred years later.',
    term: 'Variation, ornament and arrangement.',
    isBuilt: false,
  },
];
