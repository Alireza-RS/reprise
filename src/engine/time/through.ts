// A whole song without stopping.
//
// Practising a part and playing a piece to somebody are two things. In
// practice a wrong note is a reason to go back. In front of others it is over
// as soon as it has sounded, and what they notice is a player who stops. So
// here the notes are judged gently, and one thing strictly: that it goes on.
//
// It has stopped when a whole bar or more has gone by in which notes were due
// and nothing at all was played. A wrong note is not a stop, and neither is a
// right one that came too early or too late.

import { rules } from '../rules';
import type { Grade } from '../schedule/scheduler';
import type { PlayedEvent, RunJudgement } from './match';
import { atTarget } from './tempo';
import type { Timeline } from './timeline';

/** The share of the notes that has to be right and in time for it to count as this song. */
export const ENOUGH_RIGHT = 0.7;

export interface Stop {
  /** The bar in which it broke off. */
  bar: number;
  /** For how many beats nothing was played. */
  beats: number;
  /** Whether it was not taken up again. */
  isEnd: boolean;
}

export interface Through {
  right: number;
  total: number;
  /** How many right notes it takes. */
  needed: number;
  /** The longest stop, or null when it was kept going from the first note to the last. */
  stop: Stop | null;
  isThrough: boolean;
  grade: Grade;
}

/** The longest stretch in which notes were due and nothing was played, if it is a whole bar or more. */
function longestStop(timeline: Timeline, played: readonly number[]): Stop | null {
  const { onsets, beatMs, beatsPerBar, lengthMs } = timeline;
  const near = rules().hitWindowMs;
  const bar = beatsPerBar * beatMs;
  const times = [...played].sort((a, b) => a - b);
  let longest: Stop | null = null;
  // From one thing played to the next, and at last to the end of the song.
  for (let i = -1; i < times.length; i += 1) {
    const after = i < 0 ? -Infinity : times[i]! + near;
    const isEnd = i === times.length - 1;
    const until = isEnd ? lengthMs : times[i + 1]!;
    const due = onsets.filter((o) => o.ms > after && o.ms < until - (isEnd ? 0 : near));
    if (due.length < 2) continue;
    const silent = until - due[0]!.ms;
    if (silent < bar - 1) continue;
    const beats = Math.round(silent / beatMs);
    if (!longest || beats > longest.beats) longest = { bar: due[0]!.bar, beats, isEnd };
  }
  return longest;
}

/** Judges a song that was played from its first note to its last. `target` is the tempo it is marked at. */
export function judgeThrough(
  timeline: Timeline,
  { match }: Pick<RunJudgement, 'match'>,
  played: readonly Pick<PlayedEvent, 'ms'>[],
  target: number,
): Through {
  const { total } = match;
  const right = match.hits.length;
  const needed = Math.ceil(total * ENOUGH_RIGHT);
  const stop = longestStop(
    timeline,
    played.map((p) => p.ms),
  );
  const isThrough = total > 0 && !stop && right >= needed;
  const isClean = right / total >= 1 - rules().slips / 2 && atTarget(timeline.bpm, target);
  return { right, total, needed, stop, isThrough, grade: !isThrough ? 1 : isClean ? 3 : 2 };
}
