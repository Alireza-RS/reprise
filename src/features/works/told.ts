// What the page about the returns of a tune says. A number in it is counted
// from the notes of the piece when the page is opened: nothing here says how
// anything sounds.

import { listed } from '../../app/format';
import { SPRING_POEM } from '../../content/works';
import type { Coming, Gap, Shape, Time } from './returning';

/** "5 keys lower", by how many piano keys something is moved. */
export const keysMoved = (by: number): string =>
  `${Math.abs(by)} ${Math.abs(by) === 1 ? 'key' : 'keys'} ${by < 0 ? 'lower' : 'higher'}`;

/** "Bars 28 to 31". */
export const barsOf = ([from, to]: readonly [number, number]): string =>
  from === to ? `Bar ${from}` : `Bars ${from} to ${to}`;

/** "beat 3 of bar 10": where something begins, the first beat of a bar being 1. */
const beatOf = ({ first }: Time): string =>
  `beat ${Math.round((first.beats + 1) * 100) / 100} of bar ${first.bar}`;

/** How the tune stands at one of its times, by the place of that time among them. */
export function standing({ again }: Time, place: number): string {
  const { kind, moved, kept, of } = again;
  if (place === 0) return 'The tune, for the first time';
  if (kind === 'same') return `The tune: the same ${of} notes`;
  if (kind === 'moved') return `The tune, every note ${keysMoved(moved)}`;
  if (kind === 'changed') return 'Its rhythm and its ups and downs, with steps of other sizes';
  return `Most of the tune: ${kept} of its ${of} notes`;
}

/** What a stretch without the tune is, by its place among them. */
export function lying(gap: Gap, place: number, shape: Shape): string {
  if (place === 0) return 'The first half of the opening tune, twice';
  const who =
    gap.resting.length === 0
      ? `all ${shape.parts} parts play in it`
      : `only ${listed(gap.playing)} ${gap.playing.length === 1 ? 'plays' : 'play'} in it`;
  const poem = SPRING_POEM[place - 1];
  return `Something else: ${who}.${poem ? ` In the poem: ${poem}.` : ''}`;
}

/** The first of the times at which the tune stands in a given way. */
const firstOf = (shape: Shape, kind: Time['again']['kind']): Time | undefined =>
  shape.times.find(({ again }, place) => place > 0 && again.kind === kind);

export interface Told {
  /** What the five steps are called. */
  titles: readonly string[];
  opening: readonly string[];
  /** What is counted of the two halves, said after they have been heard. */
  halves: string;
  back: readonly string[];
  /** What is said when the question of the second step has been answered. */
  wasSecond: string;
  plan: readonly string[];
  term: string;
  blind: readonly string[];
  versions: readonly string[];
  /** The times that the last step holds side by side, what each button says, and what is counted of each. */
  held: readonly { time: Time; hear: string; counted: string }[];
}

