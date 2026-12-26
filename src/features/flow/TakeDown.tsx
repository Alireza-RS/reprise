// Taking a flow down. With a record, which plays somewhere else, the beat is
// tapped first and then the syllables. Over a beat that the app plays, a
// recorded one or a drum pattern, the beat is known, and only the syllables
// are tapped.

import { useEffect, useRef, useState } from 'preact/hooks';
import { plural } from '../../app/format';
import { useAwake } from '../../app/hooks';
import { viewWindow } from '../../app/host';
import { go, href } from '../../app/router';
import { now } from '../../app/state';
import { startBeat, type Beating } from '../../audio/beats';
import { audio, audioReady, audioTimeOf } from '../../audio/engine';
import { barsAhead, bpmOf, type Beat } from '../../engine/flow/beat';
import { flowFrom } from '../../engine/flow/flow';
import { grooveOf } from '../../engine/flow/grooves';
import { barOfLoop, bpmOfLoop } from '../../engine/flow/loops';
import type { Hand } from '../../engine/flow/snap';
import {
  barAt,
  endOf,
  exactBeat,
  LONG_SILENCE,
  newTake,
  SILENCE,
  slotAt,
  takenFrom,
  tapBeat,
  tapSyllable,
  type Take,
} from '../../engine/flow/take';
import { PageTop } from '../../ui/PageTop';
import { RangeInput } from '../../ui/RangeInput';
import { BeatLights } from '../time/parts';
import { storedOffsets } from '../time/run';
import { BeatPicture, BeatStyles, chooseBeat, chosenBeat } from './Beat';
import { useBeatSound } from './beatsound';
import { fetchBeat, NoBeat, type AskedBeat } from './fetched';
import { keepFlow, newFlowId } from './keep';
import { chooseLoop, LoopChips, LoopSays, useLoops } from './loops';
import { Pads, type PadTap } from './Pads';
import { useTiles, type Mark } from './Parts';

/** How much of it is taken down. Where no number of bars is chosen it ends with a silence: a whole song has longer ones in it than a verse. */
interface Length {
  id: string;
  words: string;
  bars: number | null;
  patience: number;
}
const LENGTHS: readonly Length[] = [
  ...[4, 8, 16].map((bars) => ({
    id: String(bars),
    words: `${bars} bars`,
    bars,
    patience: SILENCE,
  })),
  { id: 'open', words: 'Until I stop', bars: null, patience: SILENCE },
  { id: 'song', words: 'A whole song', bars: null, patience: LONG_SILENCE },
];
const isWhole = ({ bars, patience }: Take) => bars === null && patience === LONG_SILENCE;

/** So many taps on the beat after the verse settle where its bars lie. */
const ONCE_MORE = 4;

/** How long after the last tap that counts nothing under a finger may react, in ms: hands go on for a beat or two. */
const SETTLE = 1000;

/** Seconds from pressing Start to the first stroke. */
const START_IN = 0.3;

/** How late a hand is on its own words. Where this device's delay has been measured it is taken off beforehand. */
const MEASURED: Hand = { late: 0, spread: 25 };
const UNMEASURED: Hand = { late: 40, spread: 45 };

/** The clock that taps are timed on, in milliseconds: the page's own, or that of the beat as it is heard. */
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

