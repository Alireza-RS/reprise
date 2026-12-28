// Coming in on the beat. A sung note has no moment at which it is struck, so
// what is measured is when the voice sets in.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { feedbackSound, playSung } from '../../audio/engine';
import { Outcome } from '../../drills/common';
import type { DrillProps, DrillResult } from '../../drills/types';
import { noteName } from '../../engine/music/notes';
import { patternTimeline } from '../../engine/time/timeline';
import { restingNote } from '../../engine/voice/exercise';
import type { VoiceRange } from '../../engine/voice/range';
import { Dock } from '../../ui/Dock';
import { SignButton } from '../../ui/Sign';
import { BeatLights, countInWords, RunReport, RunStatus, lightsOf } from '../time/parts';
import { useTimedRun, type RunOutcome } from '../time/run';
import { WithRange } from './Exercise';
import { useHearing } from './hearing';

/** One note at the beginning of every bar, and room to breathe after it. */
const METER = '4/4';
const PATTERN = 'B2 z2 | B2 z2 | B2 z2 | B2 z2 |';
const BPM = 76;
/** A voice that comes in after this much silence begins a new note, in ms. */
const SILENCE = 150;

function Starting(props: DrillProps & { range: VoiceRange }) {
  const { fresh, onDone, range } = props;
  const timeline = useMemo(() => patternTimeline(METER, PATTERN, BPM), []);
  const [note] = useState(() => restingNote(range));
  const [finished, setFinished] = useState<{ outcome: RunOutcome; result: DrillResult } | null>(
    null,
  );
  const startedAt = useRef(performance.now());
  const last = useRef(-Infinity);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus({ preventScroll: true }), []);

  const run = useTimedRun({
    accept: 'voice',
    onDone: (outcome) => {
      const { judgement } = outcome;
      const { match } = judgement;
      const result: DrillResult = {
        correct: judgement.correct,
        grade: judgement.grade,
        ms: performance.now() - startedAt.current,
        source: 'mic',
        wrong: match.wrong,
        total: match.total,
      };
      setFinished({ outcome, result });
      feedbackSound(result.correct);
    },
  });
  useHearing((heard) => {
    const point = heard.points.at(-1);
    if (!point || point.ms <= last.current) return;
    if (point.ms - last.current > SILENCE) run.heard(point.ms);
    last.current = point.ms;
  });

  const isActive = run.phase === 'count' || run.phase === 'play';
  const missed = finished?.outcome.judgement.match.missed.length ?? 0;
  return (
    <div
      class="drill"
      data-testid="drill-voice-onset"
      data-phase={run.phase}
      data-origin-audio={run.origin ? run.origin.audio.toFixed(5) : ''}
    >
      <p class="prompt">
        Sing a short “dah” exactly on the first beat of each bar, four times. {countInWords()} of
        clicks counts you in.
      </p>
      {fresh && !finished && (
        <p class="small left" data-testid="onset-how">
          A key sounds when it is struck. A voice needs to get going: air first, then a consonant,
          and only with the vowel does the note begin. What people hear as the beat of a sung
          syllable is its vowel. So the “d” belongs just before the click, and the “ah” on it.
          Breathe in on the beat before, and be ready.
        </p>
      )}
      {!finished && (
        <Dock playing={isActive}>
          <div class="row">
            <BeatLights {...lightsOf(timeline)} beat={run.beat} phase={run.phase} />
          </div>
          {isActive ? (
            <div class="row">
              <RunStatus demo={run.demo} phase={run.phase} doing="Sing" />
              <SignButton
                class="quiet"
                onClick={run.stop}
                sign="stop"
                says="Stop"
                data-testid="stop-run"
              />
            </div>
          ) : (
            <div class="row">
              <button
                type="button"
                class="primary big"
                ref={button}
                onClick={() => void run.start(timeline, { clickThrough: true })}
                data-testid="start-run"
              >
                Start
              </button>
              <button
                type="button"
                onClick={() => playSung(note, { dur: 1.2, gain: 0.3 })}
                data-testid="onset-note"
              >
                A note to sing it on ({noteName(note)})
              </button>
            </div>
          )}
        </Dock>
      )}
      {finished && (
        <>
          <RunReport timeline={finished.outcome.timeline} judgement={finished.outcome.judgement} />
          <Outcome result={finished.result} auto={false} onNext={() => onDone(finished.result)}>
            {finished.result.correct ? (
              <>
                In on the beat, {finished.result.total! - finished.result.wrong!} of{' '}
                {finished.result.total} times.
              </>
            ) : missed > finished.result.total! / 2 ? (
              <>
                Most of them were not near a first beat, or were not heard. Count “one, two, three,
                four” aloud with the clicks first, and then sing only the “one”.
              </>
            ) : (
              <>
                Not yet together with the beat. Think of the vowel, not of the consonant, as the
                thing that has to land on the click.
              </>
            )}
          </Outcome>
        </>
      )}
    </div>
  );
}

export function StartOnBeat(props: DrillProps) {
  return <WithRange>{(range) => <Starting {...props} range={range} />}</WithRange>;
}
