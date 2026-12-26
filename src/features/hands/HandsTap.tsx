// Two bars for two hands, tapped with one finger of each. No instrument is
// needed for it: what is learned here is whose turn it is.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { learner } from '../../app/state';
import { feedbackSound, playSequence, type Sequence } from '../../audio/engine';
import { handsAbc, HANDS_SETS } from '../../content/hands';
import { Outcome } from '../../drills/common';
import type { DrillProps, DrillResult } from '../../drills/types';
import { gradeHands, judgeHands, type HandsJudgement } from '../../engine/hands/judge';
import { handsPassage } from '../../engine/hands/meet';
import { parseScore } from '../../engine/score/score';
import { atTarget, nextTempo, tempoLadder } from '../../engine/time/tempo';
import { Dock } from '../../ui/Dock';
import { Notation } from '../../ui/Notation';
import { BeatLights, countInWords, RunStatus, TempoRow } from '../time/parts';
import { useCurrentOnset, useTimedRun, type RunOutcome } from '../time/run';
import { Braid, BraidKey } from '../../ui/Braid';
import { HandsReport } from './Report';
import { KEY_OF, sideOfKey, TwoPads } from './TwoPads';

/** The pattern that each set showed last, so that the same one does not come twice running. */
const last = new Map<string, number>();

function drawn(id: string, count: number): number {
  const others = Array.from({ length: count }, (_, i) => i).filter((i) => i !== last.get(id));
  const one = others[Math.floor(Math.random() * others.length)] ?? 0;
  last.set(id, one);
  return one;
}

/** The two notes it is played with, when it is played to the learner: a high one and a low one. */
const SOUND = { right: 76, left: 52 } as const;

