// What the page about the sentences of a tune says. A number in it is counted
// from the notes of the piece when the page is opened: nothing here says how
// anything sounds.

import { listed } from '../../app/format';
import type { Ending, Phrase, Phrases } from './phrasing';

const COUNTS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'] as const;
/** A small number in words, as a text has it. */
const count = (n: number): string => COUNTS[n] ?? String(n);
const Count = (n: number): string => count(n).charAt(0).toUpperCase() + count(n).slice(1);

const nth = (n: number): string => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
const beats = (n: number): string => `${Math.round(n * 100) / 100} ${n === 1 ? 'beat' : 'beats'}`;

/** Where a note stands in the scale of the piece: "the home note", "the 2nd note of the scale". */
export const standingOf = ({ step }: Ending): string =>
  step === 1
    ? 'the home note'
    : step === null
      ? 'a note that the scale has not'
      : `the ${nth(step)} note of the scale`;

/** Whether a sentence ends on the home note. */
export const isClosed = ({ last }: Phrase): boolean => last.step === 1;

export interface Said {
  /** What the five steps are called. */
  titles: readonly string[];
  breath: readonly string[];
  /** What the app found, said once the learner has pressed. */
  found: string;
  four: readonly string[];
  counted: string;
  two: readonly string[];
  ask: string;
  /** What is counted of the two endings, said once the learner has answered. */
  told: string;
  pair: readonly string[];
  plan: string;
  all: readonly string[];
}

/** Everything the page says, or nothing where the file of the piece is not as the page knows it. */
export function saidOf(ode: Phrases): Said | null {
  const [first, second, third, fourth] = ode.phrases;
  if (!first || !second || !third || !fourth || ode.phrases.length !== 4) return null;
  // A question and its answer: they begin alike, and only the second comes home.
  if (second.likeFirst === 0 || second.likeFirst >= second.notes) return null;
  if (isClosed(first) || !isClosed(second) || isClosed(third) || fourth.sameAs < 0) return null;
  const n = ode.phrases.length;
  const lengths = new Set(ode.phrases.map(({ bars }) => bars[1] - bars[0] + 1));
  const lasts = new Set(ode.phrases.map(({ last }) => last.beats));
  const closed = ode.phrases.flatMap((phrase, place) => (isClosed(phrase) ? [place + 1] : []));
  const comesHome = ode.phrases.every((phrase) => isClosed(phrase) === (phrase.under.step === 1));
  return {
    titles: [
      'Where does it breathe?',
      `${Count(n)} sentences`,
      'Two endings',
      'Question and answer',
      `With all ${count(ode.voices)} voices`,
    ],
    breath: [
      `This is the tune of the “Ode to Joy” by Beethoven: ${ode.bars} bars, set for ${count(ode.voices)} voices. For now only the highest voice is heard, and it has the tune.`,
      'A tune is not one long thread. It comes in pieces about a breath long, as speech comes in sentences. Play it, and press the button each time you feel that a sentence has just come to its end. Do not think about it for long.',
    ],
    found: `The app looked for the long notes of the tune: a note after which the tune waits at least twice as long as it usually does. It found ${count(n)} of them, in bars ${listed(ode.phrases.map(({ bars }) => String(bars[1])))}, and so it counts ${count(n)} sentences.`,
    four: [
      `Counted by its long notes, the tune has ${count(n)} sentences${lengths.size === 1 ? `, each of them ${count([...lengths][0]!)} bars long` : ''}. Hear them one by one, and listen for how each of them ends.`,
    ],
    counted: `Counted from the notes: from one note to the next the tune usually waits ${beats(ode.usual)}${lasts.size === 1 ? `, and the last note of every sentence lasts ${beats([...lasts][0]!)}` : ''}.`,
    two: [
      `Sentences 1 and 2 begin with the same ${second.likeFirst} notes. Only the last ${second.notes - second.likeFirst} are different. Hear both, and then only their endings.`,
    ],
    ask: 'After which of the two could the tune stop for good?',
    told: `Counted from the notes: sentence 1 ends on ${first.last.name}, and sentence 2 on ${second.last.name}. The page of this tune is written in ${ode.home} ${ode.mode}, so ${ode.home} is its home note, and ${first.last.name} is ${standingOf(first.last)}. Musicians call an ending away from the home note *open*, and an ending on it *closed*.`,
    pair: [
      'Two sentences that begin alike, the first with an open ending and the second with a closed one, belong together like a question and its answer. Musicians call such a pair a *period*, each of its sentences a *phrase*, and the ending of a phrase a *cadence*.',
      `Then the tune goes on. Sentence 3 ${
        third.likeFirst === 0
          ? 'does not begin like the first: it is something else'
          : `has only the first ${third.likeFirst} notes of the first`
      }. It ends open, on ${third.last.name}${third.last.key === ode.lowest ? ', the lowest note of the whole tune' : ''}. Sentence 4 has the very same ${fourth.notes} notes as sentence ${fourth.sameAs + 1}.`,
    ],
    plan: `So the plan of these ${ode.bars} bars is: a question, its answer, something else, and the answer once more. It is in small what the page “What comes back” shows on a whole movement.`,
    all: [
      `Now all ${count(ode.voices)} voices. Under the tune the others go along. Musicians call the lowest of them the *bass*.`,
      `Counted at the last note of each sentence, the lowest voice is on ${listed(
        ode.phrases.map(({ under }, place) => `${under.name} under sentence ${place + 1}`),
      )}.${
        comesHome
          ? ` ${ode.home} is home. So the lowest voice comes home under ${closed.length === 1 ? 'sentence' : 'sentences'} ${listed(closed.map(String))}, where the tune does, and under no other.`
          : ''
      }`,
      'Hear it with everybody, and at each ending listen once to the top and once to the bottom. The player at the foot of the page has a switch for each staff.',
    ],
  };
}

/** A press a little after the end of a sentence still belongs to it: so late, in seconds. */
const LATE = 1;

/** Holds presses against the endings of the sentences. `upTo` is how far the tune was played. */
export function endingsPressed(
  ode: Phrases,
  presses: readonly number[],
  upTo: number,
): { caught: { phrase: Phrase; wasPressed: boolean; wasReached: boolean }[]; elsewhere: number } {
  const inside = (at: number, { lastAt, span }: Phrase) => at >= lastAt && at <= span.to + LATE;
  return {
    caught: ode.phrases.map((phrase) => ({
      phrase,
      wasPressed: presses.some((at) => inside(at, phrase)),
      wasReached: upTo >= phrase.lastAt,
    })),
    elsewhere: presses.filter((at) => !ode.phrases.some((phrase) => inside(at, phrase))).length,
  };
}
