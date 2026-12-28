// What comes back: the plan of a whole piece, heard on the first movement of
// Vivaldi's "Spring". The opening tune in its two halves, the first time it
// returns, the whole movement on one line, the same movement with the line
// put away and a button to press, and the tune side by side with itself
// moved and changed. Everything plays through the one player of the app.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { now, play, position, stop } from '../../app/player';
import { href } from '../../app/router';
import { barAt } from '../../engine/player/piece';
import { excerptOf, type Excerpt, type Span } from '../../engine/works/excerpt';
import { secondOf } from '../../engine/works/lines';
import { PageTop } from '../../ui/PageTop';
import { Rich } from '../../ui/Rich';
import { Terms } from '../../ui/Terms';
import { shapeOf, type Shape } from './returning';
import { Strip } from './Strip';
import { barsOf, lying, pressesOf, standing, toldOf, type Told } from './told';
import { useSpring } from './use';
import { StopButton, Texts, WalkCard } from './Walk';

/** What the movement is called among the pieces that play, and what begins the name of every stretch of it. */
export const RETURNS_NAME = 'works returns';

/** Whether something of this page plays, or waits to go on. */
const isMine = (): boolean => now.value?.piece.name.startsWith(RETURNS_NAME) ?? false;

/** Where the movement is, in its own seconds, while something of this page plays. */
function whereNow(shape: Shape, peek = false): number | null {
  const playing = (peek ? now.peek() : now.value)?.piece as Partial<Excerpt> | undefined;
  if (!playing?.span || playing.whole !== shape.piece) return null;
  return playing.span.from + (peek ? position.peek() : position.value);
}

/** The stretches of the movement that the page plays. */
function useCuts(shape: Shape) {
  return useMemo(() => {
    const parts = shape.piece.parts.map(({ id }) => id);
    const cut = (name: string, title: string, span: Span): Excerpt =>
      excerptOf(shape.piece, span, {
        name: `${RETURNS_NAME} ${name}`.trim(),
        title,
        home: 'works/returns',
        parts,
      });
    return {
      cut,
      whole: cut('', `${shape.title}, first movement`, { from: 0, to: shape.piece.seconds }),
    };
  }, [shape]);
}

/** The whole movement on one line: where the tune stands, where it plays now, and where somebody pressed. */
function Plan(props: { shape: Shape; presses?: readonly number[] }) {
  const { shape, presses = [] } = props;
  const { piece } = shape;
  return (
    <Strip
      seconds={piece.seconds}
      marks={shape.times.map(({ span, again }) => ({ span, kind: again.kind }))}
      scale={[1, 20, 40, 60, 80]
        .filter((bar) => piece.bars.some(({ number }) => number === bar))
        .map((bar) => ({ at: secondOf(piece, { bar, beats: 0 }), says: String(bar) }))}
      where={whereNow(shape)}
      presses={presses}
      label={`The movement from its first bar to its last. The tune stands in ${shape.times
        .map(({ bars }) => barsOf(bars).toLowerCase())
        .join(', ')}.`}
    />
  );
}

/** What the marks of the plan mean. A way of standing that the movement has not is left out. */
function Legend({ shape }: { shape: Shape }) {
  const kinds = [
    ['same', 'the same notes'],
    ['moved', 'moved to other keys'],
    ['changed', 'steps of other sizes'],
    ['mostly', 'most of its notes'],
  ] as const;
  return (
    <p class="plan-legend small muted">
      {kinds
        .filter(([kind]) => shape.times.some(({ again }) => again.kind === kind))
        .map(([kind, says]) => (
          <span>
            <span class={`plan-key plan-time ${kind}`} aria-hidden="true" /> {says}
          </span>
        ))}
    </p>
  );
}

type Cuts = ReturnType<typeof useCuts>;

const Stop = () => <StopButton isMine={isMine} />;

function Opening({ shape, told, cuts }: { shape: Shape; told: Told; cuts: Cuts }) {
  const [hasHeard, setHeard] = useState(false);
  const hear = (name: string, title: string, span: Span) => {
    setHeard(true);
    play(cuts.cut(name, title, span));
  };
  const all = { from: 0, to: shape.opening.span.to };
  return (
    <>
      <Texts texts={told.opening} />
      <div class="row left">
        <button
          type="button"
          class="primary"
          onClick={() => hear('opening', 'The opening tune', all)}
          data-testid="walk-hear"
        >
          Hear the opening
        </button>
        <button
          type="button"
          onClick={() => hear('first half', 'The first half, twice', shape.firstHalf)}
          data-testid="hear-first-half"
        >
          The first half, twice
        </button>
        <button
          type="button"
          onClick={() => hear('second half', 'The second half, twice', shape.secondHalf)}
          data-testid="hear-second-half"
        >
          The second half, twice
        </button>
        <Stop />
      </div>
      {hasHeard && (
        <p class="small muted" data-testid="counted-halves">
          {told.halves}
        </p>
      )}
    </>
  );
}

