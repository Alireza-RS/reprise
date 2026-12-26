// How the page says why a song is there, what the app had expected of it, and
// how good its guesses are.

import { listed, plural } from '../../app/format';
import type { Trial } from '../../engine/next/model';
import type { PlayList, Span } from '../../engine/next/plays';
import type { Because, Catch, Count, Tip } from '../../engine/next/tips';
import { timesIn } from '../taste/words';

/** "57 in 100". */
export const inHundred = (share: number): string => `${Math.round(share * 100)} in 100`;
const shareOf = ({ liked, of }: Count) => (of > 0 ? liked / of : 0);

/** Who sings a song and who wrote it, as far as that is known. */
export function byLine({ singers, writers, year }: Tip): string {
  const some = (names: readonly string[], most: number) =>
    names.length > most ? `${names.slice(0, most).join(', ')} and others` : listed(names);
  return [
    singers.length > 0 && `Sung by ${some(singers, 2)}.`,
    writers.length > 0 && `Written by ${some(writers, 3)}.`,
    year !== null && `${year}.`,
  ]
    .filter(Boolean)
    .join(' ');
}

const songsSaid = ({ titles, of, played }: Because): string => {
  const more = of + played - titles.length;
  return more > 0
    ? `${titles.join(', ')} and ${plural(more, 'more song')} that you know`
    : `${listed(titles)}, which you know`;
};

/**
 * Why a song is there, before its verdict: what it has in common with songs
 * somebody has judged, and not how those came out. Otherwise the reason would
 * lean on the verdict.
 */
export function whySays({ because }: Tip): string {
  const tie = (kind: Because['kind']) => because.find((one) => one.kind === kind);
  const [writers, singers, kinds, time] = [
    tie('writers'),
    tie('singers'),
    tie('kinds'),
    tie('time'),
  ];
  const said: string[] = [];
  if (writers) said.push(`${listed(writers.by)} also wrote ${songsSaid(writers)}.`);
  if (singers)
    said.push(
      `${listed(singers.by)} also ${singers.by.length === 1 ? 'sings' : 'sing'} ${songsSaid(singers)}.`,
    );
  if (said.length === 0 && kinds)
    said.push(`Of the same kind (${listed(kinds.by)}): ${songsSaid(kinds)}.`);
  if (said.length === 0 && time) said.push(`From about the same time: ${songsSaid(time)}.`);
  return said.join(' ');
}

const LIKED_BY: Record<Because['kind'], (by: string) => string> = {
  writers: (by) => `by ${by}`,
  singers: (by) => `that ${by} sings`,
  kinds: (by) => `of the kind ${by}`,
  time: () => 'from about that time',
};

/** What the app had expected, once the verdict is there. */
export function expectedSays(
  { isQuestion, chance, usual, because }: Tip,
  isLiked: boolean,
): string {
  const [first] = because;
  const which = first && LIKED_BY[first.kind](listed(first.by));
  const ground = !first
    ? ''
    : first.of > 0
      ? ` You liked ${first.liked} of the ${plural(first.of, 'song')} ${which} that you had judged.`
      : ` ${plural(first.played, 'song')} ${which} ${first.played === 1 ? 'is' : 'are'} among those you play most.`;
  if (isQuestion)
    return `This one was the question among the five: the app knew least what you would say, and learns most from it.${ground}`;
  const chances = `It had put your liking it at about ${inHundred(chance)}, against ${inHundred(usual)} for any other song.`;
  return `${isLiked ? 'As the app expected.' : 'Not what the app expected.'} ${chances}${ground}`;
}

/** What came of hiding records and guessing them. `leftOut` songs are on records of which nothing is liked. */
export function trialSays({ all, put, luck }: Trial, leftOut: number): string {
  const tried = `Tried on ${all.of} songs you have judged, one record hidden at a time`;
  const without =
    leftOut > 0
      ? ` (${leftOut} more are on records of which you like nothing. They are left out: they are easy to tell, and any guess would look good beside them.)`
      : '';
  if (put.of === 0)
    return `${tried}, the app would have put none of them forward: so far nothing in your verdicts tells it more than your usual share. The five are other songs by the writers of songs you like, and no more than that.${without}`;
  if (put.of < 5)
    return `${tried}, the app would have put only ${put.of} of them forward. That is too few to say how good its guesses are.${without}`;
  const worth =
    luck < 0.05
      ? 'That is more than luck.'
      : luck < 0.1
        ? 'That is a lead and no proof.'
        : 'So take the five as songs by writers you know, and not as a forecast.';
  return `${tried}: the app would have put ${put.of} of them forward, and you like ${put.liked} of those, ${inHundred(shareOf(put))}. Of all of them you like ${inHundred(shareOf(all))}. Songs drawn blindly do as well ${timesIn(luck)}. ${worth}${without}`;
}

export const CATCH: Record<Catch, string> = {
  voice: 'the moment the voice comes in',
  instruments: 'which instruments play',
  mode: 'whether it is in major or in minor',
  tempo: 'how fast the beat goes: tap along with it',
};

const MONTHS =
  'January February March April May June July August September October November December'.split(
    ' ',
  );

/** "all time", "2026", "December 2026". */
export function spanSays(span: Span): string {
  if (span === 'ever') return 'all time';
  const [year, month] = span.split('-');
  return month ? `${MONTHS[Number(month) - 1]} ${year}` : year!;
}

export const listSays = ({ span, songs }: PlayList): string =>
  `Most played, ${spanSays(span)}: ${plural(songs.length, 'song')}`;
