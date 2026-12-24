import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { prefs, saveTiming } from '../../app/state';
import { feedbackSound, playSequence, type Sequence } from '../../audio/engine';
import { micState, startMic } from '../../audio/mic';
import { RHYTHM_SETS, rhythmAbc } from '../../content/rhythms';
import { Outcome } from '../../drills/common';
import type { DrillProps, DrillResult } from '../../drills/types';
import { calKind, tapAlong, type CalKind } from '../../engine/time/calibrate';
import { patternTimeline } from '../../engine/time/timeline';
import { Dock } from '../../ui/Dock';
import { Notation } from '../../ui/Notation';
import { TapPad } from '../../ui/TapPad';
import { BeatLights, countInWords, KIND_WORDS, RunReport } from './parts';
import { EMPTY_TIMELINE, useCurrentOnset, useTimedRun, type RunOutcome } from './run';

/** The pattern each set showed last, so that the same one does not come twice running. */
const lastShown = new Map<string, string>();

function pickPattern(setId: string, patterns: readonly string[]): string {
  const fresh = patterns.filter((p) => p !== lastShown.get(setId));
  const pool = fresh.length > 0 ? fresh : patterns;
  const pattern = pool[Math.floor(Math.random() * pool.length)] ?? patterns[0]!;
  lastShown.set(setId, pattern);
  return pattern;
}

/** The note the pattern is written on (the B on the middle line), for playing it to the learner. */
const DEMO_NOTE = 71;

interface Finished {
  outcome: RunOutcome;
  result: DrillResult;
  /** Set when this run taught the app where this learner's taps usually fall. */
  learned: { kind: CalKind; offset: number } | null;
}

