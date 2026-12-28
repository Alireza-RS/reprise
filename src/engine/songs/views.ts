// What is seen of a piece in a few bars of print: while nothing plays its first
// bars, and while it plays the bars that sound, of whoever has the tune in them.
// Notes that nobody follows tell nothing, and neither do the rests of somebody
// who waits.

import { leadersOf } from '../score/lead';
import { hasPickup, type Sheet } from '../score/sheet';

/** Some bars of a page, from the first to the last of them, and the voices that are seen in them. */
export interface View {
  from: number;
  to: number;
  voices: readonly number[];
}

/** The picture does not hop about: somebody has to lead for a while to be shown. */
const HOPS = 5;
/** A part that somebody looks at closely stays in sight while it plays: another one hardly ever offers so much more. */
const LOOKED_AT = 4;

/** The voices on the staff of one of them. */
export const staffOf = ({ voices }: Pick<Sheet, 'voices'>, v: number): number[] =>
  voices.flatMap(({ staff }, other) => (staff === voices[v]!.staff ? [other] : []));

/** What is seen while nothing plays: the first bars in which one of some voices has a note. */
export function firstView(sheet: Sheet, voices: readonly number[], count: number): View {
  const begins = sheet.bars.findIndex((bar) =>
    voices.some((v) => bar.voices[v]?.some(({ pitches }) => pitches.length > 0)),
  );
  const from = Math.max(0, begins);
  // Notes before the first full bar are not counted.
  const more = from === 0 && hasPickup(sheet) ? 1 : 0;
  return { from, to: Math.min(sheet.bars.length, from + count + more) - 1, voices };
}

/** Whose notes are seen: "Violin 2", and "Piano" for both of its hands. Nobody is named where one plays alone. */
export function whoIsSeen({ voices }: Pick<Sheet, 'voices'>, seen: readonly number[]): string {
  const namesOf = (some: readonly number[]) => [
    ...new Set(some.map((v) => voices[v]?.called ?? '')),
  ];
  if (namesOf(voices.map((_, v) => v)).length < 2) return '';
  const names = namesOf(seen);
  const players = [...new Set(names.map((name) => name.replace(/, [^,]*$/, '')))];
  return names.length > 1 && players.length === 1 ? players[0]! : names.join(' and ');
}

/**
 * Who is seen in each bar while a page plays: the staff of whoever leads. A
 * part that somebody looks at closely stays in sight for as long as it has
 * something to play that is worth looking at.
 */
export function seenOf(
  sheet: Sheet,
  rest: View,
  { isLookedAt = false, silent = [] }: { isLookedAt?: boolean; silent?: readonly number[] } = {},
): (readonly number[])[] {
  const stays = isLookedAt ? rest.voices : [];
  const staves = sheet.voices.map((_, v) =>
    rest.voices.includes(v) && (isLookedAt || staffOf(sheet, v).length === rest.voices.length)
      ? rest.voices
      : staffOf(sheet, v),
  );
  // (One array for each staff, so that the same one is known again.)
  const first = staves.map((own) => staves.find((other) => other[0] === own[0])!);
  return leadersOf(sheet, {
    ...{ stays, more: isLookedAt ? LOOKED_AT : 0, hops: HOPS },
    silent: silent.filter((v) => !stays.includes(v)),
  }).map((v) => first[v]!);
}

/**
 * The bars that are looked at while one of them sounds: those that are seen
 * at rest, as long as it is one of them and nobody else leads, and then so
 * many at a time as a page is turned, each page with one player's bars alone.
 */
export function viewAt(
  seen: readonly (readonly number[])[],
  rest: View,
  bar: number,
  turns: number,
): View {
  const voices = seen[bar];
  if (!voices) return rest;
  const isSame = voices === rest.voices;
  if (isSame && bar >= rest.from && bar <= rest.to) return rest;
  let from = bar;
  let to = bar;
  const isFree = (b: number) => seen[b] === voices && !(isSame && b >= rest.from && b <= rest.to);
  while (isFree(from - 1)) from -= 1;
  while (isFree(to + 1)) to += 1;
  const count = to - from + 1;
  const pages = Math.ceil(count / turns);
  const page = Math.floor(((bar - from + 1) * pages - 1) / count);
  return {
    voices,
    from: from + Math.floor((page * count) / pages),
    to: from + Math.floor(((page + 1) * count) / pages) - 1,
  };
}
