// Who plays and who sings each voice of a page, by what its file said of it and
// how high its notes lie.

import { calledIn, namesOfStaves, partsAmong, type StaffSays } from './names';
import { heard } from './pen';
import { playersOf, spanOf, sungAmong, type Instrument, type Span } from './players';
import type { Sheet } from './sheet';

/** Where the notes of each voice lie. */
function spansOf(sheet: Sheet): Span[] {
  const keys: number[][] = sheet.voices.map(() => []);
  for (const { midi, place } of heard(sheet, 0)) keys[place.voice]?.push(...midi);
  return keys.map(spanOf);
}

/** Whether a page says anything of those who play it. */
const saysWho = ({ voices }: Sheet): boolean =>
  voices.some(({ name, program }) => name || program !== undefined);

/** Who plays each voice. Null is the piano, which also plays a page that says nothing of anybody. */
export function playersOfSheet(sheet: Sheet): (Instrument | null)[] {
  if (!saysWho(sheet)) return sheet.voices.map(() => null);
  return playersOf(sheet.voices, spansOf(sheet), sheet.title);
}

/** Which voices are sung. */
export const sungIn = (sheet: Sheet): boolean[] => sungAmong(sheet.voices, spansOf(sheet));

/** What there is to say of whoever has a voice. */
const staffSays =
  (sheet: Sheet, players: readonly (Instrument | null)[], sung: boolean[]) =>
  (v: number): StaffSays => ({
    ...sheet.voices[v]!,
    plays: players[v] ?? null,
    isSung: sung[v] ?? false,
  });

/** What everybody on a page is called, voice by voice: the voices of one part have the same name. */
export function namesIn(
  sheet: Sheet,
  players = playersOfSheet(sheet),
  sung = sungIn(sheet),
): string[] {
  const { heads, lanes } = partsAmong(sheet.voices, players);
  const names = namesOfStaves(heads.map(staffSays(sheet, players, sung)));
  return lanes.map((lane) => names[lane]!);
}

/**
 * A page whose players have been given their names. It is done once, with the
 * whole page there: who is the second violin does not change with the part that
 * is learned first.
 */
export function withNames(sheet: Sheet): Sheet {
  if (!saysWho(sheet)) return sheet;
  const players = playersOfSheet(sheet);
  const { heads, lanes } = partsAmong(sheet.voices, players);
  const names = calledIn(heads.map(staffSays(sheet, players, sungIn(sheet))));
  return {
    ...sheet,
    voices: sheet.voices.map((voice, v) => ({ ...voice, called: names[lanes[v]!]! })),
  };
}
