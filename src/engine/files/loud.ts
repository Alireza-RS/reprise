// The signs for loud and soft in a file of notation, and the notes that they
// come to stand at. A file puts them anywhere on a staff: between two notes,
// under the middle of a long one, or under the other hand's. In the text of a
// song a sign always stands at a note or a rest.

import { FADES, GROWS, isLetter, SUDDEN } from '../score/loudness';
import { eventTicks } from '../score/sheet';
import { HAIR } from '../score/ticks';
import type { Placed } from './filesong';
import type { Reading } from './reading';

/** A place in a file: a bar, and in ticks from its beginning. */
export type Spot = readonly [bar: number, at: number];

/** What a file says of loudness on a staff. */
export interface Loudness {
  letters: { staff: number; spot: Spot; names: readonly string[] }[];
  /** Without an end it goes on until something else is said. */
  wedges: { staff: number; grows: boolean; from: Spot; to?: Spot }[];
}

/** What files call the letters, by the names that the app has for them. None for anything else. */
export function lettersIn(said: string): string[] {
  const name = said.trim().toLowerCase();
  if (isLetter(name)) return [name];
  if (/^p{5,}$/.test(name)) return ['pppp'];
  if (/^f{5,}$/.test(name)) return ['ffff'];
  // Struck hard, and soft at once.
  const falls = /^[ms]?f+z?(p{1,4})$/.exec(name);
  if (falls) return [SUDDEN, falls[1]!];
  return /^(s?f+z|r?fz?|sff?)$/.test(name) ? [SUDDEN] : [];
}

/** Whether words such as "cresc." or "poco a poco dim." say that it gets louder, or softer. */
export function growsBy(words: string): boolean | null {
  const plain = words.trim().toLowerCase();
  if (/^((poco|a|e|un|molto|sempre|pi[uù]) )*cres(c|\b)/.test(plain)) return true;
  return /^((poco|a|e|un|molto|sempre|pi[uù]) )*(dim|decr|smorz|morendo|perdend|calando)/.test(
    plain,
  )
    ? false
    : null;
}

/** How many bars a wedge in words lasts, where nothing else is said after it. */
const LASTS = 4;

interface Stand {
  /** Where it begins and ends, in ticks from the beginning of the piece. */
  from: number;
  to: number;
  placed: Placed;
}
/** The notes and rests of one voice, one after the other. */
interface Line {
  staff: number;
  stands: Stand[];
}

/** The place of the first that begins at a moment or after it. */
function firstFrom(stands: readonly Stand[], moment: number): number {
  let from = 0;
  let to = stands.length;
  while (from < to) {
    const mid = (from + to) >> 1;
    if (stands[mid]!.from >= moment - HAIR) to = mid;
    else from = mid + 1;
  }
  return from;
}

/** Puts what is said of loudness at the notes of a part. `starts` says where each bar begins. */
export function standLoud(
  { letters, wedges }: Loudness,
  voices: readonly Reading[],
  starts: readonly number[],
): void {
  if (letters.length + wedges.length === 0) return;
  const lines = voices
    .map(({ staff, bars }): Line => ({
      staff,
      stands: [...bars]
        .flatMap(([b, list]) =>
          list.flatMap((placed) => {
            const from = starts[b]! + placed.at;
            // (Nothing can stand at a rest that is not printed.)
            if (placed.event.unseen) return [];
            return [{ from, to: from + eventTicks(placed.event), placed }];
          }),
        )
        .sort((a, b) => a.from - b.from),
    }))
    .filter(({ stands }) => stands.some(({ placed }) => placed.event.pitches.length > 0));
  if (lines.length === 0) return;
  const at = ([bar, inBar]: Spot) => (starts[bar] ?? 0) + inBar;
  /** Of what each voice offers the best: the nearest one, and among equals that on the staff itself. */
  const best = <T extends { off: number }>(staff: number, offer: (line: Line) => T): T => {
    const offers = lines.map((line, l) => {
      const one = offer(line);
      return { one, off: one.off + (line.staff === staff ? 0 : 2 * HAIR) + (l * HAIR) / 100 };
    });
    return offers.reduce((a, b) => (b.off < a.off ? b : a)).one;
  };
  const put = ({ placed }: Stand, names: readonly string[]) => {
    const { event } = placed;
    // (Two ends at one note are two wedges.)
    const signs = names
      .map((name) => `!${name}!`)
      .filter((sign) => sign.includes(')') || !event.signs?.includes(sign));
    placed.event = { ...event, signs: `${event.signs ?? ''}${signs.join('')}` };
  };

  for (const { staff, spot, names } of letters) {
    const moment = at(spot);
    const { stand } = best(staff, ({ stands }) => {
      const next = stands[firstFrom(stands, moment)];
      const last = stands[firstFrom(stands, moment) - 1];
      const isNear = next && (!last || next.from - moment <= moment - last.from);
      const one = isNear ? next : last!;
      return { stand: one, off: Math.abs(one.from - moment) };
    });
    put(stand, names);
  }

  const said = [...letters.map(({ spot }) => at(spot)), ...wedges.map(({ from }) => at(from))];
  for (const { staff, grows, from, to } of [...wedges].sort((a, b) => at(a.from) - at(b.from))) {
    const start = at(from);
    const next = Math.min(...said.filter((moment) => moment > start + HAIR));
    const end = Math.max(...lines.map(({ stands }) => stands.at(-1)!.to));
    const stop = to ? at(to) : Math.min(next, starts[from[0] + LASTS] ?? Infinity, end);
    if (stop <= start + HAIR) continue;
    const { opens, closes } = best(staff, ({ stands }) => {
      const first = firstFrom(stands, start);
      const wide = stands[first];
      // One that is over before its note is, or lies within it, has both of its ends there.
      const isWide = wide !== undefined && wide.from < stop - HAIR && stop >= wide.to - HAIR;
      const one =
        wide && wide.from < stop - HAIR ? wide : (stands[first - 1] ?? wide ?? stands.at(-1)!);
      const last = isWide ? stands[firstFrom(stands, stop)] : undefined;
      const over = last ?? (isWide ? stands.at(-1)! : one);
      return {
        opens: one,
        closes: over,
        off: Math.abs(one.from - start) + Math.abs((last?.from ?? over.to) - stop),
      };
    });
    const [opening, closing] = grows ? GROWS : FADES;
    put(opens, [opening]);
    put(closes, [closing]);
  }
}
