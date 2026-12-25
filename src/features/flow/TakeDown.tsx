// Taking a flow down. With a record, which plays somewhere else, the beat is
// tapped first and then the syllables. Over the app's own drums the beat is
// known, and only the syllables are tapped.

import { useEffect, useRef, useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { useAwake } from '../../app/hooks';
import { viewWindow } from '../../app/host';
import { go, href } from '../../app/router';
import { now } from '../../app/state';
import { startDrums, type Drums } from '../../audio/drums';
import { audio, audioReady, audioTimeOf } from '../../audio/engine';
import { barsAhead, bpmOf, type Beat } from '../../engine/flow/beat';
import { flowFrom } from '../../engine/flow/flow';
import type { Hand } from '../../engine/flow/snap';
import {
  barAt,
  endOf,
  exactBeat,
  newTake,
  takenFrom,
  tapBeat,
  tapSyllable,
  type Take,
} from '../../engine/flow/take';
import { PageTop } from '../../ui/PageTop';
import { RangeInput } from '../../ui/RangeInput';
import { BeatLights } from '../time/parts';
import { storedOffsets } from '../time/run';
import { keepFlow, newFlowId } from './keep';
import { Pads, type PadTap } from './Pads';

const LENGTHS = [4, 8, 16, null] as const;

/** So many taps on the beat after the verse settle where its bars lie. */
const ONCE_MORE = 4;

/** How long after the last tap that counts nothing under a finger may react, in ms: hands go on for a beat or two. */
const SETTLE = 1000;

/** Seconds from pressing Start to the first drum. */
const START_IN = 0.3;

/** How late a hand is on its own words. Where this device's delay has been measured it is taken off beforehand. */
const MEASURED: Hand = { late: 0, spread: 25 };
const UNMEASURED: Hand = { late: 40, spread: 45 };

/** The clock that taps are timed on, in milliseconds: the page's own, or that of the drums as they are heard. */
interface Clock {
  now: () => number;
  of: (t: number) => number;
}
const PAGE: Clock = { now: () => performance.now(), of: (t) => t };

/** Which beat is sounding, counted from the first, drawn anew with every beat. */
function useBeat(beat: Beat | null, clock: Clock, isOn: boolean): number | null {
  const [index, setIndex] = useState<number | null>(null);
  useEffect(() => {
    if (!beat || !isOn) return setIndex(null);
    // Frames are drawn by the window the app is seen in.
    const shown = viewWindow();
    let frame = 0;
    const step = () => {
      setIndex(Math.floor((clock.now() - beat.first) / beat.ms));
      frame = shown.requestAnimationFrame(step);
    };
    step();
    return () => shown.cancelAnimationFrame(frame);
  }, [beat, clock, isOn]);
  return index;
}

type Phase = 'ready' | 'on' | 'over' | 'again';

export function TakeDown({ withDrums }: { withDrums: boolean }) {
  const [phase, setPhase] = useState<Phase>(withDrums ? 'ready' : 'on');
  const [bpm, setBpm] = useState(88);
  const [clock, setClock] = useState<Clock>(PAGE);
  const [take, setTake] = useState<Take>(() => newTake(4));
  const latest = useRef(take);
  const drums = useRef<Drums | null>(null);
  const hand = useRef<Hand | undefined>(undefined);
  /** How many taps on the beat there were when the verse was over. */
  const before = useRef(0);
  /** What comes when the hands have come to rest. */
  const rest = useRef(0);
  const start = useRef<HTMLButtonElement>(null);
  const beat = useBeat(take.beat, clock, phase !== 'ready');
  useAwake(phase !== 'ready');

  const change = (next: Take) => {
    latest.current = next;
    setTake(next);
  };
  const quiet = () => {
    drums.current?.stop();
    drums.current = null;
    window.clearTimeout(rest.current);
  };
  const startOver = () => {
    quiet();
    change(newTake(latest.current.bars));
    setPhase(withDrums ? 'ready' : 'on');
  };
  /** The tapping is over, and a moment later comes what is next. */
  const settle = (next: () => void) => {
    quiet();
    setPhase('over');
    rest.current = window.setTimeout(next, SETTLE);
  };
  /** What the taps so far come to. */
  const read = () => {
    const taken = takenFrom(latest.current, hand.current);
    return taken && flowFrom(taken);
  };
  const finish = () => {
    const flow = read();
    if (!flow) return startOver();
    const id = newFlowId();
    const made = now().getTime();
    const by = withDrums ? 'app' : 'record';
    void keepFlow(id, { ...flow, title: '', artist: '', words: '', made, by }).then(() =>
      go(`flow/on/${id}`),
    );
  };
  /** The verse is over. Where it could lie a slot earlier or later just as well, the beat once more will tell. */
  const over = () =>
    settle(() => {
      if (withDrums || !read()?.isUnsure) return finish();
      before.current = latest.current.beats.length;
      setPhase('again');
    });

  const begin = async () => {
    await audioReady();
    const at = audio().currentTime + START_IN;
    quiet();
    drums.current = startDrums({ bpm, at });
    const of = (t: number) => (audioTimeOf(t) - at) * 1000;
    setClock({ now: () => of(performance.now()), of });
    change(newTake(latest.current.bars, exactBeat(0, 60_000 / bpm)));
    setPhase('on');
  };

  const tap = ({ pad, t, source }: PadTap) => {
    if (pad === 'beat') {
      change(tapBeat(latest.current, clock.of(t)));
      const more = latest.current.beats.length - before.current;
      if (phase === 'again' && more >= ONCE_MORE) settle(finish);
      return;
    }
    const measured = withDrums ? storedOffsets()[source] : 0;
    if (withDrums) hand.current = measured === undefined ? UNMEASURED : MEASURED;
    change(tapSyllable(latest.current, clock.of(t) - (measured ?? 0)));
  };

  // The verse ends by itself: whoever taps has no hand free to end it.
  useEffect(() => {
    const end = endOf(take);
    if (phase !== 'on' || end === null) return;
    const timer = window.setTimeout(over, Math.max(0, end - clock.now()));
    return () => window.clearTimeout(timer);
  }, [take, phase]);
  useEffect(() => {
    start.current?.focus({ preventScroll: true });
    return quiet;
  }, []);

  const bar = phase === 'on' ? barAt(take, clock.now()) : null;
  const count = take.syllables.length;
  const isTapped = take.beats.length > 0 || count > 0;
  const stage = phase === 'on' ? (bar ? 'verse' : take.beat ? 'known' : 'beat') : phase;
  return (
    <main
      class="page"
      data-testid="flow-take"
      data-stage={stage}
      data-beats={take.beats.length}
      data-syllables={count}
      data-bpm={take.beat ? bpmOf(take.beat).toFixed(2) : ''}
      // When the first drum is heard, on the page's clock.
      {...(withDrums && phase !== 'ready'
        ? { 'data-start': (performance.now() - clock.now()).toFixed(1) }
        : {})}
    >
      <PageTop
        title={withDrums ? 'Over a beat' : 'Tap a flow'}
        label="Rap flow"
        tone="slate"
        above="flow"
        brief
      />
      <section class="card flow-take">
        <div class="flow-says" role="status" data-testid="flow-says">
          <Says stage={stage} take={take} bar={bar} withDrums={withDrums} />
        </div>
        {stage === 'ready' ? (
          <Tempo bpm={bpm} onChange={setBpm} />
        ) : (
          <BeatLights beatsPerBar={4} beat={beat} countIn={Infinity} phase="count" />
        )}
        {stage === 'ready' ? (
          <button
            type="button"
            class="primary big"
            ref={start}
            onClick={() => void begin()}
            data-testid="flow-start"
          >
            Start the drums
          </button>
        ) : (
          <Pads
            has={stage === 'again' ? ['beat'] : withDrums ? ['syllable'] : ['beat', 'syllable']}
            waits={stage === 'over' ? ['beat', 'syllable'] : stage === 'beat' ? ['syllable'] : []}
            onTap={tap}
          />
        )}
        <div class="row">
          {stage === 'verse' && (
            <button type="button" onClick={over} data-testid="flow-stop">
              Stop here
            </button>
          )}
          {stage === 'again' && (
            <button type="button" onClick={finish} data-testid="flow-skip">
              Go on without it
            </button>
          )}
          {stage !== 'ready' && (isTapped || withDrums) && (
            <button type="button" class="quiet" onClick={startOver} data-testid="flow-over">
              Start over
            </button>
          )}
        </div>
      </section>
      {(stage === 'ready' || stage === 'beat' || stage === 'known') && (
        <section class="flow-length">
          <h2>How much of it</h2>
          <div class="tempo-row" role="group" aria-label="How many bars">
            {LENGTHS.map((bars) => (
              <button
                type="button"
                class={`chip${take.bars === bars ? ' on' : ''}`}
                aria-pressed={take.bars === bars}
                onClick={() => change({ ...latest.current, bars })}
                data-testid={`bars-${bars ?? 'open'}`}
              >
                {bars === null ? 'Until I stop' : `${bars} bars`}
              </button>
            ))}
          </div>
          <p class="small muted">
            The bars are counted from your first syllable. Four are plenty for a first go: the
            rhythm of a verse mostly shows itself in them.
          </p>
          {withDrums && <Delay />}
        </section>
      )}
    </main>
  );
}

/** What to tap quick syllables with: two fingers on the keys, or two thumbs where there are none. */
const Fingers = () => (
  <>
    <span class="for-keys">with J and K taking turns</span>
    <span class="for-thumbs">with two thumbs</span>
  </>
);

/** What to do now, in a line or two. */
function Says(props: {
  stage: 'ready' | 'beat' | 'known' | 'verse' | 'over' | 'again';
  take: Take;
  bar: { bar: number; of: number } | null;
  withDrums: boolean;
}) {
  const { stage, take, bar, withDrums } = props;
  switch (stage) {
    case 'ready':
      return (
        <p>
          The drums play, and you say your words over them, out loud or in your head. Tap every
          syllable as you say it, <Fingers />.
        </p>
      );
    case 'beat':
      return (
        <p>
          {take.beats.length === 0
            ? 'Put the record on and tap along with its beat. Begin on a one: the beat where you would start to count.'
            : `Go on: ${plural(4 - take.beats.length, 'more tap')} and there is a line to follow.`}
        </p>
      );
    case 'known':
      return withDrums ? (
        <p>Come in whenever you like. The bars are counted from your first syllable.</p>
      ) : (
        <>
          <p>
            <strong class="flow-bpm">{Math.round(bpmOf(take.beat!))}</strong> beats a minute. Do the
            lights keep time with the music?
          </p>
          <p class="small" data-testid="flow-reach">
            {reachWords(take)} When the verse comes, tap every syllable instead, <Fingers />.
          </p>
        </>
      );
    case 'verse':
      return (
        <p>
          <strong class="flow-bpm flow-verse">
            {take.bars === null ? `Bar ${bar!.bar}` : `Bar ${bar!.bar} of ${bar!.of}`}
          </strong>
          {plural(take.syllables.length, 'syllable')} so far. It ends by itself
          {take.bars === null ? ' when you stop tapping' : ''}.
        </p>
      );
    case 'over':
      return (
        <p>
          <strong class="flow-bpm flow-verse">That was it.</strong>
          {plural(take.syllables.length, 'syllable')}. They are being put in their slots.
        </p>
      );
    case 'again':
      return (
        <p>
          Nearly there. The beat before the verse was too short to say for certain where the bars
          lie. Let the record play on, and tap four more beats.
        </p>
      );
  }
}

/** For how long the beat is known well enough, as a sentence. */
function reachWords({ beat, bars }: Take): string {
  const reach = barsAhead(beat!);
  const wanted = bars ?? 16;
  if (reach === 0) return 'Tap a few more beats: the more there are, the better it is known.';
  if (reach < wanted)
    return `It is known well enough for ${plural(reach, 'bar')}. Tap on, and it holds for longer.`;
  return 'It is known well enough for the whole of it.';
}

function Tempo({ bpm, onChange }: { bpm: number; onChange: (bpm: number) => void }) {
  return (
    <label class="flow-tempo">
      <span>
        <strong class="flow-bpm">{bpm}</strong> beats a minute
      </span>
      <RangeInput
        min={60}
        max={150}
        step={1}
        value={bpm}
        aria-label="Beats a minute"
        aria-valuetext={`${bpm} beats a minute`}
        onInput={(e) => onChange(Number((e.target as HTMLInputElement).value))}
        data-testid="flow-tempo"
      />
    </label>
  );
}

/** Whether the app knows how late taps arrive here. */
function Delay() {
  const known = storedOffsets();
  if (known.pad !== undefined || known.keys !== undefined) return null;
  return (
    <p class="note-box small" data-testid="flow-delay">
      Sound and taps both take a moment to get through a device, and here nobody has measured how
      long. The app goes by the taps themselves, but all of them may come out one slot late.{' '}
      <a href={href('time')}>Measure it once</a>, and it is taken off.
    </p>
  );
}
