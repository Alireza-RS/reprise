// What the pages of a solo say about heights, and about an answer.

import { plural } from '../../app/format';
import { besidePiano, centsFrom } from '../../engine/solo/heights';
import type { Answer, Met } from '../../engine/solo/answer';
import type { Flip } from '../../engine/solo/flips';
import type { Phrase } from '../../engine/solo/solo';
import { middle } from '../../engine/voice/line';

/** From so many cents on a height lies between two keys of a piano. (The same as where an answer is judged.) */
export const BETWEEN = 20;
/** A whole answer that lies no further off than this was sung where it was heard, in semitones. */
export const SAME_PLACE = 0.6;
/** So much of the held notes has to be met. */
const ENOUGH = 2 / 3;

/** "half a step", "3 half steps", "2½ half steps", "40 cents". */
export function apartBy(cents: number): string {
  const far = Math.abs(cents);
  if (far < 75) return `${Math.round(far)} cents`;
  const halves = Math.round(far / 50) / 2;
  if (halves === 1) return 'a half step';
  return `${Math.floor(halves)}${halves % 1 ? '½' : ''} half steps`;
}

/** Where a height lies on a piano whose key is the home note. */
export function onPiano(home: number, midi: number): string {
  const cents = centsFrom(home, midi);
  if (cents === 0) return 'The home note: here the phrases come to rest.';
  const { key, off } = besidePiano(cents);
  const where = `${Math.abs(cents)} cents ${cents > 0 ? 'above' : 'below'} the home note.`;
  if (Math.abs(off) < BETWEEN)
    return `${where} A piano has a key there, as near as makes no difference.`;
  const [up, down] = off > 0 ? [100 - off, off] : [-off, 100 + off];
  return `${where} It lies between two keys of a piano: ${down} above the one at ${Math.abs(key - (off > 0 ? 0 : 100))}, and ${up} below the next.`;
}

const PLACES = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
const placeOf = (i: number, all: number): string =>
  all === 1
    ? 'The held note'
    : i === all - 1 && all > 2
      ? 'The last held note'
      : `The ${PLACES[i] ?? `${i + 1}th`} held note`;

/** What to say of a note that was not met. */
function aboutNote({ outcome, off, isPianos }: Met, name: string): string {
  if (outcome === 'missing') return `${name} was left out, or you stayed on the one beside it.`;
  const far = apartBy(off);
  if (isPianos)
    return `${name}: you sang the note of a piano. The singer’s lies ${far} ${off < 0 ? 'higher' : 'lower'}, between two keys.`;
  return `${name} was ${far} too ${off < 0 ? 'low' : 'high'}.`;
}

export interface Told {
  head: string;
  more: string;
  isRight: boolean;
  isClean: boolean;
  /** The steps were right, or nearly, and all of it lay somewhere else. */
  isElsewhere: boolean;
}

/** What an answer came to, in words. The note that is worth the most is named, and no more than one. */
export function toldOf(phrase: Phrase, answer: Answer): Told {
  const { notes, met, by, breaths, lengthMs } = answer;
  const all = notes.length;
  const share = all > 0 ? met / all : 1;
  const isElsewhere = Math.abs(by) > SAME_PLACE;
  const isEnough = share >= ENOUGH;
  const says: string[] = [];
  const longest = notes
    .map((note, i) => ({ note, i, long: phrase.notes[i]!.to - phrase.notes[i]!.from }))
    .filter(({ note }) => note.outcome !== 'met')
    .sort((a, b) => b.long - a.long)[0];
  if (isElsewhere)
    says.push(
      `All of it lay ${apartBy(by * 100)} ${by > 0 ? 'higher' : 'lower'} than you heard it. Of the steps between the notes ${met === all ? 'every one was' : `${met} of ${all} were`} right.`,
    );
  else {
    if (longest) says.push(aboutNote(longest.note, placeOf(longest.i, all)));
    if (Math.abs(by) >= 0.2)
      says.push(
        `All of it lay ${apartBy(by * 100)} ${by > 0 ? 'higher' : 'lower'}. The steps between the notes count here, so that is no mistake.`,
      );
  }
  if (breaths > 0 && !isElsewhere)
    says.push(
      `You breathed ${breaths === 1 ? 'once' : `${breaths} times`} where the singer goes on.`,
    );
  const slow = lengthMs / (phrase.seconds * 1000 - 340);
  if (slow > 1.5 || slow < 0.6)
    says.push(
      `You took ${(lengthMs / 1000).toFixed(1)} seconds over it, the singer ${(phrase.seconds - 0.34).toFixed(1)}. That is up to you.`,
    );
  return {
    head: isElsewhere
      ? 'The same phrase, in another place.'
      : all === 0
        ? 'You sang it through. No note is held in it for long enough to be measured.'
        : met === all
          ? all === 1
            ? 'The held note was where the singer has it.'
            : 'Every held note was where the singer has it.'
          : `${met} of ${plural(all, 'held note')} ${met === 1 ? 'was' : 'were'} where the singer has ${met === 1 ? 'it' : 'them'}.`,
    more: says.join(' '),
    isRight: isEnough && !isElsewhere,
    isClean: share >= 0.9 && !isElsewhere,
    isElsewhere,
  };
}

const thousandths = (flips: readonly Flip[]) =>
  Math.round(middle(flips.map(({ lengthMs }) => lengthMs)) / 5) * 5;
const high = (flips: readonly Flip[]) => apartBy(100 * middle(flips.map(({ up }) => up)));

/** From so many flips on they are a tahrir, and are spoken of. */
export const TAHRIR = 3;

/** The flips of the singer, and those of the learner beside them. Never right or wrong. */
export function aboutFlips(singers: readonly Flip[], own: readonly Flip[] | null): string | null {
  if (singers.length < TAHRIR) return null;
  const theirs = `The singer’s voice flips ${singers.length} times in this phrase, about ${high(singers)} up, for ${thousandths(singers)} thousandths of a second each.`;
  if (!own) return theirs;
  if (own.length === 0)
    return `${theirs} Yours went through without a flip. That is no mistake: the tune comes first.`;
  return `${theirs} Yours flipped ${own.length === 1 ? 'once' : `${own.length} times`}, about ${high(own)} up, for ${thousandths(own)}.`;
}
