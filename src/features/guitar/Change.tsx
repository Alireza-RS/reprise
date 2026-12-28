// One-minute changes: two chords, one strum on each in turn, and the app
// counts how often the other chord was reached in sixty seconds.
//
// The exercise was made known by the guitar teacher Justin Sandercoe
// (justinguitar.com, "One Minute Changes"). His marks are used here: thirty
// changes a minute before going on to the next pair, sixty as the goal.

import { useEffect, useRef, useState } from 'preact/hooks';
import { learner } from '../../app/state';
import { feedbackSound } from '../../audio/engine';
import { Outcome } from '../../drills/common';
import type { DrillProps, DrillResult } from '../../drills/types';
import { CHORD_SHAPES } from '../../engine/guitar/chords';
import { ChangeCounter } from '../../engine/guitar/hear';
import { SignButton } from '../../ui/Sign';
import { useStrums } from './listen';
import { bestOf, ChordBox, GuitarGate, IF_YOU_PLAYED, soundChord, Uncounted } from './parts';

/** How long it lasts, in seconds. */
export const CHANGE_SECONDS = 60;
/** Changes in the minute at which a pair is known well enough to go on, and the goal. */
export const CHANGE_MARK = 30;
export const CHANGE_GOAL = 60;
/** A count this close under the best so far is the same level on another day. */
const NEAR_BEST = 2;
/** With fewer changes than this, nothing was really tried. */
const A_TRY = 4;

interface Ended {
  changes: number;
  unclear: number;
  /** Stopped by hand before the minute was over: after so many seconds. */
  stoppedAfter: number | null;
  result: DrillResult;
}

