// The words of the ear games: what is asked, what to listen for, what a level
// means, and what a miss was about.

import type { ComponentChildren } from 'preact';
import { plural } from '../../app/format';
import type { DrillResult } from '../../drills/types';
import type { GameId, Question } from '../../engine/ear/games';
import { INTERVALS } from '../../engine/music/intervals';

export interface GameWords {
  /** What the game is called on the page with all of them, and what it is good for. */
  name: string;
  good: string;
  ask: (level: number) => string;
  /** What to listen for, said the first time. */
  how: ComponentChildren;
  /** What stands on the button of an answer, beside which others. */
  answer: (id: string, beside: readonly string[]) => string;
  /** What to call the sound of an answer where it can be tried out first. */
  sample?: (id: string) => string;
  /** One line for each level, easiest first. */
  levels: readonly string[];
  /** What it was, after a miss. */
  was: (question: Question, said: string, level: number) => ComponentChildren;
  /** What stands beside the loudspeaker on the buttons that let a miss be heard. */
  proof: (answer: string, question: Question) => string;
}

/** Every distance by the name that musicians give it, short enough for a button. */
const DISTANCES: Readonly<Record<number, string>> = {
  1: 'minor 2nd',
  2: 'major 2nd',
  3: 'minor 3rd',
  4: 'major 3rd',
  5: '4th',
  6: 'tritone',
  7: '5th',
  8: 'minor 6th',
  9: 'major 6th',
  10: 'minor 7th',
  11: 'major 7th',
  12: 'octave',
};

const full = (keys: number) => INTERVALS[keys]!.name;
const a = (words: string) => `${/^[aeiou]/.test(words) ? 'an' : 'a'} ${words}`;
const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** How far apart two notes are, in keys, also where it is less than one. */
export function apartWords(keys: number): string {
  if (keys >= 1) return plural(keys, 'key');
  const part = { 0.5: 'half a key', 0.25: 'a quarter of a key', 0.125: 'an eighth of a key' };
  return part[keys as keyof typeof part] ?? `${Math.round(keys * 100)} hundredths of a key`;
}

const FIRST_SECOND: Readonly<Record<string, string>> = { first: 'The first', second: 'The second' };

/** What a round came to, and what comes next. */
export function roundWords(
  round: Pick<DrillResult, 'correct' | 'wrong' | 'total' | 'level'>,
  /** The level that will be offered the next time. */
  next: number,
  levels: readonly string[],
  /** Whether the last questions of a lost round came from an easier level. */
  isEased = false,
): string {
  const { correct, wrong = 0, total: of = 0, level = 1 } = round;
  const line = levels[next - 1]!.charAt(0).toLowerCase() + levels[next - 1]!.slice(1);
  const said = correct
    ? [wrong > 0 ? `${of - wrong} of ${of}: through, with a slip.` : `All ${of} right.`]
    : [`${of - wrong} of ${of} right.`];
  if (isEased) said.push('The last ones were a level easier, to end on sounds you can tell.');
  if (next > level) said.push(`Next comes level ${next}: ${line}.`);
  else if (next < level) said.push(`Next time an easier one, level ${next}: ${line}.`);
  else if (!correct) said.push('This level comes round again.');
  return said.join(' ');
}