function Back({ shape, told, cuts }: { shape: Shape; told: Told; cuts: Cuts }) {
  const [said, setSaid] = useState<'first' | 'second' | null>(null);
  const back = shape.comings[0]!;
  // (Four bars of what lies before it, and then the tune.)
  const from = secondOf(shape.piece, { bar: Math.max(1, back.bars[0] - 4), beats: 0 });
  return (
    <>
      <Texts texts={told.back} />
      <div class="row left">
        <button
          type="button"
          class="primary"
          onClick={() => play(cuts.cut('back', 'The tune comes back', { from, to: back.span.to }))}
          data-testid="walk-hear"
        >
          Hear the end of the birdsong
        </button>
        <Stop />
      </div>
      <p class="walk-ask">Which half of the opening tune was it?</p>
      <div class="row left" role="group" aria-label="Which half of the opening tune was it?">
        {(['first', 'second'] as const).map((half) => (
          <button
            type="button"
            class={`chip${said === half ? ' on' : ''}`}
            aria-pressed={said === half}
            onClick={() => setSaid(half)}
            data-testid={`was-${half}`}
          >
            The {half} half
          </button>
        ))}
      </div>
      {said && (
        <p class="note-box" role="status" data-testid="was-answer" data-right={said === 'second'}>
          {said === 'second' ? 'Yes. ' : 'No. '}
          {told.wasSecond}
        </p>
      )}
    </>
  );
}

function WholePlan({ shape, told, cuts }: { shape: Shape; told: Told; cuts: Cuts }) {
  const rows = [
    ...shape.times.map((time, place) => ({
      span: time.span,
      bars: time.bars,
      says: standing(time, place),
      isTune: true,
    })),
    ...shape.gaps.map((gap, place) => ({
      span: gap.span,
      bars: gap.bars,
      says: lying(gap, place, shape),
      isTune: false,
    })),
  ].sort((a, b) => a.span.from - b.span.from);
  return (
    <>
      <Texts texts={told.plan} />
      <Plan shape={shape} />
      <Legend shape={shape} />
      <div class="row left">
        <button
          type="button"
          class="primary"
          onClick={() => play(cuts.whole)}
          data-testid="walk-hear"
        >
          Play the whole movement
        </button>
        <Stop />
      </div>
      <ol class="plan-rows" data-testid="plan-rows">
        {rows.map(({ span, bars, says, isTune }) => (
          <li class={isTune ? 'is-tune' : ''}>
            <span>
              <strong>{barsOf(bars)}.</strong> {says}
            </span>
            <button
              type="button"
              class="quiet"
              onClick={() => play(cuts.whole, span.from)}
              aria-label={`Play from ${barsOf(bars).toLowerCase()}`}
              data-testid="plan-from"
            >
              From here
            </button>
          </li>
        ))}
      </ol>
      <p>
        <Rich text={told.term} />
      </p>
    </>
  );
}

function Blind({ shape, told, cuts }: { shape: Shape; told: Told; cuts: Cuts }) {
  const [presses, setPresses] = useState<readonly number[]>([]);
  const [state, setState] = useState<'before' | 'playing' | 'shown'>('before');
  const [upTo, setUpTo] = useState(0);
  const isOn = isMine() && now.value?.piece.name === cuts.whole.name;
  const begin = () => {
    setPresses([]);
    setUpTo(0);
    setState('playing');
    play(cuts.whole, shape.opening.span.to);
  };
  const show = () => {
    setUpTo(whereNow(shape, true) ?? shape.piece.seconds);
    stop();
    setState('shown');
  };
  // It has played to its end, or something else was begun: then what was pressed is shown.
  useEffect(() => {
    if (state !== 'playing' || isOn) return;
    setUpTo((before) => before || shape.piece.seconds);
    setState('shown');
  }, [state, isOn]);
  const press = () => {
    const at = whereNow(shape, true);
    if (at !== null) setPresses((before) => [...before, at]);
  };
  const { caught, elsewhere } = pressesOf(shape, presses, upTo);
  const barOf = (at: number) => shape.piece.bars[barAt(shape.piece.bars, at)]?.number ?? 0;
  return (
    <>
      <Texts texts={told.blind} />
      {state !== 'playing' && (
        <div class="row left">
          <button type="button" class="primary" onClick={begin} data-testid="walk-hear">
            {state === 'shown' ? 'Once more' : 'Begin'}
          </button>
        </div>
      )}
      {state === 'playing' && (
        <div class="row left blind-desk">
          <button
            type="button"
            class="primary blind-press"
            onClick={press}
            data-testid="blind-press"
          >
            The tune is back
          </button>
          <span class="small muted" role="status" data-testid="blind-count">
            Pressed {presses.length} {presses.length === 1 ? 'time' : 'times'}
          </span>
          <button type="button" class="quiet" onClick={show} data-testid="blind-show">
            Stop and show me
          </button>
        </div>
      )}
      {state === 'shown' && (
        <div data-testid="blind-shown">
          <Plan shape={shape} presses={presses} />
          <ul class="plan-rows">
            {caught.map(({ coming, after, wasReached }) => (
              <li data-testid="blind-row" data-caught={after !== null}>
                <span>
                  <strong>{barsOf(coming.bars)}.</strong>{' '}
                  {after !== null
                    ? `Pressed ${after.toFixed(1)} seconds after the tune began.`
                    : wasReached
                      ? 'Not pressed.'
                      : 'Not played as far as this.'}
                </span>
              </li>
            ))}
          </ul>
          <p class="small muted" data-testid="blind-elsewhere" data-count={elsewhere.length}>
            {elsewhere.length === 0
              ? 'No press where the tune does not stand.'
              : `Pressed where the tune does not stand: in ${[...new Set(elsewhere.map(barOf))]
                  .map((bar) => `bar ${bar}`)
                  .join(', ')}. Look at the plan of the step before for what is played there.`}
          </p>
        </div>
      )}
    </>
  );
}