export function ChangeDrill({ def, fresh, onDone }: DrillProps) {
  const pair = [def.params.from as string, def.params.to as string] as const;
  const [phase, setPhase] = useState<'ready' | 'run' | 'done'>('ready');
  const [left, setLeft] = useState(CHANGE_SECONDS);
  const [changes, setChanges] = useState(0);
  const [at, setAt] = useState<string | null>(null);
  const [ended, setEnded] = useState<Ended | null>(null);
  const counter = useRef<ChangeCounter | null>(null);
  const endsAt = useRef(0);
  const [best] = useState(() => bestOf(def.id));
  const [lastTime] = useState(() => learner().get(def.id)?.lastGot);

  const finish = (stoppedAfter: number | null) => {
    const counted = counter.current;
    if (!counted || ended) return;
    const n = counted.changes;
    const right =
      stoppedAfter === null && (n >= CHANGE_MARK || (n >= A_TRY && n >= best - NEAR_BEST));
    const result: DrillResult = {
      correct: right,
      // Under the mark, a count that holds its level is a pass that comes back soon.
      grade: !right ? 1 : n >= CHANGE_MARK ? 3 : 2,
      ms: CHANGE_SECONDS * 1000,
      source: 'mic',
      level: n,
      got: n,
      // Only a whole minute is a try, and only one in which something was played.
      ...(stoppedAfter !== null || n === 0 ? { unmarked: true } : {}),
    };
    setEnded({ changes: n, unclear: counted.unclear, stoppedAfter, result });
    setPhase('done');
    if (!result.unmarked) feedbackSound(right);
  };

  useEffect(() => {
    if (phase !== 'run') return;
    const id = window.setInterval(() => {
      const ms = endsAt.current - performance.now();
      setLeft(Math.max(0, Math.ceil(ms / 1000)));
      if (ms <= 0) finish(null);
    }, 200);
    return () => window.clearInterval(id);
  }, [phase]);

  useStrums(
    {
      onStrum: (strum) => {
        if (phase === 'ready') {
          // The minute begins with the first strum that is one of the two chords.
          const first = new ChangeCounter(pair);
          const { heard } = first.take(strum);
          if (!heard) return;
          counter.current = first;
          endsAt.current = performance.now() + CHANGE_SECONDS * 1000;
          setAt(heard);
          setChanges(0);
          setLeft(CHANGE_SECONDS);
          setPhase('run');
          return;
        }
        const taken = counter.current?.take(strum);
        if (!taken?.heard) return;
        setAt(taken.heard);
        setChanges(counter.current!.changes);
      },
    },
    phase !== 'done',
  );

  const [a, b] = pair.map((name) => CHORD_SHAPES[name]);
  if (!a || !b) return <p>These chords are not part of this build of the app.</p>;

  return (
    <div
      class="drill"
      data-testid="drill-guitar-change"
      data-phase={phase}
      data-changes={changes}
      data-at={at ?? ''}
    >
      <p class="prompt">
        {fresh ? 'New: ' : ''}Change between <strong>{a.spoken}</strong> and{' '}
        <strong>{b.spoken}</strong> for one minute.
      </p>
      <div class="change-pair">
        {pair.map((name) => (
          <div class={`change-chord${at === name && phase === 'run' ? ' now' : ''}`}>
            <ChordBox name={name} small />
            <strong>{name}</strong>
          </div>
        ))}
      </div>
      {phase !== 'done' && (
        <GuitarGate>
          {phase === 'ready' ? (
            <>
              <p class="small left" data-testid="change-how">
                One strum on {pair[0]}, change, one strum on {pair[1]}, change back, and so on. The
                app counts every time you reach the other chord. Speed comes from the fingers
                finding their places together, not one after the other: a chord that buzzes a little
                still counts, as long as it can be told from the other one.
              </p>
              <p class="pill steady" data-testid="change-waiting">
                The minute begins with your first strum
              </p>
              <div class="row">
                {pair.map((name) => (
                  <button
                    type="button"
                    onClick={() => soundChord(name, 0.3)}
                    data-testid={`hear-${name}`}
                  >
                    Hear {name}
                  </button>
                ))}
              </div>
              {best > 0 && (
                <p class="small muted" data-testid="change-best">
                  Your best so far: {best} in a minute
                  {typeof lastTime === 'number' && lastTime !== best
                    ? `. Last time: ${lastTime}.`
                    : '.'}
                </p>
              )}
            </>
          ) : (
            <>
              <div class="change-clock" role="timer" aria-label={`${left} seconds left`}>
                <span class="change-count" data-testid="change-count">
                  {changes}
                </span>
                <span class="change-left" data-testid="change-left">
                  {left} s
                </span>
              </div>
              <div class="change-bar" aria-hidden="true">
                <span style={{ width: `${(left / CHANGE_SECONDS) * 100}%` }} />
              </div>
              <SignButton
                class="quiet"
                onClick={() =>
                  finish(CHANGE_SECONDS - Math.max(0, (endsAt.current - performance.now()) / 1000))
                }
                sign="stop"
                says="Stop"
                data-testid="change-stop"
              />
            </>
          )}
        </GuitarGate>
      )}
      {ended?.result.unmarked && (
        <Uncounted onNext={() => onDone(ended.result)}>
          {ended.stoppedAfter !== null
            ? `Stopped after ${Math.round(ended.stoppedAfter)} seconds, with ${ended.changes} ${ended.changes === 1 ? 'change' : 'changes'}. Only a whole minute is counted.`
            : `No change was heard in the minute, so nothing is counted. ${IF_YOU_PLAYED}`}
        </Uncounted>
      )}
      {ended && !ended.result.unmarked && (
        <Outcome result={ended.result} auto={false} isCount onNext={() => onDone(ended.result)}>
          <p data-testid="change-result">
            <strong>{ended.changes} changes</strong> in the minute.{' '}
            {ended.changes >= CHANGE_GOAL
              ? 'That is one a second: the goal of this exercise.'
              : ended.changes >= CHANGE_MARK
                ? `Thirty is the mark at which the hands know the way. This pair is ready for songs; ${CHANGE_GOAL} is the goal.`
                : best === 0
                  ? `That is your starting point. ${CHANGE_MARK} is the mark to reach, a little more each day.`
                  : ended.changes > best
                    ? `${ended.changes - best} more than your best. ${CHANGE_MARK} is the mark to reach.`
                    : ended.changes === best
                      ? `As many as your best. ${CHANGE_MARK} is the mark to reach.`
                      : `Your best is ${best}. Counts go up and down from day to day; it is the weeks that tell.`}
          </p>
          {ended.unclear > 0 && (
            <p class="small">
              {ended.unclear} {ended.unclear === 1 ? 'strum was' : 'strums were'} neither chord
              clearly, and {ended.unclear === 1 ? 'was' : 'were'} not counted.
            </p>
          )}
        </Outcome>
      )}
    </div>
  );
}
