// What the pages about the lines of a piece say. A number in them is counted
// from the notes of the piece when the page is opened: nothing here says how
// anything sounds.

import { listed } from '../../app/format';
import { noteName } from '../../engine/music/notes';
import type { Kind } from '../../engine/works/which';
import type { Birdsong, Counted } from './birdsong';

const ORDER = ['first', 'second', 'third', 'fourth', 'fifth'] as const;

/** "the first bird", by its place in the order in which they come in. */
export const bird = (place: number): string => `the ${ORDER[place] ?? 'next'} bird`;
export const Bird = (place: number): string => `The ${ORDER[place] ?? 'next'} bird`;

/** How a part of the piece is spoken of in a sentence: "the cello". */
const spoken = (name: string): string => `the ${name.charAt(0).toLowerCase()}${name.slice(1)}`;

/** The lowest and the highest key of a line, for after "between": "E5 and E6". */
const reach = ({ low, high }: Counted): string => `${noteName(low)} and ${noteName(high)}`;

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** One step of the way through the birdsong. */
export interface WalkStep {
  title: string;
  text: readonly string[];
  /** Which of the lines play when the step is heard, by their place in the order of coming in. */
  heard: readonly number[];
  /** What the button says that plays them. */
  hear: string;
  /** Another thing to hear at this step, and what its button says. */
  also?: { heard: readonly number[]; hear: string };
  /** Whether a line can be brought forward here. */
  canLean?: boolean;
  /** The step is about the bars after the birdsong. */
  isAfter?: boolean;
}

/** The way through the birdsong: one bird, two, the listener's attention, three, and then the three as one. */
export function walkOf(song: Birdsong): WalkStep[] {
  const [first, second, third] = song.lines;
  if (!first || !second || !third) return [];
  const [firstAfter, secondAfter, thirdAfter] = song.linesAfter;
  const steps: WalkStep[] = [
    {
      title: 'One bird alone',
      text: [
        `A good half minute from the first movement of “Spring” by Vivaldi, printed in 1725. With the concerto came a poem, and its second line says what happens here: the birds greet the spring with happy song.`,
        `${song.lines.length === 3 ? 'Three' : song.lines.length} violins play it and nobody else${
          song.resting.length > 0
            ? `: ${listed(song.resting.map(spoken))} ${song.resting.length === 1 ? 'has' : 'have'} no note in these bars`
            : ''
        }. Begin with one of the three. Hear it until you would know it again: what it does, and when.`,
      ],
      heard: [0],
      hear: `Hear ${bird(0)} alone`,
    },
    {
      title: 'Add the second',
      text: [
        `${Bird(1)} is the same kind of instrument, and it plays in the same region: the first moves between ${reach(first)}, the second between ${reach(second)}. So the two signs that sort most instruments, the colour of the sound and how high it is, are of little use here.`,
        `What is left is where each one sits, and *when* each one plays. The first of these needs headphones or two loudspeakers. For the second, look at the picture. Of the ${second.moments} notes that ${bird(1)} begins in this stretch, ${second.withFirst} begin at a moment at which the first begins one too. The others begin in between: a block of the second row seldom begins under the beginning of a block of the first.`,
      ],
      heard: [0, 1],
      hear: 'Hear the two together',
      also: { heard: [1], hear: `Hear ${bird(1)} alone` },
    },
    {
      title: 'Move your attention',
      text: [
        'Nothing in the sound changes now. You do. Play the two again and stay with the first bird from beginning to end, as if the other were somebody talking at the next table. Then play them once more and stay with the second.',
        'When you lose your bird, bring it forward: the other one steps back and is still there. Then take the help away again.',
        'Musicians call each of them a *line*, or a *voice* even when no one sings, and music in which several lines go their own ways *polyphony*.',
      ],
      heard: [0, 1],
      hear: 'Hear the two together',
      canLean: true,
    },
    {
      title: 'Add the third',
      text: [
        `${Bird(2)} comes in last. It moves between ${reach(third)}, where the others are. With the third it gets hard, and not only for you: asked how many lines were playing in music of a single colour of sound, trained musicians were mostly right up to three, and from four on they often counted too few.`,
        'Stay with each of the three in turn, with help and then without. The picture shows who has what.',
      ],
      heard: [0, 1, 2],
      hear: 'Hear all three',
      canLean: true,
    },
  ];
  if (firstAfter && secondAfter && thirdAfter)
    steps.push({
      title: 'The same three as one',
      text: [
        song.resting.length > 0
          ? `These are the bars that follow. ${capital(listed(song.resting.map(spoken)))} ${song.resting.length === 1 ? 'plays in them too and is' : 'play in them too and are'} switched off here, so that you hear the same three parts.`
          : 'These are the bars that follow, with the same three parts.',
        `${
          song.isOneAfter
            ? `Now the first and the third play the very same notes, all ${thirdAfter.moments} of them.`
            : `Now ${thirdAfter.withFirst} of the ${thirdAfter.moments} notes of the third begin together with a note of the first.`
        } The second plays other notes, and ${secondAfter.withFirst} of its ${secondAfter.moments} begin together with a note of the first. Listen for three lines as you did before.`,
        'What begins together and moves together tends to be taken for one thing. That is how the many tones inside a single note of a violin are one note to you. In these bars the three violins do the same. In the birdsong they seldom begin together, and that is what an ear has to pull them apart by.',
      ],
      heard: [0, 1, 2],
      hear: 'Hear these bars',
      isAfter: true,
    });
  return steps;
}

/** What the game asks at each level, and what it says of an answer. */
export const WHICH = {
  name: 'Which line?',
  good: 'A few bars of the birdsong of “Spring”. One of the three violins comes in, drops out, or is not there at all.',
  levels: [
    'One of them comes in on the way',
    'One of them drops out on the way',
    'One of them is missing from the start',
  ],
  ask: {
    in: 'Which of them comes in on the way?',
    out: 'Which of them drops out on the way?',
    gone: 'Which of them is missing?',
  } satisfies Record<Kind, string>,
  how: 'You hear a few bars of the birdsong of “Spring” by Vivaldi. Two of its three violins play, and the third comes in on the way: say which one it is. First hear each of them alone, so that you know who is who.',
  was: (kind: Kind, name: string): string =>
    kind === 'in'
      ? `It was ${name} that came in.`
      : kind === 'out'
        ? `It was ${name} that dropped out.`
        : `It was ${name} that was missing.`,
} as const;