export function TakeDown(props: {
  /** The app plays the beat. */
  withDrums: boolean;
  /** And the beat is a recorded one: this one, or where none is named the one that was chosen last. */
  recorded?: string;
}) {
  const { withDrums, recorded } = props;
  const [phase, setPhase] = useState<Phase>(withDrums ? 'ready' : 'on');
  const [id, setId] = useState(chosenBeat().id);
  const [bpm, setBpm] = useState(grooveOf(id).bpm);
  const loops = useLoops();
  /** The recorded beat that was picked on this page. */
  const [picked, setPicked] = useState<string | null>(null);
  const loop =
    recorded === undefined ? undefined : (loops.called(picked ?? recorded) ?? loops.chosen);

  const preview = useBeatSound();
  const [clock, setClock] = useState<Clock>(PAGE);
  const [take, setTake] = useState<Take>(() => newTake(4));
  const latest = useRef(take);
  const beating = useRef<Beating | null>(null);
  const hand = useRef<Hand | undefined>(undefined);
  /** How many taps on the beat there were when the verse was over. */
  const before = useRef(0);
  /** What comes when the hands have come to rest. */
  const rest = useRef(0);
  /** Where the syllables fell, for the picture that grows while they are tapped. */
  const [marks, setMarks] = useState<readonly Mark[]>([]);
  const start = useRef<HTMLButtonElement>(null);
  const isGone = useRef(false);
  // A recording is played as fast as it was recorded: that is how it sounds as it was made.
  const said: AskedBeat = loop
    ? { id: loop.id, bpm: bpmOfLoop(loop) }
    : { id, bpm, without: chosenBeat().without };
  const beat = useBeat(take.beat, clock, phase !== 'ready');
  useAwake(phase !== 'ready');

  const change = (next: Take) => {
    latest.current = next;
    setTake(next);
  };
  const quiet = () => {
    beating.current?.stop();
    beating.current = null;
    window.clearTimeout(rest.current);
  };
  /** A new take, as long as the last one was meant to be. */
  const anew = (own: Beat | null = null) => {
    const { bars, patience } = latest.current;
    change(newTake(bars, own, patience));
    setMarks([]);
  };
  const startOver = () => {
    quiet();
    anew();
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

    const made = now().getTime();
    const by = withDrums ? 'app' : 'record';
    // Over a recording it matters where in it the words came: a flow is heard again over the same bars.
    const under = !withDrums
      ? {}
      : loop
        ? { beat: loop.id, beatBar: barOfLoop(loop, flow) }
        : { beat: id };
    const name = newFlowId();
    void keepFlow(name, { ...flow, title: '', artist: '', words: '', made, by, ...under }).then(
      () => go(`flow/on/${name}`),
    );
  };
  /** The verse is over. Where it could lie a slot earlier or later just as well, the beat once more will tell. */
  const over = () =>
    settle(() => {
      const flow = read();
      // Which of the beats it is no further tap can tell, nor what went on in the middle of it.
      const isLoose = flow && flow.looseFrom === flow.syllables[0]!.slot;
      const isOpen = isLoose || flow?.doubts?.some(({ by }) => by === 1);
      if (withDrums || !isOpen) return finish();
      before.current = latest.current.beats.length;
      setPhase('again');
    });

  const begin = async () => {
    preview.stop();
    await audioReady();
    const beat = await fetchBeat(said);
    if (!beat || isGone.current) return;
    const at = audio().currentTime + START_IN;
    quiet();
    beating.current = startBeat(beat, { at });
    const of = (t: number) => (audioTimeOf(t) - at) * 1000;
    setClock({ now: () => of(performance.now()), of });
    // A recording counts as it goes, to the hair.
    anew(exactBeat(0, loop ? (beat.bar * 1000) / 4 : 60_000 / bpm));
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
    const at = clock.of(t) - (measured ?? 0);
    const had = latest.current.syllables.length;
    const next = tapSyllable(latest.current, at);
    change(next);
    const slot = slotAt(next, at);
    if (slot === null || next.syllables.at(-1) !== at) return;
    // Where the first tap was a slip the verse begins anew.
    setMarks((all) => [...(next.syllables.length > had ? all : []), { at: slot }]);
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
    return () => {
      isGone.current = true;
      quiet();
    };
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
        {stage === 'ready' && loop ? (
          <>
            <LoopChips
              id={loop.id}
              loops={loops.all}
              onPick={(next) => {
                setPicked(next.id);
                chooseLoop(next.id);
                void preview.change({ id: next.id, bpm: bpmOfLoop(next) });
              }}
            />
            <LoopSays loop={loop} />
            <BeatLights beatsPerBar={4} beat={preview.beat} countIn={Infinity} phase="count" />
            <p class="small">
              <a href={href('flow/drums')} data-testid="to-plain">
                Only drums, at any speed
              </a>
              {' · '}
              <a href={href('beats')} data-testid="to-shelf">
                All beats, and your own
              </a>
            </p>
          </>
        ) : stage === 'ready' ? (
          <>
            <BeatStyles
              id={id}
              onPick={(next) => {
                const its = grooveOf(next).bpm;
                setId(next);
                setBpm(its);
                chooseBeat({ id: next });
                void preview.change({ ...said, id: next, bpm: its });
              }}
            />
            <BeatPicture id={id} changes={{ without: chosenBeat().without }} at={preview.at} />
            <Tempo
              bpm={bpm}
              onChange={setBpm}
              onSettled={(next) => void preview.change({ ...said, bpm: next })}
            />
            <p class="small">
              <a href={href('flow/over')} data-testid="to-over">
                Or over a recorded beat
              </a>
            </p>
          </>
        ) : (
          <BeatLights beatsPerBar={4} beat={beat} countIn={Infinity} phase="count" />
        )}
        {stage === 'ready' ? (
          <div class="row">
            <button
              type="button"
              class="primary big"
              ref={start}
              onClick={() => void begin()}
              data-testid="flow-start"
            >
              Start, and rap
            </button>
            <button
              type="button"
              onClick={() => (preview.at === null ? void preview.play(said) : preview.stop())}
              data-testid="flow-preview"
            >
              {preview.at === null ? 'Only hear the beat' : 'Stop the beat'}
            </button>
          </div>
        ) : (
          <Pads
            has={stage === 'again' ? ['beat'] : withDrums ? ['syllable'] : ['beat', 'syllable']}
            waits={stage === 'over' ? ['beat', 'syllable'] : stage === 'beat' ? ['syllable'] : []}
            onTap={tap}
          />
        )}
        {stage === 'ready' && <NoBeat />}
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
      {marks.length > 0 && (
        <SoFar
          marks={marks}
          bars={Math.max(take.bars ?? 0, bar?.bar ?? 0)}
          at={bar && beat !== null ? (beat - take.span!.from) * 4 : null}
        />
      )}
      {(stage === 'ready' || stage === 'beat' || stage === 'known') && (
        <section class="flow-length">
          <h2>How much of it</h2>
          <div class="tempo-row" role="group" aria-label="How many bars">
            {LENGTHS.map(({ id, words, bars, patience }) => {
              const isIt = take.bars === bars && (bars !== null || take.patience === patience);
              return (
                <button
                  type="button"
                  class={`chip${isIt ? ' on' : ''}`}
                  aria-pressed={isIt}
                  onClick={() => change({ ...latest.current, bars, patience })}
                  data-testid={`bars-${id}`}
                >
                  {words}
                </button>
              );
            })}
          </div>
          <p class="small muted" data-testid="flow-length-says">
            {isWhole(take)
              ? `It goes on until nothing has been tapped for ${LONG_SILENCE / 4} bars, or until you stop it.${
                  withDrums
                    ? ''
                    : ' Where nobody raps, tap the beat instead: a band is a little faster or slower after a break, and your taps keep the bars in line.'
                }`
              : 'The bars are counted from your first syllable. Four are plenty for a first go: the rhythm of a verse mostly shows itself in them.'}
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
          The beat plays, and you say your words over it, out loud or in your head. Tap every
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
          {plural(take.syllables.length, 'syllable')} so far.{' '}
          {isWhole(take)
            ? withDrums
              ? 'Stop it when the song is over.'
              : 'Tap the beat where nobody raps, and stop it when the song is over.'
            : `It ends by itself${take.bars === null ? ' when you stop tapping' : ''}.`}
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
          Nearly there. The beat was not tapped for long enough to say for certain where the bars
          lie. Let the record play on, and tap four more beats.
        </p>
      );
  }
}

/** The longest that the beat is trusted without a tap, in bars. */
const LONGEST = 16;

/** For how long the beat may be left alone before the verse begins, as a sentence. */
function reachWords({ beat }: Take): string {
  const reach = barsAhead(beat!, 4, LONGEST);
  if (reach === 0) return 'Tap on: the more beats there are, the better it is known.';
  if (reach < LONGEST)
    return `It is known well enough for a verse that begins within ${plural(reach, 'bar')}. If yours comes later, go on tapping until it does.`;
  return 'It is known very well now. The verse may come whenever it likes.';
}

/** What has been tapped so far, as a picture that grows. */
function SoFar(props: { marks: readonly Mark[]; bars: number; at: number | null }) {
  const { marks, bars, at } = props;
  const tiles = useTiles(marks, { bars: Math.max(1, bars), cut: 4 }, 4);
  return (
    <section class="flow-so-far" aria-hidden="true" data-testid="flow-so-far">
      <div class="flow-tiles">
        {tiles.map(({ part, picture }) => (
          <div class="flow-tile" key={part.from}>
            {picture(at)}
          </div>
        ))}
      </div>
    </section>
  );
}

function Tempo(props: {
  bpm: number;
  onChange: (bpm: number) => void;
  /** When the slider is let go. */
  onSettled: (bpm: number) => void;
}) {
  const { bpm, onChange, onSettled } = props;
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
        onChange={(e) => onSettled(Number((e.target as HTMLInputElement).value))}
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
