// Tapping a flow back without the record: the bars as notes, a count-in, and
// the beat. Slower first, and faster once it holds.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { useAwake, useBoxSize } from '../../app/hooks';
import { href } from '../../app/router';
import { now } from '../../app/state';
import { startBeat, type Beating } from '../../audio/beats';
import { audioReady, feedbackSound, playSequence, type Sequence } from '../../audio/engine';
import { someBars, type Flow } from '../../engine/flow/flow';
import { flowAbc, perLine } from '../../engine/flow/written';
import { parseScore } from '../../engine/score/score';
import { passageTimeline, type Timeline } from '../../engine/time/timeline';
import { Dock } from '../../ui/Dock';
import { Notation } from '../../ui/Notation';
import { PageTop } from '../../ui/PageTop';
import { TapPad } from '../../ui/TapPad';
import { BeatLights, RunReport, RunStatus } from '../time/parts';
import { EMPTY_TIMELINE, useCurrentOnset, useTimedRun, type RunOutcome } from '../time/run';
import { chosenBeat } from './Beat';
import { fetchBeat, NoBeat } from './fetched';
import { speedUnder, useLoops } from './loops';
import { Speeds, SPEEDS } from './Hear';
import { useFlow } from './keep';
import { AT_ONCE, partAt, partName, Parts, partsOf, type Part } from './Parts';
import { nameOf } from './SheetPage';
import { layOut, tapped } from './sound';

/** This share of the syllables in time, and the next speed is worth a try. */
const HOLDS = 0.9;

/** When each syllable comes, and where it stands in the text that is drawn. */
function timelineOf(abc: string, bpm: number): Timeline {
  const score = parseScore(abc);
  const bars = score.bars.map((bar) => bar.number);
  return passageTimeline(score, Math.min(...bars), Math.max(...bars), bpm, { pitched: false });
}

/** The page for tapping a flow back. It can begin with the bars that were being looked at: `bar` is one of them, from 1. */
export function TapBackPage({ id, bar }: { id: string; bar: number }) {
  const { flow, change } = useFlow(id);
  if (!flow || flow.syllables.length === 0)
    return (
      <main class="page" data-testid={flow === undefined ? 'loading' : 'no-flow'}>
        <PageTop title="Tap it back" label="Rap flow" tone="slate" above={`flow/on/${id}`} />
        {flow !== undefined && (
          <p class="note-box">
            There is nothing to tap here yet. <a href={href('flow')}>All your flows</a>
          </p>
        )}
      </main>
    );
  return <TapBack id={id} flow={flow} bar={bar} change={change} />;
}

