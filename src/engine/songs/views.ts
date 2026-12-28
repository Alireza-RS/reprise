// What is seen of a piece in a few bars of print: while nothing plays its first
// bars, and while it plays the bars that sound, of whoever has the tune in them.
// Notes that nobody follows tell nothing, and neither do the rests of somebody
// who waits.

import { leadersOf } from '../score/lead';
import type { Sheet, SheetVoice } from '../score/sheet';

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

/** Whose notes are seen: "Violin 2", and "Piano" for both of its hands. Nobody is named where one plays alone. */
export function whoIsSeen(
  { voices }: { voices: readonly Pick<SheetVoice, 'called'>[] },
  seen: readonly number[],
): string {
  const namesOf = (some: readonly number[]) => [
    ...new Set(some.map((v) => voices[v]?.called ?? '')),
  ];
  if (namesOf(voices.map((_, v) => v)).length < 2) return '';
  const names = namesOf(seen);
  const players = [...new Set(names.map((name) => name.replace(/, [^,]*$/, '')))];
  return names.length > 1 && players.length === 1 ? players[0]! : names.join(' and ');
}

/** Somebody who plays in a piece: both hands of a piano are one player's. */
export interface Player {
  name: string;
  voices: readonly number[];
}

/** Everybody whose notes can be looked at. Nobody where one plays alone, or where nothing is known of them. */
export function playersIn(
  voices: readonly Pick<SheetVoice, 'staff' | 'brace' | 'called'>[],
): Player[] {
  const own = new Map<string, number[]>();
  voices.forEach(({ staff, brace }, v) => {
    const whose = brace === undefined ? `staff ${staff}` : `brace ${brace}`;
    own.set(whose, [...(own.get(whose) ?? []), v]);
  });
  const all = [...own.values()].map((its) => ({ name: whoIsSeen({ voices }, its), voices: its }));
  return all.every(({ name }) => name) ? all : [];
}

/**
 * Who is seen in each bar while a page plays: the staff of whoever leads. A
 * part that somebody looks at closely stays in sight for as long as it has
 * something to play that is worth looking at.
 */
export function seenOf(
  sheet: Sheet,
  own: readonly number[],
  { isLookedAt = false, silent = [] }: { isLookedAt?: boolean; silent?: readonly number[] } = {},
): (readonly number[])[] {
  const stays = isLookedAt ? own : [];
  const staves = sheet.voices.map((_, v) =>
    own.includes(v) && (isLookedAt || staffOf(sheet, v).length === own.length)
      ? own
      : staffOf(sheet, v),
  );
  // (One array for each staff, so that the same one is known again.)
  const first = staves.map((its) => staves.find((other) => other[0] === its[0])!);
  return leadersOf(sheet, {
    ...{ stays, more: isLookedAt ? LOOKED_AT : 0, hops: HOPS },
    silent: silent.filter((v) => !stays.includes(v)),
  }).map((v) => first[v]!);
}

/** How the bars of a piece are laid on pages. */
export interface Paging {
  /** The bars that begin a line where some voices are shown from a bar on to the end of the piece. */
  linesFrom(voices: readonly number[], from: number): readonly number[];
  /** How many lines of them there are on a page. */
  linesOf(voices: readonly number[]): number;
}

/** What is seen while nothing plays: the first page of some voices, from their first note on. */
export function firstView({ bars }: Sheet, voices: readonly number[], paging: Paging): View {
  const begins = bars.findIndex((bar) =>
    voices.some((v) => bar.voices[v]?.some(({ pitches }) => pitches.length > 0)),
  );
  const from = Math.max(0, begins);
  const next = paging.linesFrom(voices, from)[paging.linesOf(voices)] ?? bars.length;
  return { voices, from, to: next - 1 };
}

/**
 * The bars that are looked at while one of them sounds: those that are seen at
 * rest, as long as it is one of them and nobody else leads, and then one page
 * after the other, each with one player's bars alone. Every page is full, also
 * where somebody leads only for a moment, and the last one.
 */
export function viewAt(
  seen: readonly (readonly number[])[],
  rest: View,
  bar: number,
  paging: Paging,
): View {
  const voices = seen[bar];
  if (!voices) return rest;
  const isSame = voices === rest.voices;
  if (isSame && bar >= rest.from && bar <= rest.to) return rest;
  let from = bar;
  const isFree = (b: number) => seen[b] === voices && !(isSame && b >= rest.from && b <= rest.to);
  while (isFree(from - 1)) from -= 1;
  const starts = paging.linesFrom(voices, from);
  const lines = paging.linesOf(voices);
  const line = starts.findLastIndex((start) => start <= bar);
  const first = Math.max(0, Math.min(line - (line % lines), starts.length - lines));
  return { voices, from: starts[first]!, to: (starts[first + lines] ?? seen.length) - 1 };
}
