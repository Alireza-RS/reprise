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

/** Who is seen in each bar while a page plays: the staff of whoever leads, among those who are not switched off. */
export function seenOf(
  sheet: Sheet,
  own: readonly number[],
  silent: readonly number[] = [],
): (readonly number[])[] {
  const staves = sheet.voices.map((_, v) => {
    const staff = staffOf(sheet, v);
    return own.includes(v) && staff.length === own.length ? own : staff;
  });
  // (One array for each staff, so that the same one is known again.)
  const first = staves.map((its) => staves.find((other) => other[0] === its[0])!);
  return leadersOf(sheet, { hops: HOPS, silent }).map((v) => first[v]!);
}

/** How the bars of a piece are laid on lines. */
export interface Laying {
  /** The bars that begin a line where some voices are shown from a bar on to the end of the piece. */
  linesFrom(voices: readonly number[], from: number): readonly number[];
  /** How many lines of them are seen together. */
  linesOf(voices: readonly number[]): number;
}

/** What is seen while nothing plays: the first lines of some voices, from their first note on. */
export function firstView({ bars }: Sheet, voices: readonly number[], laying: Laying): View {
  const begins = bars.findIndex((bar) =>
    voices.some((v) => bar.voices[v]?.some(({ pitches }) => pitches.length > 0)),
  );
  const from = Math.max(0, begins);
  const next = laying.linesFrom(voices, from)[laying.linesOf(voices)] ?? bars.length;
  return { voices, from, to: next - 1 };
}

/**
 * The bars that are looked at while one of them sounds. The line that it stands in is the first, and
 * what comes next stands under it, as many lines of it as are seen at rest, until the last ones are
 * reached. Somebody else who leads for a while is seen in the same way, from where that begins.
 */
export function viewAt(
  seen: readonly (readonly number[])[],
  rest: View,
  bar: number,
  laying: Laying,
): View {
  const voices = seen[bar];
  if (!voices) return rest;
  // (The lines of what is seen at rest stay as they are, all through the piece.)
  const isOwn = voices === rest.voices && bar >= rest.from;
  let from = isOwn ? rest.from : bar;
  if (!isOwn) while (seen[from - 1] === voices) from -= 1;
  const starts = laying.linesFrom(voices, from);
  const lines = laying.linesOf(voices);
  const line = starts.findLastIndex((start) => start <= bar);
  const top = Math.max(0, Math.min(line, starts.length - lines));
  return { voices, from: starts[top]!, to: (starts[top + lines] ?? seen.length) - 1 };
}
