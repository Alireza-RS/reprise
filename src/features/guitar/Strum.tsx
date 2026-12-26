// Strumming against the metronome: four bars of one pattern, and every strum
// is held against the eighth it belongs to.
//
// The click lies far above the notes of the guitar (see engine/time/clicksound),
// so the ear that listens for strums does not hear it, with or without
// headphones. The lights show the beat for the eye as well.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { prefs } from '../../app/state';
import { feedbackSound, playSequence, type Sequence } from '../../audio/engine';
import { Outcome } from '../../drills/common';
import type { DrillProps, DrillResult } from '../../drills/types';
import { CHORD_SHAPES, soundingOf } from '../../engine/guitar/chords';
import { strumRhythm, swingsOf } from '../../engine/guitar/strum';
import { patternTimeline } from '../../engine/time/timeline';
import { Dock } from '../../ui/Dock';
import { BeatLights, countInWords, RunReport, RunStatus } from '../time/parts';
import { useTimedRun, type RunOutcome, type TimedRun } from '../time/run';
import { useStrums } from './listen';
import { GuitarGate, IF_YOU_PLAYED, StrumChart, Uncounted, wantGuitar } from './parts';

/** How many bars of the pattern are played. */
const BARS = 4;
/** Beats a minute: slower where the hand also touches the strings on the way up. */
export const strumTempo = (slots: string): number => (slots.includes('U') ? 66 : 80);
/** The chord that the app plays the pattern on. */
const SHOWN_ON = 'Em';

/** Which of the eight swings of the bar the hand is in, the count-in included, or null when nothing runs. */
function useSwing(run: TimedRun, eighthMs: number, isActive: boolean): number | null {
  const [swing, setSwing] = useState<number | null>(null);
  const position = useRef(run.position);
  position.current = run.position;
  useEffect(() => {
    if (!isActive) return setSwing(null);
    let frame = 0;
    const tick = () => {
      const ms = position.current();
      setSwing(ms === null ? null : ((Math.floor(ms / eighthMs) % 8) + 8) % 8);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isActive, eighthMs]);
  return swing;
}

interface Finished {
  outcome: RunOutcome;
  result: DrillResult;
}

export function StrumDrill({ def, fresh, onDone }: DrillProps) {
  const slots = def.params.slots as string;
  const swings = useMemo(() => swingsOf(slots), [slots]);
  const timeline = useMemo(
    () => patternTimeline('4/4', strumRhythm(slots, BARS), strumTempo(slots)),
    [slots],
  );
  const [finished, setFinished] = useState<Finished | null>(null);
  const startedAt = useRef(performance.now());
  const player = useRef<Sequence | null>(null);

  const run = useTimedRun({
    // Nothing counts but what the drill itself reports: a strum, not a clap and not a key.
    accept: 'voice',
    onDone: (outcome) => {
      const { judgement } = outcome;
      const result: DrillResult = {
        correct: judgement.correct,
        grade: judgement.grade,
        ms: performance.now() - startedAt.current,
        source: 'mic',
        wrong: judgement.match.wrong,
        total: judgement.match.total,
        seen: judgement.notes.map((note) => note.kind),
        // Not one strum was heard: the guitar was not at hand, and that is no failed try.
        ...(outcome.played.length === 0 ? { unmarked: true } : {}),
      };
      setFinished({ outcome, result });
      if (!result.unmarked) feedbackSound(result.correct);
    },
  });
  const isActive = run.phase === 'count' || run.phase === 'play';
  const swing = useSwing(run, timeline.beatMs / 2, isActive);
  useStrums({ onStart: (t) => run.heard(t) }, isActive && !run.demo);
  useEffect(() => () => player.current?.stop(), []);

  const hear = () => {
    // The count-in gives the recordings time to come.
    void wantGuitar();
    void run.start(timeline, {
      demo: true,
      sound: (origin) => {
        const notes = soundingOf(CHORD_SHAPES[SHOWN_ON]!).map(({ midi }) => midi);
        player.current = playSequence(
          timeline.onsets.map((onset) => ({ at: onset.ms / 1000, dur: 0.5, midi: notes })),
          {
            startAt: origin,
            voice: 'pluck',
            gain: 0.2,
            ...(prefs.value.ownSounds ? { as: 'guitar' as const } : {}),
          },
        );
      },
    });
  };

  const { match } = finished?.outcome.judgement ?? { match: null };
  return (
    <div
      class="drill"
      data-testid="drill-guitar-strum"
      data-phase={run.phase}
      data-slots={slots}
      data-bpm={timeline.bpm}
      data-start={run.origin ? run.origin.perf.toFixed(1) : ''}
      data-origin-audio={run.origin ? run.origin.audio.toFixed(5) : ''}
    >
      <p class="prompt">
        {fresh ? 'New: ' : ''}
        {def.title}.
      </p>
      <StrumChart swings={swings} current={swing} />
      {fresh && !finished && (
        <p class="small left" data-testid="strum-how">
          The hand swings down on every count and up on every “and”, all the time, like a pendulum.
          A full arrow touches the strings; a faint one is a swing through the air. First you hear{' '}
          {countInWords()} of clicks, then come {BARS} bars. Hold any chord you like: E minor is the
          easiest.
        </p>
      )}
      <p class="small muted">
        {timeline.bpm} beats a minute, {BARS} bars. The app hears when you strum, not whether the
        hand went down or up: that is for your eyes.
      </p>
      {!finished && (
        <GuitarGate>
          <Dock playing={isActive}>
            {run.phase === 'ready' && (
              <div class="row">
                <button
                  type="button"
                  class="primary big"
                  onClick={() => void run.start(timeline)}
                  data-testid="start-run"
                >
                  Start
                </button>
                <button type="button" onClick={hear} data-testid="hear-run">
                  Hear it
                </button>
              </div>
            )}
            {isActive && (
              <div class="row">
                <BeatLights
                  beatsPerBar={timeline.beatsPerBar}
                  beat={run.beat}
                  countIn={timeline.countInBeats}
                  phase={run.phase}
                />
                <RunStatus demo={run.demo} phase={run.phase} doing="Strum" />
                {run.demo && (
                  <button
                    type="button"
                    class="quiet"
                    onClick={() => {
                      player.current?.stop();
                      run.stop();
                    }}
                  >
                    Stop
                  </button>
                )}
              </div>
            )}
          </Dock>
        </GuitarGate>
      )}
      {finished?.result.unmarked && (
        <Uncounted onNext={() => onDone(finished.result)}>
          Not one strum was heard, so nothing is counted. {IF_YOU_PLAYED}
        </Uncounted>
      )}
      {finished && match && !finished.result.unmarked && (
        <>
          <RunReport timeline={finished.outcome.timeline} judgement={finished.outcome.judgement} />
          <Outcome result={finished.result} auto={false} onNext={() => onDone(finished.result)}>
            {match.wrong === 0 ? (
              finished.result.grade === 3 ? (
                <>All {match.total} strums in time.</>
              ) : (
                <>All {match.total} strums there, but unevenly spaced.</>
              )
            ) : finished.result.correct ? (
              <>
                {match.hits.length} of {match.total} strums in time: through, with a slip.
              </>
            ) : (
              <>
                {match.hits.length} of {match.total} strums in time. It will come round again.
              </>
            )}
          </Outcome>
        </>
      )}
    </div>
  );
}