/** Two bars of rhythm, tapped against the metronome. */
export function TapRhythm({ def, fresh, onDone }: DrillProps) {
  const set = RHYTHM_SETS.find((r) => r.id === def.params.set);
  const [pattern] = useState(() => (set ? pickPattern(set.id, set.patterns) : ''));
  const timeline = useMemo(
    () => (set ? patternTimeline(set.meter, pattern, set.bpm) : null),
    [set, pattern],
  );
  const [finished, setFinished] = useState<Finished | null>(null);
  const startedAt = useRef(performance.now());
  const player = useRef<Sequence | null>(null);
  const startButton = useRef<HTMLButtonElement>(null);

  const onRunDone = (outcome: RunOutcome) => {
    const { judgement } = outcome;
    let learned: Finished['learned'] = null;
    // Tapping on every click is also a measurement: where this person's taps usually fall on this device.
    if (set?.id === 'pulse') {
      const kind = calKind(judgement.source);
      if (!prefs.value.timing[kind]) {
        const reading = tapAlong(
          outcome.timeline.onsets.map((o) => o.ms),
          outcome.played.filter((p) => calKind(p.source) === kind).map((p) => p.ms),
          { skip: 0, min: 6 },
        );
        if (reading.ok) {
          learned = { kind, offset: reading.offset };
          void saveTiming(kind, {
            offset: reading.offset,
            spread: reading.spread,
            n: reading.n,
            how: 'drill',
          });
        }
      }
    }
    const result: DrillResult = {
      correct: judgement.correct,
      grade: judgement.grade,
      ms: performance.now() - startedAt.current,
      source: judgement.source,
      wrong: judgement.match.wrong,
      total: judgement.match.total,
    };
    setFinished({ outcome, result, learned });
    feedbackSound(result.correct);
  };

  const run = useTimedRun({ accept: 'taps', onDone: onRunDone });
  const current = useCurrentOnset(run, timeline ?? EMPTY_TIMELINE);
  useEffect(() => {
    startButton.current?.focus({ preventScroll: true });
    // Claps can only count when somebody listens for them.
    if (prefs.value.micTaps) void startMic();
    return () => player.current?.stop();
  }, []);

  if (!set || !timeline) return <p>This rhythm is not part of this build of the app.</p>;
  const abc = rhythmAbc(set.meter, pattern);
  const active = run.phase === 'count' || run.phase === 'play';
  const marked =
    active && current >= 0 && timeline.onsets[current] ? [timeline.onsets[current]!.startChar] : [];
  const clapping = prefs.value.micTaps && micState.value === 'on';

  const hear = () =>
    void run.start(timeline, {
      demo: true,
      sound: (origin) => {
        player.current = playSequence(
          timeline.onsets.map((o) => ({
            at: o.ms / 1000,
            dur: Math.max(0.1, ((o.beats * timeline.beatMs) / 1000) * 0.9),
            midi: DEMO_NOTE,
          })),
          { startAt: origin, voice: 'hum', gain: 0.2 },
        );
      },
    });

  const { match } = finished?.outcome.judgement ?? { match: null };
  return (
    <div
      class="drill"
      data-testid="drill-tap-rhythm"
      data-phase={run.phase}
      data-demo={run.demo ? 'yes' : 'no'}
      data-set={set.id}
      data-meter={set.meter}
      data-pattern={pattern}
      data-bpm={timeline.bpm}
      data-start={run.origin ? run.origin.perf.toFixed(1) : ''}
      data-origin-audio={run.origin ? run.origin.audio.toFixed(5) : ''}
    >
      <p class="prompt">
        {fresh ? 'New: ' : ''}
        {set.prompt}
      </p>
      {fresh && !finished && (
        <p class="small left" data-testid="tap-how">
          How it goes: first you hear {countInWords()} of clicks. That is the count-in, and it gives
          you the speed. {prefs.value.clickThrough ? 'The clicks then carry on' : 'Then they stop'}{' '}
          and you tap the rhythm written here. Every note is tapped once, at its start. A longer
          note is still one tap, followed by waiting while the count goes on.
        </p>
      )}
      <div style={{ width: '100%' }}>
        <Notation
          abc={abc}
          current={marked}
          label={`${set.title}: a rhythm of two bars in ${set.meter}`}
        />
      </div>
      <p class="small muted">
        {timeline.bpm} beats a minute, {timeline.beatsPerBar} beats in a bar.
      </p>
      {!finished && (
        <Dock playing={active}>
          {run.phase === 'ready' && (
            <div class="row">
              <button
                type="button"
                class="primary big"
                ref={startButton}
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
          {active && (
            <div class="row">
              <BeatLights
                beatsPerBar={timeline.beatsPerBar}
                beat={run.beat}
                countIn={timeline.countInBeats}
                phase={run.phase}
              />
              <span class="pill" role="status" data-testid="run-status">
                {run.demo ? 'Listen' : run.phase === 'count' ? 'Count-in' : 'Tap'}
              </span>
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
          <TapPad disabled={!active || run.demo} />
        </Dock>
      )}
      {!finished && (
        <p class="small muted">
          Tap the big button, press the space bar, or play any key on your keyboard
          {clapping ? ', or clap' : ''}.
        </p>
      )}
      {finished && match && (
        <>
          <RunReport timeline={finished.outcome.timeline} judgement={finished.outcome.judgement} />
          {finished.learned && (
            <p class="small note-box" data-testid="learned-offset">
              This run also taught the app where your {KIND_WORDS[finished.learned.kind]} usually
              fall on this device: about {Math.round(Math.abs(finished.learned.offset))} ms{' '}
              {finished.learned.offset < 0 ? 'before' : 'after'} the click. From now on that much is
              taken off before your timing is marked.
            </p>
          )}
          <Outcome result={finished.result} auto={false} onNext={() => onDone(finished.result)}>
            {match.wrong === 0 ? (
              finished.result.grade === 3 ? (
                <>All {match.total} notes in time.</>
              ) : (
                <>All {match.total} notes there, but unevenly spaced.</>
              )
            ) : finished.result.correct ? (
              <>
                {match.hits.length} of {match.total} notes in time: through, with a slip.
              </>
            ) : (
              <>
                {match.hits.length} of {match.total} notes in time. It will come round again.
              </>
            )}
          </Outcome>
        </>
      )}
    </div>
  );
}
