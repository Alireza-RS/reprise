// The words that stand above the notes and are not sung. Most of them say what
// a piece is about, or how somebody should feel. A few say who plays, and
// those change what is heard.

import { isAccent, isLetter, SUDDEN, type LoudSign } from './loudness';
import { barLength, eventTicks, type Sheet } from './sheet';

/** Words above a voice, and where they stand, in ticks from the beginning of the page. */
export interface Said {
  at: number;
  says: string;
}

/** From where to where, in ticks from the beginning of the page. */
export interface Stretch {
  from: number;
  to: number;
}

/** One player of the group goes on by themselves, or the others come in again. */
const ALONE = /^(\d\.? ?)?sol[oi]\b/i;
const ALL = /^(tutti|ripieno|a ?2|a ?due|all[ei]?|zu 2)\b/i;
/** Several words may stand at one note: "B, Solo". */
const isSaid = (says: string, what: RegExp): boolean =>
  says.split(', ').some((one) => what.test(one));

/** What stands above each voice of a page. */
export function saidIn(sheet: Sheet): Said[][] {
  const out: Said[][] = sheet.voices.map(() => []);
  let start = 0;
  for (const bar of sheet.bars) {
    bar.voices.forEach((events, voice) => {
      let at = start;
      for (const event of events) {
        if (event.says) out[voice]!.push({ at, says: event.says });
        at += eventTicks(event);
      }
    });
    start += barLength(bar);
  }
  return out;
}

/** The stretches of a voice in which one player of its group has it alone: from "Solo" to "Tutti". */
export function aloneIn(said: readonly Said[]): Stretch[] {
  const out: Stretch[] = [];
  for (const { at, says } of said) {
    const isOpen = out.at(-1)?.to === Infinity;
    if (isSaid(says, ALONE) && !isOpen) out.push({ from: at, to: Infinity });
    else if (isSaid(says, ALL) && isOpen) out.at(-1)!.to = at;
  }
  return out;
}

/** All the letters that a page has where an orchestra is only soft, as an echo, or loud. */
const TERRACES: ReadonlySet<string> = new Set(['pp', 'p', 'f']);
const NEW_PASSAGE = /^(\d\.? ?)?sol[oi]\b|^(tutti|ripieno)\b/i;

/**
 * How loud each voice of a page is to be, by its signs and its words. In Vivaldi's day a page had a letter where an
 * echo is soft, and none where it is over: whoever played knew that "Solo" and "Tutti" begin something new, which is
 * as loud as ever. Later composers have wedges and more kinds of letters, and mean what they do not write.
 */
export function levelsOf(
  signs: readonly (readonly LoudSign[])[],
  said: readonly (readonly Said[])[],
): (readonly LoudSign[])[] {
  const isPlain = signs
    .flat()
    .every(({ name }) => TERRACES.has(name) || name === SUDDEN || isAccent(name));
  if (!isPlain) return [...signs];
  return signs.map((own, voice) => {
    const anew = said[voice]!.filter(
      ({ at, says }) =>
        isSaid(says, NEW_PASSAGE) && !own.some((one) => one.at === at && isLetter(one.name)),
    );
    return [...own, ...anew.map(({ at }) => ({ at, until: at, name: 'mf' }))];
  });
}
