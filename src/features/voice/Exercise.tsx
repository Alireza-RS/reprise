// How every small singing exercise goes: the app sounds what is asked for, the
// learner sings it back, and the voice is drawn while it sounds. What is asked
// for and how a try is judged is for each exercise to say (plans.tsx).

import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { after, audio, audioReady, feedbackSound, perfTimeOf, playSung } from '../../audio/engine';
import { Outcome } from '../../drills/common';
import type { DrillProps } from '../../drills/types';
import { lengthOf, type VoicePoint } from '../../engine/voice/line';
import type { VoiceRange } from '../../engine/voice/range';
import { Dock } from '../../ui/Dock';
import { SignButton } from '../../ui/Sign';
import { VoiceGraph } from './Graph';
import { useHearing } from './hearing';
import { MicGate, rangeOf, useResultInView } from './parts';
import type { ExercisePlan, Judged, Seen, Sounded } from './plans';
import { RangeFinder } from './RangeFinder';

/** Seconds of singing after which a try is taken as it is, and seconds of silence after which the app says that it hears none. */
const LONGEST = 40;
const SILENT = 5;
/** Longest time on one breath that a finished picture shows whole, in ms. */
const WIDEST = 20_000;

/** Sings notes to the learner one after the other, and says when that ends on the audio clock. */
function soundAll({ midis, each }: Sounded): number {
  let at = audio().currentTime + 0.06;
  for (const midi of midis) {
    playSung(midi, { when: at, dur: each, gain: 0.3 });
    at += each;
  }
  return at;
}

const sameSeen = (a: Seen, b: Seen) =>
  a.say === b.say && a.detail === b.detail && a.share === b.share && a.count === b.count;