function Versions({ told, cuts }: { told: Told; cuts: Cuts }) {
  const [heard, setHeard] = useState<readonly number[]>([]);
  return (
    <>
      <Texts texts={told.versions} />
      <div class="row left">
        {told.held.map(({ time, hear }, place) => (
          <button
            type="button"
            class={place === 0 ? 'primary' : ''}
            onClick={() => {
              setHeard((before) => [...new Set([...before, place])]);
              play(cuts.cut(`time ${place}`, hear, time.span));
            }}
            data-testid={place === 0 ? 'walk-hear' : `hear-time-${place}`}
          >
            {hear}
          </button>
        ))}
        <Stop />
      </div>
      {heard.length > 0 && (
        <ul class="small muted" data-testid="counted-times">
          {told.held.flatMap(({ counted }, place) =>
            heard.includes(place) ? [<li>Counted from the notes. {counted}</li>] : [],
          )}
        </ul>
      )}
      <p>
        Whether each of them is still the tune is for your ears to say. What the two changes are,
        each on its own, is in the lessons{' '}
        <a href={href('why/transpose')}>Moving a tune to another key</a> and{' '}
        <a href={href('why/mode')}>Major and minor</a>.
      </p>
    </>
  );
}

function Walk({ shape }: { shape: Shape }) {
  const told = useMemo(() => toldOf(shape), [shape]);
  const cuts = useCuts(shape);
  const [at, setAt] = useState(0);
  // What plays here ends when the page is left: its steps are not there any more.
  useEffect(() => () => void (isMine() && stop()), []);
  if (!told)
    return (
      <p class="note-box warn" data-testid="walk-other">
        The file of this piece is not as this page knows it: its opening tune was not found again in
        it.
      </p>
    );
  const steps = [Opening, Back, WholePlan, Blind, Versions] as const;
  const Step = steps[at]!;
  return (
    <>
      <p class="small muted" data-testid="walk-where">
        {shape.by}, {shape.title}, first movement, all of it. The tune that is followed here is the
        one that {shape.line} has from bar {shape.opening.bars[0]} on.
      </p>
      <WalkCard
        at={at}
        titles={told.titles}
        onGo={(to) => {
          stop();
          setAt(to);
        }}
        end={
          <a class="button primary" href={href('why/returns')} data-testid="walk-why">
            Why a piece does this
          </a>
        }
      >
        <Step key={at} shape={shape} told={told} cuts={cuts} />
      </WalkCard>
      {shape.players.length === 0 && (
        <p class="note-box" data-testid="walk-piano">
          A piano plays every part, because “Each part on its own instrument” is switched off in the
          settings. This page is written for strings.{' '}
          <a href={href('settings/sound')}>To the settings</a>
        </p>
      )}
      <Terms terms={shape.terms} />
    </>
  );
}

export function ReturnsScreen() {
  const got = useSpring(shapeOf);
  return (
    <main class="page works" data-testid="returns" data-state={got.state}>
      <PageTop title="What comes back" label="How a piece works" tone="slate" above="works" />
      {got.state === 'fetching' && (
        <p class="muted" role="status" data-testid="returns-fetching">
          Fetching the notes of the piece.
        </p>
      )}
      {got.state === 'failed' && (
        <div class="note-box warn" data-testid="returns-failed">
          <p>The notes of this piece could not be fetched. {got.why}</p>
          <button type="button" onClick={got.again} data-testid="returns-again">
            Try again
          </button>
        </div>
      )}
      {got.state === 'here' && <Walk shape={got.song} />}
    </main>
  );
}
