// Putting the signs for loud and soft on a page. A letter holds from its note
// on. A wedge reaches from one note to another one, or lies under a single note
// that swells. What they are worth when the page is played is in loudness.ts.

import { besides, eventAt, setSigns, type Place } from './edit';
import { FADES, GROWS, isLetter, type LoudLetter } from './loudness';
import type { Sheet } from './sheet';

/** The signs at a note, one by one, in ABC writing: "!p!", "!trill!", ".". */
const signsAt = (sheet: Sheet, at: Place): string[] =>
  eventAt(sheet, at)?.signs?.match(/![^!]+!|[^!]/g) ?? [];
const written = (name: string) => `!${name}!`;
const isWritten = (sign: string) => isLetter(sign.slice(1, -1));

/** The letter that stands at a note. */
export const letterAt = (sheet: Sheet, at: Place): LoudLetter | undefined =>
  signsAt(sheet, at).find(isWritten)?.slice(1, -1) as LoudLetter | undefined;

/** Puts a letter at a note, in place of one that is there. The same one once more is taken away. */
export function putLetter(sheet: Sheet, at: Place, letter: LoudLetter): Sheet {
  const isGone = letterAt(sheet, at) === letter;
  const signs = signsAt(sheet, at).filter((sign) => !isWritten(sign));
  // What ends here stands before it, and what begins here behind it.
  const ends = signs.findIndex((sign) => sign.endsWith('(!'));
  signs.splice(ends < 0 ? signs.length : ends, 0, ...(isGone ? [] : [written(letter)]));
  return setSigns(sheet, at, signs.join(''));
}

/** A wedge from one note to where another begins. Where both are the same it lasts as long as that note. */
export interface Wedge {
  grows: boolean;
  from: Place;
  to: Place;
}

const isSame = (a: Place, b: Place) => a.bar === b.bar && a.event === b.event;
const endsOf = (grows: boolean) => (grows ? GROWS : FADES).map(written) as [string, string];

/** The wedge that a note lies over, or that ends at it. */
export function wedgeAt(sheet: Sheet, at: Place): Wedge | null {
  let from: Place | null = at;
  let begins: string | undefined;
  while (from) {
    const last = signsAt(sheet, from).findLast((sign) => /[()]!$/.test(sign));
    begins = signsAt(sheet, from).findLast((sign) => sign.endsWith('(!'));
    if (begins && (isSame(from, at) || last === begins)) break;
    if (last && !isSame(from, at)) return null;
    from = besides(sheet, from, -1);
  }
  if (!from || !begins) return null;
  const grows = begins === endsOf(true)[0];
  const [, end] = endsOf(grows);
  const own = signsAt(sheet, from);
  if (own.lastIndexOf(end) > own.lastIndexOf(begins)) return { grows, from, to: from };
  for (let to = besides(sheet, from, 1); to; to = besides(sheet, to, 1))
    if (signsAt(sheet, to).includes(end)) return { grows, from, to };
  return { grows, from, to: from };
}

function without(sheet: Sheet, at: Place, sign: string, which: 'first' | 'last'): Sheet {
  const signs = signsAt(sheet, at);
  const place = which === 'first' ? signs.indexOf(sign) : signs.lastIndexOf(sign);
  return setSigns(sheet, at, signs.filter((_, i) => i !== place).join(''));
}

function takeAway(sheet: Sheet, { grows, from, to }: Wedge): Sheet {
  const [begins, ends] = endsOf(grows);
  return without(
    without(sheet, from, begins, 'last'),
    to,
    ends,
    isSame(from, to) ? 'last' : 'first',
  );
}

function put(sheet: Sheet, { grows, from, to }: Wedge): Sheet {
  const [begins, ends] = endsOf(grows);
  const own = signsAt(sheet, from).join('');
  if (isSame(from, to)) return setSigns(sheet, from, own + begins + ends);
  const opened = setSigns(sheet, from, own + begins);
  return setSigns(opened, to, ends + signsAt(opened, to).join(''));
}

/** Puts a wedge under a note. One that is there already turns round, or goes if it is the same. */
export function putWedge(sheet: Sheet, at: Place, grows: boolean): Sheet {
  const there = wedgeAt(sheet, at);
  if (!there) return put(sheet, { grows, from: at, to: at });
  const bare = takeAway(sheet, there);
  return there.grows === grows ? bare : put(bare, { ...there, grows });
}

/** The same wedge over one note more, or one less. Null where that cannot be. */
export function stretched(sheet: Sheet, wedge: Wedge, by: 1 | -1): Sheet | null {
  const next = besides(sheet, wedge.from, 1);
  // (Under one note alone it reaches as far as with its end at the next one.)
  const isAlone = isSame(wedge.from, wedge.to) || (next && isSame(next, wedge.to));
  let to: Place | null;
  if (isAlone) to = by > 0 && next ? besides(sheet, next, 1) : null;
  else to = besides(sheet, wedge.to, by);
  if (!to) return null;
  if (next && isSame(to, next)) to = wedge.from;
  return put(takeAway(sheet, wedge), { ...wedge, to });
}