function Trying(props: DrillProps & { plan: ExercisePlan }) {
  const { plan, fresh, onDone } = props;
  const [phase, setPhase] = useState<'ready' | 'sound' | 'sing' | 'done'>('ready');
  const [seen, setSeen] = useState<Seen>({ say: '' });
  const [judged, setJudged] = useState<(Judged & { ms: number }) | null>(null);
  const [line, setLine] = useState<readonly VoicePoint[]>([]);
  const live = useRef({
    phase,
    since: 0,
    looked: 0,
    timer: 0,
    callOff: () => undefined as void,
    isLeft: false,
  });
  live.current.phase = phase;
  const button = useRef<HTMLButtonElement>(null);
  const startedAt = useRef(performance.now());

  const finish = () => {
    if (live.current.phase !== 'sing') return;
    live.current.phase = 'done';
    const whole = hearing.whole();
    const outcome = plan.judge(whole);
    setLine(whole);
    setJudged({ ...outcome, ms: performance.now() - startedAt.current });
    setPhase('done');
    feedbackSound(outcome.result.correct);
  };

  const hearing = useHearing((heard, t) => {
    const now = live.current;
    if (now.phase !== 'sing' || t - now.looked < 80) return;
    now.looked = t;
    const { points } = heard;
    const quiet = t - (points.at(-1)?.ms ?? now.since);
    const next = plan.watch(points, t);
    if (next.isOver || t - now.since > LONGEST * 1000) return finish();
    const said: Seen =
      points.length === 0 && quiet > SILENT * 1000
        ? {
            say: 'Nothing heard yet.',
            detail: 'Hum or sing “ah”, a little louder, or come nearer to the microphone.',
          }
        : next;
    setSeen((old) => (sameSeen(old, said) ? old : said));
  });

  /** Sounds what is asked for. Then it is the learner's turn, with a clean page. */
  const begin = async () => {
    window.clearTimeout(live.current.timer);
    live.current.callOff();
    await audioReady();
    if (live.current.isLeft) return;
    setPhase('sound');
    const until = perfTimeOf(soundAll(plan.asks));
    live.current.callOff = after((until - performance.now() + 60) / 1000, () => {
      const t = performance.now();
      live.current = { ...live.current, since: t, looked: 0 };
      hearing.clear(plan.about);
      setSeen(plan.watch([], t));
      setPhase('sing');
    });
  };

  useEffect(() => {
    button.current?.focus({ preventScroll: true });
    // Something met before needs no explanation, and no tap: it begins by itself.
    if (!fresh) live.current.timer = window.setTimeout(() => void begin(), 500);
    return () => {
      live.current.isLeft = true;
      live.current.callOff();
      window.clearTimeout(live.current.timer);
    };
  }, []);

  const isDone = phase === 'done';
  const { drill } = useResultInView(isDone);
  const isShown = isDone || !plan.isBlind;
  const past = Math.min(WIDEST, Math.max(6000, lengthOf(line) * 1.15));
  return (
    <div class="drill" ref={drill} data-testid="exercise" data-phase={phase}>
      <p class="prompt">{plan.prompt}</p>
      {fresh && phase === 'ready' && (
        <div class="small left" data-testid="exercise-how">
          {plan.how}
        </div>
      )}
      <VoiceGraph
        label={`${plan.bands.map((b) => b.label).join(', ')}. Your voice is a line across the graph.`}
        bands={isDone ? (plan.bandsAfter ?? plan.bands) : plan.bands}
        low={plan.low}
        high={plan.high}
        points={() => (isDone ? line : isShown && phase === 'sing' ? hearing.points : [])}
        now={() => (isDone ? (line.at(-1)?.ms ?? 0) : performance.now())}
        isRunning={phase === 'sing'}
        past={isDone ? past : undefined}
      />
      {!isDone && (
        <Dock playing={phase === 'sing'}>
          {phase === 'sing' ? (
            <>
              <div class="voice-say" role="status" data-testid="voice-say">
                <strong>{seen.say}</strong>
                {seen.detail && <span class="small">{seen.detail}</span>}
              </div>
              {seen.share !== undefined && (
                <div
                  class="voice-hold row"
                  data-testid="voice-hold"
                  data-share={seen.share.toFixed(2)}
                >
                  <div class="progress">
                    <span style={{ width: `${Math.min(1, seen.share) * 100}%` }} />
                  </div>
                  {seen.count && <span class="small">{seen.count}</span>}
                </div>
              )}
            </>
          ) : (
            <p class="voice-say" role="status">
              {phase === 'sound' ? 'Listen…' : ''}
            </p>
          )}
          <div class="row">
            <SignButton
              class={phase === 'ready' ? 'primary big' : ''}
              at={button}
              disabled={phase === 'sound'}
              onClick={() => void begin()}
              sign="play"
              says="Hear it again"
              words={phase === 'ready' && plan.sounds}
              data-testid="exercise-sound"
            />
            {phase === 'sing' && (
              <button type="button" class="quiet" onClick={finish} data-testid="exercise-stop">
                I am done
              </button>
            )}
          </div>
        </Dock>
      )}
      {isDone && (
        <SignButton
          class="quiet"
          onClick={() => soundAll(plan.answer ?? plan.asks)}
          sign="play"
          says="Hear it again"
          words={plan.answer && 'Hear how it goes'}
          data-testid="exercise-answer"
        />
      )}
      {isDone && judged && (
        <Outcome
          result={{ ...judged.result, ms: judged.ms, source: 'mic' }}
          auto={false}
          isPlaced
          onNext={() => onDone({ ...judged.result, ms: judged.ms, source: 'mic' })}
        >
          {judged.says}
        </Outcome>
      )}
    </div>
  );
}

/** Shows what is inside once the microphone listens and the learner's range is known. */
export function WithRange(props: { children: (range: VoiceRange) => ComponentChildren }) {
  const [range, setRange] = useState(() => rangeOf());
  return (
    <MicGate>
      {range ? (
        props.children(range)
      ) : (
        <>
          <p class="note-box" data-testid="range-first">
            First, half a minute to find where your voice is at ease. The notes the app asks for are
            chosen from there.
          </p>
          <RangeFinder onDone={setRange} />
        </>
      )}
    </MicGate>
  );
}

function Planned(
  props: DrillProps & { range: VoiceRange; make: (range: VoiceRange) => ExercisePlan },
) {
  const [plan] = useState(() => props.make(props.range));
  return <Trying {...props} plan={plan} />;
}

/** An exercise that chooses its notes from the learner's range. */
export function Exercise(props: DrillProps & { make: (range: VoiceRange) => ExercisePlan }) {
  return <WithRange>{(range) => <Planned {...props} range={range} />}</WithRange>;
}
