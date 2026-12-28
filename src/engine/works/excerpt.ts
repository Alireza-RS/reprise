// A stretch of a piece as a piece of its own. It begins at nought, has the
// parts that are asked for, and ends where the stretch ends. Whatever plays a
// piece plays it, with the same switches, and whoever draws it sees only
// these bars. Nothing of the sound is made here: the piece it is cut from
// plays, and is told where to begin and for how long.

import type { Piece, PieceBar, PiecePart, Running, Spot } from '../player/piece';

/** Seconds of a piece: from where to where. */
export interface Span {
  from: number;
  to: number;
}

export interface Excerpt extends Piece {
  /** The piece it is cut from, and where. */
  whole: Piece;
  span: Span;
  /**
   * Brings one of its parts forward: the others step back, to so many times
   * their own loudness, while all of it goes on. With nobody, everybody is as
   * loud as they are.
   */
  lean: (part: string | null, behind?: number) => void;
}

/** How loud the others are beside one that is brought forward: clearly behind, and still there. */
export const BEHIND = 0.3;

/** A hair of time: what begins this close to an edge begins on it. */
const HAIR = 1e-4;
/** So little of a note that began before is not taken up again when a piece is begun in its middle (see engine/score/resume). */
const TAIL = 0.05;

/** A note as far as it lies inside a stretch, counted from where that begins. */
function inside<T extends Spot>(spot: T, { from, to }: Span): T | null {
  const at = Math.max(from, spot.at);
  const end = Math.min(to, spot.at + spot.dur);
  if (spot.at >= to - HAIR || end - at <= HAIR) return null;
  if (spot.at < from - HAIR && end - from < TAIL) return null;
  const { loud } = spot;
  return {
    ...spot,
    at: at - from,
    dur: end - at,
    ...(loud ? { loud: loud.map((one) => ({ ...one, at: one.at - from })) } : {}),
  };
}

/** The notes of a part that sound in a stretch, counted from where it begins. */
export const spotsIn = (spots: readonly Spot[], span: Span): Spot[] =>
  spots.flatMap((spot) => inside(spot, span) ?? []);

/** The bars of a stretch. One that it cuts through keeps as many of its beats as are left of it. */
export function barsIn({ bars, seconds }: Pick<Piece, 'bars' | 'seconds'>, span: Span): PieceBar[] {
  const out: PieceBar[] = [];
  bars.forEach((bar, i) => {
    const ends = bars[i + 1]?.at ?? seconds;
    const [from, to] = [Math.max(bar.at, span.from), Math.min(ends, span.to)];
    if (to - from <= HAIR || ends <= bar.at) return;
    const share = (to - from) / (ends - bar.at);
    out.push({
      ...bar,
      at: from - span.from,
      beats: share > 1 - HAIR ? bar.beats : Math.round(bar.beats * share * 100) / 100,
    });
  });
  return out;
}

/**
 * A stretch of a piece, with those of its parts that are named, in that order.
 * Every other part of the piece is silent in it, whatever it would play there.
 */
export function excerptOf(
  whole: Piece,
  span: Span,
  about: Pick<Piece, 'name' | 'title' | 'home' | 'silent' | 'onSwitch' | 'isAlong'> & {
    parts: readonly string[];
    /** What a part is called here, where that is not what the piece calls it. */
    called?: (part: PiecePart) => string;
  },
): Excerpt {
  const { parts: wanted, called, ...rest } = about;
  const seconds = Math.max(0, span.to - span.from);
  const parts = wanted.flatMap((id): PiecePart[] => {
    const part = whole.parts.find((one) => one.id === id);
    if (!part) return [];
    const { shape: _whole, ...kept } = part;
    return [{ ...kept, name: called?.(part) ?? part.name, spots: spotsIn(part.spots, span) }];
  });
  const others = whole.parts.filter(({ id }) => !wanted.includes(id)).map(({ id }) => id);
  /** What plays now, who is in front, and how far the others are behind. */
  let running: Running | null = null;
  let front: { part: string; behind: number } | null = null;
  const level = (id: string) => (front && front.part !== id ? front.behind : 1);
  const balance = (on: Running) => {
    // (From now on: a step that lies in the past holds at once.)
    for (const { id } of parts) on.fade(id, [{ at: 0, level: level(id) }]);
  };
  return {
    ...rest,
    whole,
    span,
    parts,
    bars: barsIn(whole, span),
    seconds,
    begin(from, how) {
      const start = Math.min(Math.max(0, from), seconds);
      const inner = whole.begin(span.from + start, {
        ...how,
        silent: new Set([...how.silent, ...others]),
        // (Somebody may want less of it still, and say when it is to begin.)
        cue: {
          long: Math.min(seconds - start, how.cue?.long ?? Infinity),
          when: how.cue?.when ?? ((soonest) => soonest),
        },
      });
      const mine: Running = {
        stop() {
          if (running === mine) running = null;
          inner.stop();
        },
        at: () => Math.min(seconds, Math.max(0, inner.at() - span.from)),
        turn: (part, isOn) => inner.turn(part, isOn),
        fade: (part, steps) => inner.fade(part, steps),
      };
      running = mine;
      if (front) balance(mine);
      return mine;
    },
    lean(part, behind = BEHIND) {
      front = part === null ? null : { part, behind };
      if (running) balance(running);
    },
  };
}
