// What the page says of places, keys and takes, in words.

import { plural } from '../../app/format';
import { placed, type Place, type Plan } from '../../engine/freestyle/plan';
import type { Home, Piece } from '../../engine/player/piece';
import { written } from '../../engine/transcribe/draft';
import { nameOfKey } from '../chords/words';

/** "A♭ major". */
export const keyCalled = (key: Home): string =>
  nameOfKey({ tonic: written(key).tonic, mode: key.mode });

/** As it is kept: "8 major". */
export const keyKept = ({ pc, mode }: Home): string => `${pc} ${mode}`;
export function keyRead(text: string | undefined): Home | null {
  const [, pc, mode] = /^(\d+) (major|minor)$/.exec(text ?? '') ?? [];
  return pc && Number(pc) < 12 ? { pc: Number(pc), mode: mode as Home['mode'] } : null;
}

/** Every key there is, major before minor, from C up. */
export const KEYS: readonly Home[] = (['major', 'minor'] as const).flatMap((mode) =>
  Array.from({ length: 12 }, (_, pc) => ({ pc, mode })),
);

/** Where a take belongs: "bars 9 to 12", "a gap of 4 bars before bar 9". */
export function placeCalled({ bars }: Pick<Piece, 'bars'>, where: Place | null): string {
  if (!where) return 'all of it';
  const { bar, bars: many, under } = placed(where, bars.length);
  const number = (i: number) => bars[i]?.number ?? i + 1;
  if (under !== 'song') return `a gap of ${plural(many, 'bar')} before bar ${number(bar)}`;
  return many === 1 ? `bar ${number(bar)}` : `bars ${number(bar)} to ${number(bar + many - 1)}`;
}

/** Whose turn it is at a moment of a round, and for how long. */
export function whoseTurn(plan: Plan, second: number): { words: string; isYours: boolean } {
  if (plan.bars.every(({ isOpen }) => isOpen))
    return { words: 'All of it is yours', isYours: true };
  const { from, to } = plan.open;
  return { words: turnOf(plan, second), isYours: second >= from - 1e-6 && second < to - 1e-6 };
}

function turnOf({ bars, open }: Plan, second: number): string {
  const first = bars.findIndex(({ isOpen }) => isOpen);
  const at = Math.max(
    0,
    bars.findLastIndex((bar) => bar.at <= second + 1e-6),
  );
  if (second >= open.to - 1e-6) return 'The song goes on';
  if (at >= first) {
    const many = bars.filter(({ isOpen }) => isOpen).length;
    return `Yours, ${at - first + 1} of ${many}`;
  }
  if (first - at > 1) return `Yours in ${first - at} bars`;
  const { long, beats } = bars[at]!;
  return `Yours in ${Math.max(1, Math.ceil(((open.from - second) / long) * Math.round(beats) - 0.05))}`;
}

/** How far the song steps back, in words. */
export function backCalled(back: number): string {
  if (back <= 0) return 'not at all';
  if (back < 0.28) return 'a little';
  if (back < 0.55) return 'by half';
  return back < 1 ? 'far back' : 'silent';
}