export function HandsTap({ def, fresh, onDone }: DrillProps) {
  const set = HANDS_SETS.find(({ id }) => id === def.params.set);
  const [which] = useState(() => (set ? drawn(set.id, set.patterns.length) : 0));
  const target = set?.bpm ?? 72;
  const state = learner().get(def.id);
  const best = state?.level ?? 0;
  const [bpm, setBpm] = useState(() => nextTempo(best, target, state?.missesInARow ?? 0));
  const abc = useMemo(() => (set ? handsAbc(set.meter, set.patterns[which]!) : ''), [set, which]);
  const score = useMemo(() => parseScore(abc || 'X:1\nK:C\nz4|]'), [abc]);
  const { timeline, moments } = useMemo(() => handsPassage(score, 1, 2, bpm), [score, bpm]);
  const [finished, setFinished] = useState<{
    judgement: HandsJudgement;
    result: DrillResult;
    bpm: number;
  } | null>(null);
  const startedAt = useRef(performance.now());
  const player = useRef<Sequence | null>(null);
  const startButton = useRef<HTMLButtonElement>(null);

  const onRunDone = ({ played, judgement: one, timeline: at }: RunOutcome) => {
    const judgement = judgeHands(
      moments,
      played.flatMap(({ ms, source, key }) =>
        key === undefined
          ? []
          : [{ ms: ms - (one.offsets[source]?.offset ?? 0), midi: KEY_OF[sideOfKey(key)] }],
      ),
      at.lengthMs,
    );
    const { correct, grade, wrong, total } = gradeHands(judgement);
    const result: DrillResult = {
      correct,
      // Below the speed that is aimed at it is a step on the way.
      grade: grade === 3 && !atTarget(at.bpm, target) ? 2 : grade,
      ms: performance.now() - startedAt.current,
      source: one.source,
      wrong,
      total,
      level: at.bpm,
    };
    setFinished({ judgement, result, bpm: at.bpm });
    feedbackSound(correct);
  };
  const run = useTimedRun({ accept: 'taps', onDone: onRunDone });
  const current = useCurrentOnset(run, timeline);
  useEffect(() => {
    startButton.current?.focus({ preventScroll: true });
    return () => player.current?.stop();
  }, []);
  if (!set) return <p>This rhythm is not part of this build of the app.</p>;

  const active = run.phase === 'count' || run.phase === 'play';
  const hear = () =>
    void run.start(timeline, {
      demo: true,
      sound: (origin) => {
        player.current = playSequence(
          moments.flatMap(({ ms, notes }) =>
            notes.map(({ side, beats }) => ({
              at: ms / 1000,
              dur: Math.max(0.1, ((beats * timeline.beatMs) / 1000) * 0.9),
              midi: SOUND[side],
            })),
          ),
          { startAt: origin, voice: 'hum', gain: 0.2 },
        );
      },
    });
  return (
    <div
      class="drill"
      data-testid="drill-hands-tap"
      data-phase={run.phase}
      data-demo={run.demo ? 'yes' : 'no'}
      data-set={set.id}
      data-pattern={which}
      data-bpm={bpm}
      data-target={target}
      data-start={run.origin ? run.origin.perf.toFixed(1) : ''}
      data-origin-audio={run.origin ? run.origin.audio.toFixed(5) : ''}
    >
      <p class="prompt">
        {fresh ? 'New: ' : ''}
        {set.prompt}
      </p>
      {fresh && !finished && (
        <p class="small left" data-testid="hands-how">
          One finger of each hand, on the two buttons or on the keys F and J. First you hear{' '}
          {countInWords()} of clicks. Do not try to follow two lines. Read the tiles from left to
          right: each one says who has a turn.
        </p>
      )}
      {!finished && (
        <>
          <div class="hands-view">
            <Braid
              moments={moments}
              beats={timeline.beats}
              beatsPerBar={timeline.beatsPerBar}
              {...(active && current >= 0 ? { current } : {})}
              label="Whose turn it is"
              isRhythm
            />
            {fresh && !active && <BraidKey />}
            <div style={{ width: '100%' }}>
              <Notation
                abc={abc}
                current={
                  active && current >= 0
                    ? (moments[current]?.notes.map(({ startChar }) => startChar) ?? [])
                    : []
                }
                label={`${set.title}: two bars for two hands in ${set.meter}`}
              />
            </div>
          </div>
          <TempoRow
            ladder={tempoLadder(target)}
            bpm={bpm}
            target={target}
            best={best}
            disabled={active}
            onPick={setBpm}
          />
          <Dock playing={active}>
            {run.phase === 'ready' ? (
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
            ) : (
              <div class="row">
                <BeatLights
                  beatsPerBar={timeline.beatsPerBar}
                  beat={run.beat}
                  countIn={timeline.countInBeats}
                  phase={run.phase}
                />
                <RunStatus demo={run.demo} phase={run.phase} doing="Tap" />
                <button
                  type="button"
                  class="quiet"
                  onClick={() => {
                    player.current?.stop();
                    run.stop();
                  }}
                  data-testid="stop-run"
                >
                  Stop
                </button>
              </div>
            )}
            <TwoPads disabled={!active || run.demo} />
          </Dock>
          <p class="small muted">
            On a keyboard with a cable: any key below middle C with the left hand, any key above it
            with the right.
          </p>
        </>
      )}
      {finished && (
        <>
          <HandsReport
            judgement={finished.judgement}
            moments={moments}
            beats={timeline.beats}
            beatsPerBar={timeline.beatsPerBar}
            isRhythm
          />
          <Outcome result={finished.result} auto={false} onNext={() => onDone(finished.result)}>
            {finished.result.correct
              ? atTarget(finished.bpm, target)
                ? `Both hands through at ${finished.bpm}, the speed it is meant for.`
                : `Both hands through at ${finished.bpm}. The next step is ${nextTempo(finished.bpm, target)}.`
              : `Not yet at ${finished.bpm}. Each hand has to get through by itself. It will come round again, and slower is allowed.`}
          </Outcome>
        </>
      )}
    </div>
  );
}