/** Everything the page says, or nothing where the file of the piece is not as the page knows it. */
export function toldOf(shape: Shape): Told | null {
  const [first, second] = shape.opening.times;
  const [birds] = shape.gaps.slice(1);
  const back = shape.comings[0];
  const moved = firstOf(shape, 'moved');
  const changed = firstOf(shape, 'changed');
  if (!first || !second || !birds || !back || !moved || !changed || !shape.firstAgain) return null;
  const minutes = Math.round(shape.piece.seconds / 60);
  const { notes } = shape;
  return {
    titles: [
      'A tune in two halves',
      'It comes back',
      'The plan of the movement',
      'Now without the plan',
      'The same tune, and not the same',
    ],
    opening: [
      `The first movement of “Spring” lasts about ${minutes} minutes. It begins with a tune that all ${shape.parts} parts play, and this page is about what the rest of the movement does with that tune.`,
      'The tune has two halves, and each of them is played twice: the first half, the first half again, the second half, the second half again. Hear them, and listen for the place where the second half begins.',
    ],
    halves: `Counted from the notes: the second time, the first half has ${shape.firstAgain.kept} of its ${shape.firstAgain.of} notes, and the second half all ${second.again.kept} of its ${notes}. The second half begins on ${beatOf(first)}, and its second time on ${beatOf(second)}.`,
    back: [
      `Then something else happens: from bar ${birds.bars[0]} to bar ${birds.bars[1]}, ${
        birds.resting.length === 0
          ? `all ${shape.parts} parts play, and nobody has the tune`
          : `only ${listed(birds.playing)} play, and none of them has the tune`
      }. That is the birdsong of the first subject.`,
      'Hear the end of it and what follows. Listen for the moment at which you know again where you are in the piece, and ask yourself what tells you.',
    ],
    wasSecond: `It was the second half: the same ${notes} notes as in bars ${first.bars[0]} to ${first.bars[1]}, ${back.times.length === 1 ? 'once and not twice' : `${back.times.length} times`}. The first half stands ${shape.firstTimes} times in the whole movement${shape.firstTimes === 2 ? `, both of them at the beginning: after bar ${first.bars[0] - 1} it never comes again` : ''}.`,
    plan: [
      'Here is the whole movement on one line, from left to right. The dark places are where the tune stands, and everything else is something other than the tune.',
      `With the concerto a poem was printed. It tells, in this order, how ${listed([...SPRING_POEM])}. Between the times of the tune lie ${shape.gaps.length - 1} stretches of something else, in the same order.`,
    ],
    term: 'Musicians call a tune that keeps coming back like this a *ritornello*, which is Italian for “little return”, and what lies between its returns the *episodes*. The whole plan, a tune for everybody in turns with something else, is ritornello form.',
    blind: [
      `The plan is put away. The movement plays from the end of the opening, and you press the button each time the tune is back: it comes back ${shape.comings.length} times. Afterwards the plan is shown again, with your presses on it.`,
      'The app cannot know what you heard. It only knows when you pressed.',
    ],
    versions: [
      'In two of its returns the tune stands on other notes than the first time. Hear all three one after the other, and listen for what stays and what does not.',
    ],
    held: [
      {
        time: first,
        hear: `The first time (${barsOf(first.bars).toLowerCase()})`,
        counted: `${barsOf(first.bars)}: the ${notes} notes of the tune.`,
      },
      {
        time: moved,
        hear: barsOf(moved.bars),
        counted: `${barsOf(moved.bars)}: every one of its ${moved.again.of} notes is ${keysMoved(moved.again.moved)} than the first time. So every step from one note to the next is as large as it was: the tune has been moved as a whole.`,
      },
      {
        time: changed,
        hear: barsOf(changed.bars),
        counted: `${barsOf(changed.bars)}: the rhythm of the tune, and it goes up and down at the same places. But ${changed.again.kept} of its ${changed.again.of} notes are ${keysMoved(changed.again.moved)} than the first time and the other ${changed.again.of - changed.again.kept} are not, so some of its steps are of another size.`,
      },
    ],
  };
}

/** What a press of the button was worth: which coming back of the tune it fell into, if any. */
export interface Pressed {
  coming: Coming;
  /** How many seconds after the tune began the first press came. Null where there was none. */
  after: number | null;
  /** Whether the movement was played as far as this. */
  wasReached: boolean;
}

/** A press a little before the first note counts: so early, in seconds. */
const EARLY = 0.3;

/** Holds the presses against the places where the tune came back. `upTo` is how far the movement was played. */
export function pressesOf(
  shape: Shape,
  presses: readonly number[],
  upTo: number,
): { caught: Pressed[]; elsewhere: number[] } {
  const inside = (at: number, { span }: Coming) => at >= span.from - EARLY && at <= span.to;
  return {
    caught: shape.comings.map((coming) => {
      const first = presses.find((at) => inside(at, coming));
      return {
        coming,
        after: first === undefined ? null : Math.max(0, first - coming.span.from),
        wasReached: upTo >= coming.span.to - EARLY,
      };
    }),
    elsewhere: presses.filter((at) => !shape.comings.some((coming) => inside(at, coming))),
  };
}