function TapBack(props: { id: string; flow: Flow; bar: number; change: (next: Flow) => void }) {
  const { id, flow, bar, change } = props;
  const parts = useMemo(() => partsOf(flow.bars), [flow.bars]);
  const [part, setPart] = useState<Part | null>(
    parts.length > 1 ? partAt(flow.bars, bar - 1) : null,
  );
  const [percent, setPercent] = useState<number>(SPEEDS[0]);
  const [outcome, setOutcome] = useState<RunOutcome | null>(null);
  const shown = useMemo(() => (part ? someBars(flow, part.from, part.count) : flow), [flow, part]);
  const loops = useLoops();
  const beatId = loops.under(flow);
  // Under a recorded beat everything is counted as that recording goes, to the hair.
  const bpm = speedUnder(loops.called(beatId), (flow.bpm * percent) / 100);
  const box = useRef<HTMLDivElement>(null);
  const { width } = useBoxSize(box);
  const bars = perLine(width, flow.words.trim() !== '');
  const abc = useMemo(() => flowAbc(shown, bars), [shown, bars]);
  const timeline = useMemo(
    () => (shown.syllables.length > 0 ? timelineOf(abc, bpm) : null),
    [abc, bpm],
  );
  const under = { id: beatId, bpm, cut: flow.cut, without: chosenBeat().without };
  const beating = useRef<Beating | null>(null);
  /** Counts what was asked for: a start that had to wait for the beat may have been overtaken. */
  const asked = useRef(0);
  // The beat is worked out as soon as the speed is known, so that it is there when it is wanted.
  useEffect(() => void fetchBeat(under), [bpm, beatId]);
  const taps = useRef<Sequence | null>(null);
  const main = useRef<HTMLButtonElement>(null);
  const fold = useRef<HTMLDetailsElement>(null);

  const quiet = () => {
    asked.current += 1;
    beating.current?.stop();
    taps.current?.stop();
  };
  const onDone = (done: RunOutcome) => {
    setOutcome(done);
    const { hits, total } = done.judgement.match;
    feedbackSound(done.judgement.correct);
    if (part) return;
    const best = flow.best;
    // A faster go is better, and at the same speed one with more in time.
    const isBetter =
      hits.length >= HOLDS * total || !best
        ? !best || percent > best.percent || (percent === best.percent && hits.length > best.hits)
        : percent === best.percent && hits.length > best.hits;
    if (isBetter)
      change({ ...flow, best: { percent, hits: hits.length, of: total, at: now().getTime() } });
  };
  const run = useTimedRun({ accept: 'taps', onDone });
  const current = useCurrentOnset(run, timeline ?? EMPTY_TIMELINE);
  const isOn = run.phase === 'count' || run.phase === 'play';
  useAwake(isOn);
  useEffect(() => quiet, []);
  useEffect(() => main.current?.focus({ preventScroll: true }), [run.phase === 'done']);

  const start = async (demo: boolean) => {
    if (!timeline) return;
    setOutcome(null);
    run.reset();
    asked.current += 1;
    const mine = asked.current;
    await audioReady();
    // Without a beat there are still the clicks before it.
    const beat = await fetchBeat(under);
    if (mine !== asked.current) return;
    void run.start(timeline, {
      demo,
      // Without its beat the metronome goes on instead.
      clickThrough: !beat,
      sound: (origin) => {
        const until = origin + timeline.lengthMs / 1000;
        // The beat is where it was when the flow was taken down over it.
        const before = -(part?.from ?? 0) - (beatId === flow.beat ? (flow.beatBar ?? 0) : 0);
        beating.current = beat && startBeat(beat, { at: origin, until, before });
        if (!demo) return;
        const how = { percent, syllables: true, asTapped: false, countIn: 0, times: 1 };
        const { syllables } = layOut(shown, how, bpm);
        taps.current = playSequence(tapped(syllables), { startAt: origin });
      },
    });
  };
  const stop = () => {
    quiet();
    run.stop();
  };
  const again = (next: { percent?: number; part?: Part | null }) => {
    if (isOn) stop();
    run.reset();
    setOutcome(null);
    if (next.percent !== undefined) setPercent(next.percent);
    if (next.part !== undefined) setPart(next.part);
  };

  const match = outcome?.judgement.match;
  const holds = !!match && match.hits.length >= HOLDS * match.total;
  const faster = SPEEDS.find((speed) => speed > percent);
  /** The bars to go on with. Where nobody raps there is nothing to learn. */
  const next =
    part &&
    parts.find(
      (one) => one.from > part.from && someBars(flow, one.from, one.count).syllables.length > 0,
    );
  const which = (
    <Parts
      flow={flow}
      part={part}
      disabled={isOn}
      hasAll
      onPick={(p) => {
        if (fold.current) fold.current.open = false;
        again({ part: p });
      }}
    />
  );
  const marked =
    isOn && timeline && current >= 0 ? [timeline.onsets[current]!.startChar] : undefined;
  return (
    <main
      class="page"
      data-testid="flow-tap"
      data-phase={run.phase}
      data-demo={run.demo ? 'yes' : 'no'}
      data-bpm={bpm}
      data-start={run.origin ? run.origin.perf.toFixed(1) : ''}
      data-onsets={timeline?.onsets.map((one) => Math.round(one.ms)).join(' ') ?? ''}
    >
      <PageTop
        title={nameOf(flow)}
        label="Tap it back"
        tone="slate"
        above={`flow/on/${id}`}
        brief
      />
      <Speeds
        bpm={flow.bpm}
        percent={percent}
        disabled={isOn}
        onPick={(speed) => again({ percent: speed })}
      />
      {parts.length > 1 &&
        (flow.bars > AT_ONCE ? (
          <details class="fold flow-choose" ref={fold}>
            <summary data-testid="tap-which">
              {part ? `${partName(part)} of ${flow.bars}` : `All ${flow.bars} bars`}
            </summary>
            {which}
          </details>
        ) : (
          which
        ))}
      <div class="drill flow-tapping">
        <div class="flow-notes" ref={box} data-testid="flow-notes" data-bars-a-line={bars}>
          <Notation
            abc={abc}
            asItStands
            {...(marked ? { current: marked } : {})}
            follow={shown.bars / bars > 4}
            label={`The rhythm of ${plural(shown.bars, 'bar')}, as notes`}
          />
        </div>
        <NoBeat />
        {!outcome && (
          <Dock playing={isOn}>
            {isOn ? (
              <div class="row">
                <BeatLights
                  beatsPerBar={4}
                  beat={run.beat}
                  countIn={timeline!.countInBeats}
                  phase={run.phase}
                />
                <RunStatus demo={run.demo} phase={run.phase} doing="Tap" />
                <button type="button" class="quiet" onClick={stop} data-testid="tap-stop">
                  Stop
                </button>
              </div>
            ) : (
              <div class="row">
                <button
                  type="button"
                  class="primary big"
                  ref={main}
                  disabled={!timeline}
                  onClick={() => void start(false)}
                  data-testid="start-run"
                >
                  Start
                </button>
                <button
                  type="button"
                  disabled={!timeline}
                  onClick={() => void start(true)}
                  data-testid="hear-run"
                >
                  Hear it
                </button>
              </div>
            )}
            <TapPad disabled={!isOn || run.demo} />
          </Dock>
        )}
        {!outcome && (
          <p class="small muted">
            {timeline
              ? 'Clicks count you in, then the beat plays. Tap every syllable: the space bar, F and J taking turns, the pad, or any key of your keyboard.'
              : 'There is no syllable in these bars.'}
          </p>
        )}
        {outcome && match && (
          <>
            <p class="flow-result" data-testid="flow-result" data-holds={holds ? 'yes' : 'no'}>
              <strong>
                {match.hits.length} of {match.total}
              </strong>{' '}
              syllables in time.{' '}
              {holds
                ? faster
                  ? 'It holds. A little faster?'
                  : next
                    ? `It holds at full speed. On to ${partName(next).toLowerCase()}?`
                    : part
                      ? 'It holds at full speed. Now all of it?'
                      : 'That is the whole flow, as fast as it goes.'
                : 'Once more at this speed, or hear it first.'}
            </p>
            <RunReport timeline={outcome.timeline} judgement={outcome.judgement} />
            <div class="row">
              {holds && faster ? (
                <button
                  type="button"
                  class="primary"
                  ref={main}
                  onClick={() => again({ percent: faster })}
                  data-testid="go-faster"
                >
                  {Math.round((flow.bpm * faster) / 100)} beats a minute
                </button>
              ) : holds && part ? (
                <button
                  type="button"
                  class="primary"
                  ref={main}
                  onClick={() => again({ part: next ?? null, percent: SPEEDS[0] })}
                  data-testid="go-on"
                >
                  {next ? partName(next) : 'All of it'}
                </button>
              ) : null}
              <button
                type="button"
                class={holds && (faster || part) ? '' : 'primary'}
                {...(holds && (faster || part) ? {} : { ref: main })}
                onClick={() => again({})}
                data-testid="once-more"
              >
                Once more
              </button>
              <button type="button" onClick={() => void start(true)} data-testid="hear-again">
                Hear it
              </button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