export const WORDS: Readonly<Record<GameId, GameWords>> = {
  higher: {
    name: 'Higher or lower',
    good: 'The beginning of everything else: which way a tune goes.',
    ask: () => 'Which of the two notes is higher?',
    how: 'You hear two notes, one after the other. Whatever sounds is swinging back and forth, and in the higher note it swings faster.',
    answer: (id) => FIRST_SECOND[id]!,
    levels: [
      'Seven keys apart, or more',
      'Three to five keys apart',
      'One or two keys apart',
      'Half a key apart',
      'A quarter of a key apart',
      'An eighth of a key apart',
    ],
    was: ({ right, was }) => (
      <>
        <strong>{FIRST_SECOND[right]}</strong> was higher, by{' '}
        {apartWords(Math.abs(was.second! - was.first!))}. In the slide you can follow it{' '}
        {was.second! > was.first! ? 'up' : 'down'} from one to the other.
      </>
    ),
    proof: () => 'The slide',
  },
  'step-jump': {
    name: 'Step or jump',
    good: 'How tunes move. Hearing it makes reading and singing them easier.',
    ask: (level) =>
      level === 4
        ? 'The last two notes of this tune: a step or a jump?'
        : 'From the first note to the second: a step or a jump?',
    how: 'A tune goes either to the next note of its scale, a step, or past at least one of them, a jump. A step sounds like one stair. A jump leaves a gap that you could fill.',
    answer: (id) => (id === 'step' ? 'A step' : 'A jump'),
    levels: [
      'Wide jumps, a fifth or more',
      'Middling jumps, a fourth to a sixth',
      'The smallest jump there is, a third',
      'At the end of a short tune',
    ],
    was: ({ right, was }) =>
      right === 'jump' ? (
        <>
          It was a <strong>jump</strong>: past {plural(was.between!, 'note')} of the scale. Listen
          to the two again, and then to every note on the way.
        </>
      ) : (
        <>
          It was a <strong>step</strong>: no note of the scale lies between the two. Compare it with
          a jump from the same note.
        </>
      ),
    proof: (answer, { right }) =>
      answer !== right
        ? `A ${answer} from there`
        : right === 'jump'
          ? 'The jump, then all on the way'
          : 'The step',
  },
  interval: {
    name: 'Name the distance',
    good: 'The words of tunes. Once you know them by ear, you can write down what you hear.',
    ask: () => 'How far apart are the notes?',
    how: 'A distance is counted in notes of the scale, with both ends: from C to E is a third, because C, D and E are three.',
    // A third is called major only where it could be a minor one as well.
    answer: (id, beside) => {
      const { number } = INTERVALS[Number(id)]!;
      const isOnly = beside.filter((one) => INTERVALS[Number(one)]!.number === number).length === 1;
      return isOnly
        ? DISTANCES[Number(id)]!.replace(/^(major|minor) /, '')
        : DISTANCES[Number(id)]!;
    },
    levels: ['One after the other, going up', 'One after the other, up or down', 'Both at once'],
    was: ({ right }, said) => (
      <>
        That was <strong>{a(full(Number(right)))}</strong>, {plural(Number(right), 'key')}. You said{' '}
        {a(full(Number(said)))}, {plural(Number(said), 'key')}.
      </>
    ),
    proof: (answer) => capital(full(Number(answer))),
  },
  mode: {
    name: 'Major or minor',
    good: 'The first thing most people hear in a song, long before they can name it.',
    ask: (level) =>
      level === 5
        ? 'Is this tune in major or in minor?'
        : level === 4
          ? 'Are these chords in major or in minor?'
          : 'Is this chord major or minor?',
    how: 'The two differ in a single note. The middle note of the home chord lies one key lower in minor. Hear both a few times, one right after the other, until you know the difference.',
    answer: (id) => (id === 'major' ? 'Major' : 'Minor'),
    levels: [
      'One chord, note by note',
      'One chord, all at once',
      'A chord with any of its notes at the bottom',
      'Four chords in a row',
      'A tune without chords',
    ],
    was: ({ right }, _said, level) => (
      <>
        It was <strong>{right}</strong>. The middle note of its home chord lies{' '}
        {right === 'major' ? 'four' : 'three'} keys above the lowest.
        {level === 4 && right === 'minor'
          ? ' The third of these chords is a major one, as in most songs in minor. What counts is the chord it begins and ends on.'
          : ''}
      </>
    ),
    proof: (answer, { right }) => (answer === right ? 'The home chord' : `The same in ${answer}`),
  },
  meter: {
    name: 'Three or four',
    good: 'Tells a waltz from everything else, and shows where a bar begins.',
    ask: () => 'Do the beats come in threes or in fours?',
    how: 'One beat of every bar weighs more than the others. Find that one, and count from it to the next.',
    answer: (id) => (id === '3' ? 'Threes' : 'Fours'),
    levels: [
      'A low note on every first beat',
      'Every first beat a little louder',
      'Only the chord changes on the first beat',
    ],
    was: ({ right }) => (
      <>
        They came in <strong>{right === '3' ? 'threes' : 'fours'}</strong>. Hear the same chords
        again, with the count.
      </>
    ),
    proof: (answer, { right }) =>
      `${answer === '3' ? 'Threes' : 'Fours'}, ${answer === right ? 'counted' : 'to compare'}`,
  },
  pace: {
    name: 'Slower or faster than 100',
    good: 'Gives you a measure for speed that you carry with you.',
    ask: () => 'Is the beat slower or faster than 100 a minute? The clicks are the beat.',
    how: 'A hundred beats a minute is about an unhurried walk, one step to a beat. Hear it a few times and walk along on the spot. That is your measure.',
    answer: (id) => (id === 'slower' ? 'Slower' : 'Faster'),
    sample: () => 'Hear 100',
    levels: ['Far away from 100', 'About 25 away', 'About 15 away', 'About 8 away'],
    was: ({ was }) => (
      <>
        It was <strong>{was.bpm}</strong>, {was.bpm! > 100 ? 'faster' : 'slower'}. Hear 100 and then
        this one again.
      </>
    ),
    proof: (answer) => (answer === 'pace' ? 'A hundred' : 'This one'),
  },
  swing: {
    name: 'Straight or swung',
    good: 'What makes swing sound like swing, and a march like a march.',
    ask: () => 'Are the notes between the beats straight or swung?',
    how: 'The clicks are the beats, and there is a note between every two of them. Straight, it lies exactly in the middle. Swung, it comes late: long, short, long, short.',
    answer: (id) => (id === 'straight' ? 'Straight' : 'Swung'),
    levels: [
      'Swung two to one, as in most swing',
      'Swung a little less, about three to two',
      'Only just swung, four to three',
    ],
    was: ({ right, was }) =>
      right === 'straight' ? (
        <>
          It was <strong>straight</strong>: every note between two beats lay exactly in the middle.
        </>
      ) : (
        <>
          It was <strong>swung</strong>: the first half of each beat was{' '}
          {was.ratio === 2 ? 'twice' : `${was.ratio!.toFixed(1)} times`} as long as the second.
        </>
      ),
    proof: (answer, { right }) =>
      answer === right ? `${capital(answer)}, as it was` : `The same notes ${answer}`,
  },
  bright: {
    name: 'Brighter or darker',
    good: 'The difference between a trumpet and a flute, and between two pressings of a record.',
    ask: () => 'Which of the two sounds is brighter?',
    how: 'Both are the same note and equally strong. But every note is a bundle of vibrations, slow ones and fast ones. In the brighter sound the fast ones are stronger: it is nearer to an “ee” than to an “oo”.',
    answer: (id) => FIRST_SECOND[id]!,
    levels: [
      'More than twice as bright',
      'Two thirds brighter',
      'A third brighter',
      'A seventh brighter',
    ],
    was: ({ right }) => (
      <>
        <strong>{FIRST_SECOND[right]}</strong> was brighter. Hear them in turn: dark, bright, dark,
        bright.
      </>
    ),
    proof: () => 'Both in turn',
  },
  busy: {
    name: 'Calm or busy',
    good: 'How much is going on in a song, whatever its beat.',
    ask: () => 'In which of the two do more notes begin?',
    how: 'You hear two short stretches, equally long. Do not count. Listen to how crowded each of them is.',
    answer: (id) => FIRST_SECOND[id]!,
    levels: [
      'Nearly three times as many notes',
      'Twice as many',
      'Eleven notes against seven',
      'Ten notes against eight',
    ],
    was: ({ was }) => (
      <>
        The first had <strong>{plural(was.first!, 'note')}</strong>, the second{' '}
        <strong>{was.second}</strong>, in the same time.
      </>
    ),
    proof: (answer) => FIRST_SECOND[answer]!,
  },
};
