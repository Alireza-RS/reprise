// How the taste lab says what it found: in counts a person can picture, and
// always with how easily luck would do the same.

import type { Comparison, Duel, Group, Grouping, Kind, Trial } from '../../engine/taste/judge';

/** "about 4 times in 100". */
export function timesIn(chance: number): string {
  const [of, name] =
    chance >= 0.0995 ? [10, '10'] : chance >= 0.00995 ? [100, '100'] : [1000, '1,000'];
  const times = Math.round(chance * of);
  if (times === 0) return 'less than once in 1,000 times';
  if (times === of) return 'nearly every time';
  return times === 1 ? `about once in ${name} times` : `about ${times} times in ${name}`;
}

export type Weight = 'clear' | 'lead' | 'nothing';

/**
 * What a finding is worth, by how many as striking ones luck alone would make
 * among all that were looked at. One in twenty is the usual limit for calling a
 * finding certain. A lead is what luck would turn up less often than not.
 */
export const weightOf = (byLuck: number): Weight =>
  byLuck < 0.05 ? 'clear' : byLuck < 0.5 ? 'lead' : 'nothing';

export const WEIGHT: Record<Weight, string> = {
  clear: 'Clear',
  lead: 'A lead',
  nothing: 'No more than luck',
};

/** How many findings as striking as this one luck makes, among all that were looked at. */
export const byLuckWords = (byLuck: number, of: number, what: string): string =>
  byLuck < 0.05
    ? `Among ${of} ${what}, luck hardly ever turns up one like this.`
    : `Among ${of} ${what}, luck turns up ${byLuck < 0.95 ? byLuck.toFixed(1) : Math.round(byLuck)} like this on average.`;

/** How often luck parts the two sides as far as they are. */
export const luckDoes = (chance: number): string =>
  `Dealing your verdicts out at random does as much ${timesIn(chance)}.`;

export const KINDS: Record<Kind, { title: string; many: string; by: string }> = {
  record: { title: 'Records', many: 'records', by: 'the record' },
  artist: { title: 'Singers and bands', many: 'singers and bands', by: 'who sings' },
  writer: { title: 'Songwriters', many: 'songwriters', by: 'who wrote it' },
};

/** Whether the likes go by record, by singer or by songwriter. */
export function groupingSays(kind: Kind, { chance }: Grouping): string {
  const { by } = KINDS[kind];
  const luck = `If your verdicts were dealt out at random, they would be as uneven ${timesIn(chance)}.`;
  return chance < 0.05
    ? `Your likes go by ${by}. ${luck}`
    : `No sign that your likes go by ${by}. ${luck}`;
}

export const groupSays = ({ name, liked, songs }: Group): string =>
  liked === songs.length
    ? `${name}: you like all ${liked}.`
    : liked === 0
      ? `${name}: you like none of ${songs.length}.`
      : `${name}: you like ${liked} of ${songs.length}.`;

/** What one comparison comes to, in a sentence. */
export function comparisonSays({ feature, liked, not, gap }: Comparison): string {
  if (feature.isYesNo) {
    const having = (marks: Comparison['liked']) => marks.filter(({ value }) => value === 1).length;
    return `Of the ${liked.length} songs you like, ${having(liked)} ${feature.isYesNo}. Of the ${not.length} others, ${having(not)}.`;
  }
  const times = Math.round(100 * Math.max(gap.higher, 1 - gap.higher));
  if (times <= 52)
    return `Take one song you like and one you do not: the liked one is as often ${feature.more} as ${feature.less}.`;
  const way = gap.higher > 0.5 ? feature.more : feature.less;
  return `Take one song you like and one you do not: the liked one is ${way} ${times} times in 100.`;
}

/** What the model found: enough to foretell verdicts, at least a leaning, or nothing. */
export function foundIn({
  right,
  lazy,
  order,
  against,
}: Trial): 'verdicts' | 'leaning' | 'nothing' {
  if (right > lazy && against.chance < 0.05) return 'verdicts';
  return order.higher > 0.5 && order.chance < 0.05 ? 'leaning' : 'nothing';
}

/** What a model that was tried on hidden songs is worth. */
export function trialSays(trial: Trial): string {
  const { right, lazy, guesses, order } = trial;
  const of = guesses.length;
  const usual = guesses.filter(({ song }) => song.isLiked).length * 2 >= of ? 'liked' : 'not liked';
  const counted = `It foretold ${right} of ${of} verdicts. Saying “${usual}” every time is right for ${lazy}.`;
  const found = foundIn(trial);
  if (found === 'verdicts')
    return `${counted} So it has found something of your taste in the sound.`;
  const worth =
    right > lazy
      ? 'That is ahead by too little to mean much.'
      : 'So as a fortune teller it is of no use yet.';
  return found === 'leaning'
    ? `${counted} ${worth} Still, it leans the right way: take one song you like and one you do not, and it puts them in the right order ${Math.round(order.higher * 100)} times in 100.`
    : `${counted} ${worth} It has found nothing in the sound that foretells your verdict. That is an answer too: what you go by may be the words, the voice or a memory, and none of those can be counted here.`;
}

/** Whether the opening tells the app as much as the whole song. */
export function duelSays({ opening, whole, onlyRight }: Duel): string {
  if (foundIn(opening) === 'nothing' && foundIn(whole) === 'nothing')
    return 'Neither foretells your verdicts, so the app cannot say yet which of the two is worth more.';
  if (onlyRight.chance >= 0.05)
    return 'The difference is no more than luck would make. As far as the app can hear, the opening says as much as the whole song.';
  return onlyRight.whole > onlyRight.opening
    ? 'For the app the whole song says more than its opening.'
    : 'For the app the opening says more than the whole song.';
}
