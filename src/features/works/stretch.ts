// Plays some bars of a stretch for a question: with one of its lines coming
// in, dropping out or gone, or with whoever is asked for. It does not go
// through the bar at the bottom of the page: a question is no piece to pause,
// and to move about in.

import { useEffect, useRef, useState } from 'preact/hooks';
import { audio, audioReady, heardAfter } from '../../audio/engine';
import type { Running } from '../../engine/player/piece';
import type { Excerpt, Span } from '../../engine/works/excerpt';

/** What is to be heard of a stretch. */
export interface Heard {
  /** In seconds of the stretch. */
  span: Span;
  /** The lines that are not heard at all. */
  silent?: readonly string[];
  /** A line that is heard only from a moment on, or only up to it, in seconds of the stretch. */
  switched?: { line: string; at: number; comes: boolean };
}

export interface Along {
  /** Called this many seconds after it has begun to sound. */
  tells?: number;
  onTell?: () => void;
  onEnd?: () => void;
  /** Its sound could not be had. */
  onFail?: () => void;
}

export interface StretchPlayer {
  isOn: boolean;
  play: (piece: Excerpt, heard: Heard, along?: Along) => Promise<void>;
  stop: () => void;
  /** How far what plays has come, as it is heard: in seconds of the stretch. Null while nothing is heard. */
  at: () => number | null;
}

/**
 * Begins what is to be heard of a stretch. A line that comes in on the way is
 * silent until its moment and whole from then on, and one that drops out is
 * whole until its moment: both are set on the sound card's clock, to which the
 * notes themselves are set. `onDue` is told the moment on that clock at which
 * the stretch begins.
 */
export function beginHeard(
  piece: Excerpt,
  heard: Heard,
  on: { onEnd: () => void; onFail: () => void; onDue?: (due: number) => void },
): Running {
  const { span, switched } = heard;
  let running: Running | null = null;
  /** The moment was told before there was anybody to switch. */
  let told: number | null = null;
  const settle = (due: number) => {
    if (switched && running) {
      const at = due + (switched.at - span.from);
      // (It is as loud as it is to be when the moment comes: what begins there begins whole.)
      running.fade(
        switched.line,
        switched.comes
          ? [
              { at: 0, level: 0 },
              { at, level: 1 },
            ]
          : [{ at, level: 0 }],
      );
    }
    on.onDue?.(due);
  };
  running = piece.begin(span.from, {
    silent: new Set(heard.silent ?? []),
    onEnd: on.onEnd,
    onFail: on.onFail,
    cue: {
      long: span.to - span.from,
      when: (soonest) => {
        if (running) settle(soonest);
        else told = soonest;
        return soonest;
      },
    },
  });
  // One that comes in later is silent before the first note is heard, however long the recordings take to come.
  if (switched?.comes) running.fade(switched.line, [{ at: 0, level: 0 }]);
  if (told !== null) settle(told);
  return running;
}

export function useStretchPlayer(): StretchPlayer {
  const [isOn, setOn] = useState(false);
  const [player] = useState(() => {
    let running: Running | null = null;
    let timers: number[] = [];
    /** Counts what was begun, so that nothing that was stopped comes to life again. */
    let turn = 0;
    const stop = () => {
      turn += 1;
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
      running?.stop();
      running = null;
      setOn(false);
    };
    const play = async (piece: Excerpt, heard: Heard, along: Along = {}): Promise<void> => {
      stop();
      const mine = turn;
      setOn(true);
      await audioReady();
      if (mine !== turn) return;
      const over = (then?: () => void) => () => {
        if (mine !== turn) return;
        stop();
        then?.();
      };
      running = beginHeard(piece, heard, {
        onEnd: over(along.onEnd),
        onFail: over(along.onFail),
        onDue(due) {
          if (mine !== turn || along.tells === undefined) return;
          const wait = (due + along.tells + heardAfter() - audio().currentTime) * 1000;
          timers.push(
            window.setTimeout(() => mine === turn && along.onTell?.(), Math.max(0, wait)),
          );
        },
      });
    };
    const at = (): number | null => {
      if (!running) return null;
      return running.at() - heardAfter();
    };
    return { play, stop, at };
  });
  const last = useRef(player.stop);
  useEffect(() => last.current, []);
  return { isOn, ...player };
}
