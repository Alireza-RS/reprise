// Musical sentences: where a tune breathes, and how one sentence asks and the
// next one answers. Heard on the "Ode to Joy" in a setting for four voices:
// first the tune alone with a button to press where a sentence ends, then its
// sentences one by one, two endings side by side, the question and its
// answer, and at the end all voices. Everything plays through the one player
// of the app.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { now, play, position, stop } from '../../app/player';
import { href } from '../../app/router';
import type { Piece } from '../../engine/player/piece';
import { excerptOf, type Excerpt, type Span } from '../../engine/works/excerpt';
import { secondOf } from '../../engine/works/lines';
import { ODE } from '../../content/works';
import { PageTop } from '../../ui/PageTop';
import { Rich } from '../../ui/Rich';
import { Terms } from '../../ui/Terms';
import { endingsPressed, saidOf, type Said } from './phrased';
import { phrasesOf, type Phrases } from './phrasing';
import { Strip } from './Strip';
import { usePage } from './use';
import { StopButton, Texts, WalkCard } from './Walk';

/** What begins the name of everything this page plays. */
export const SENTENCES_NAME = 'works sentences';

/** Whether something of this page plays, or waits to go on. */
const isMine = (): boolean => now.value?.piece.name.startsWith(SENTENCES_NAME) ?? false;
const Stop = () => <StopButton isMine={isMine} />;

/** Where the tune is, in its own seconds, while something of this page plays. */
function whereNow(ode: Phrases, peek = false): number | null {
  const playing = (peek ? now.peek() : now.value)?.piece as Partial<Excerpt> | undefined;
  if (!playing?.span || (playing.whole !== ode.tune && playing.whole !== ode.whole)) return null;
  return playing.span.from + (peek ? position.peek() : position.value);
}

/** The stretches of the piece that the page plays: of the tune alone, or of all voices. */
function useCuts(ode: Phrases) {
  return useMemo(() => {
    const cut = (of: Piece, name: string, title: string, span: Span): Excerpt =>
      excerptOf(of, span, {
        name: `${SENTENCES_NAME} ${name}`,
        title,
        home: 'works/sentences',
        parts: of.parts.map(({ id }) => id),
      });
    const all = { from: 0, to: ode.tune.seconds };
    return {
      cut,
      tune: cut(ode.tune, 'tune', `${ode.title}, the tune`, all),
      whole: cut(ode.whole, 'whole', ode.title, all),
    };
  }, [ode]);
}

type Cuts = ReturnType<typeof useCuts>;
type StepProps = { ode: Phrases; said: Said; cuts: Cuts };

/** The tune on one line: its sentences, where it plays now, and where somebody pressed. */
function Line({ ode, presses }: { ode: Phrases; presses?: readonly number[] }) {
  return (
    <Strip
      seconds={ode.tune.seconds}
      marks={ode.phrases.map(({ span }) => ({ span, kind: 'sentence' }))}
      scale={ode.phrases.map(({ span, bars }) => ({ at: span.from, says: String(bars[0]) }))}
      where={whereNow(ode)}
      presses={presses ?? []}
      label={`The tune from its first bar to its last, in ${ode.phrases.length} sentences that end in bars ${ode.phrases
        .map(({ bars }) => bars[1])
        .join(', ')}.`}
    />
  );
}

function Breath({ ode, said, cuts }: StepProps) {
  const [presses, setPresses] = useState<readonly number[]>([]);
  const [state, setState] = useState<'before' | 'playing' | 'shown'>('before');
  const [upTo, setUpTo] = useState(0);
  const isOn = now.value?.piece.name === cuts.tune.name;
  const begin = () => {
    setPresses([]);
    setUpTo(0);
    setState('playing');
    play(cuts.tune);
  };
  const show = () => {
    setUpTo(whereNow(ode, true) ?? ode.tune.seconds);
    stop();
    setState('shown');
  };
  // It has played to its end, or something else was begun: then what was pressed is shown.
  useEffect(() => {
    if (state !== 'playing' || isOn) return;
    setUpTo((before) => before || ode.tune.seconds);
    setState('shown');
  }, [state, isOn]);
  const press = () => {
    const at = whereNow(ode, true);
    if (at !== null) setPresses((before) => [...before, at]);
  };
  const { caught, elsewhere } = endingsPressed(ode, presses, upTo);
  return (
    <>
      <Texts texts={said.breath} />
      {state !== 'playing' && (
        <div class="row left">
          <button type="button" class="primary" onClick={begin} data-testid="walk-hear">
            {state === 'shown' ? 'Once more' : 'Play the tune'}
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
            It ended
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
        <div class="blind-shown" data-testid="blind-shown">
          <p>{said.found}</p>
          <Line ode={ode} presses={presses} />
          <p class="plan-legend small muted">
            <span>
              <span class="plan-key plan-time sentence" aria-hidden="true" /> A sentence, with a
              dark edge where it ends
            </span>
            {presses.length > 0 && (
              <span>
                <span class="plan-key plan-pressed" aria-hidden="true" /> Where you pressed
              </span>
            )}
          </p>
          <ul class="plan-rows">
            {caught.map(({ phrase, wasPressed, wasReached }, place) => (
              <li data-testid="blind-row" data-caught={wasPressed}>
                <span>
                  <strong>
                    Sentence {place + 1} ends in bar {phrase.bars[1]}.
                  </strong>{' '}
                  {wasPressed
                    ? 'You pressed there.'
                    : wasReached
                      ? 'No press there.'
                      : 'Not played as far as this.'}
                </span>
              </li>
            ))}
          </ul>
          <p class="small muted" data-testid="blind-elsewhere" data-count={elsewhere}>
            {elsewhere === 0
              ? 'No press anywhere else.'
              : `Pressed ${elsewhere} ${elsewhere === 1 ? 'time' : 'times'} where the app counts no ending. A long note is one sign of an ending among several, so your ear may be right where the count is not.`}
          </p>
        </div>
      )}
    </>
  );
}

/** A button for each sentence of the tune. */
function Each({ ode, cuts, of = 'tune' }: { ode: Phrases; cuts: Cuts; of?: 'tune' | 'whole' }) {
  return (
    <>
      {ode.phrases.map(({ span }, place) => (
        <button
          type="button"
          onClick={() =>
            play(
              cuts.cut(
                of === 'tune' ? ode.tune : ode.whole,
                `${of} ${place + 1}`,
                `Sentence ${place + 1}`,
                span,
              ),
            )
          }
          data-testid={`hear-sentence-${place + 1}`}
        >
          Sentence {place + 1}
        </button>
      ))}
    </>
  );
}

function Four({ ode, said, cuts }: StepProps) {
  return (
    <>
      <Texts texts={said.four} />
      <Line ode={ode} />
      <div class="row left">
        <Each ode={ode} cuts={cuts} />
        <button
          type="button"
          class="primary"
          onClick={() => play(cuts.tune)}
          data-testid="walk-hear"
        >
          The whole tune
        </button>
        <Stop />
      </div>
      <p class="small muted" data-testid="counted-waits">
        {said.counted}
      </p>
    </>
  );
}

function Two({ ode, said, cuts }: StepProps) {
  const [answer, setAnswer] = useState<string | null>(null);
  const [first, second] = ode.phrases;
  /** The last bar of a sentence. */
  const ending = (place: number) => {
    const { bars, span } = ode.phrases[place]!;
    return { from: secondOf(ode.tune, { bar: bars[1], beats: 0 }), to: span.to };
  };
  const hear = (name: string, title: string, span: Span) =>
    play(cuts.cut(ode.tune, name, title, span));
  return (
    <>
      <Texts texts={said.two} />
      <div class="row left">
        <button
          type="button"
          class="primary"
          onClick={() => hear('one', 'Sentence 1', first!.span)}
          data-testid="walk-hear"
        >
          Sentence 1
        </button>
        <button type="button" onClick={() => hear('two', 'Sentence 2', second!.span)}>
          Sentence 2
        </button>
        <button
          type="button"
          onClick={() => hear('end one', 'The end of sentence 1', ending(0))}
          data-testid="hear-end-1"
        >
          The end of sentence 1
        </button>
        <button
          type="button"
          onClick={() => hear('end two', 'The end of sentence 2', ending(1))}
          data-testid="hear-end-2"
        >
          The end of sentence 2
        </button>
        <Stop />
      </div>
      <p class="walk-ask">{said.ask}</p>
      <div class="row left" role="group" aria-label={said.ask}>
        {['After the first', 'After the second', 'After either'].map((says, place) => (
          <button
            type="button"
            class={`chip${answer === says ? ' on' : ''}`}
            aria-pressed={answer === says}
            onClick={() => setAnswer(says)}
            data-testid={`stop-after-${place + 1}`}
          >
            {says}
          </button>
        ))}
      </div>
      {answer && (
        <p class="note-box" role="status" data-testid="endings-told">
          You said: {answer.toLowerCase()}. That is for your ear to say, and there is no wrong
          answer here. <Rich text={said.told} />
        </p>
      )}
    </>
  );
}

function Pair({ ode, said, cuts }: StepProps) {
  const [first, second] = ode.phrases;
  return (
    <>
      <Texts texts={said.pair} />
      <div class="row left">
        <button
          type="button"
          class="primary"
          onClick={() =>
            play(
              cuts.cut(ode.tune, 'pair', 'Question and answer', {
                from: first!.span.from,
                to: second!.span.to,
              }),
            )
          }
          data-testid="walk-hear"
        >
          Question and answer
        </button>
        <Each ode={ode} cuts={cuts} />
        <Stop />
      </div>
      <Line ode={ode} />
      <p>
        {said.plan} <a href={href('works/returns')}>To that page</a>
      </p>
    </>
  );
}

function All({ ode, said, cuts }: StepProps) {
  return (
    <>
      <Texts texts={said.all} />
      <div class="row left">
        <button
          type="button"
          class="primary"
          onClick={() => play(cuts.whole)}
          data-testid="walk-hear"
        >
          Hear all the voices
        </button>
        <button type="button" onClick={() => play(cuts.tune)} data-testid="hear-tune">
          Only the tune
        </button>
        <Stop />
      </div>
      <Line ode={ode} />
      <div class="row left" role="group" aria-label="One sentence with all the voices">
        <Each ode={ode} cuts={cuts} of="whole" />
      </div>
    </>
  );
}

function Walk({ ode }: { ode: Phrases }) {
  const said = useMemo(() => saidOf(ode), [ode]);
  const cuts = useCuts(ode);
  const [at, setAt] = useState(0);
  // What plays here ends when the page is left: its steps are not there any more.
  useEffect(() => () => void (isMine() && stop()), []);
  if (!said)
    return (
      <p class="note-box warn" data-testid="walk-other">
        The file of this piece is not as this page knows it: its tune does not fall into a question,
        an answer, something else and the answer again.
      </p>
    );
  const steps = [Breath, Four, Two, Pair, All] as const;
  const Step = steps[at]!;
  return (
    <>
      <p class="small muted" data-testid="walk-where">
        {ode.by}, {ode.title}, {ode.bars} bars for {ode.voices} voices.
      </p>
      <WalkCard
        at={at}
        titles={said.titles}
        onGo={(to) => {
          stop();
          setAt(to);
        }}
        end={
          <a class="button primary" href={href('why/sentences')} data-testid="walk-why">
            How a musical sentence ends
          </a>
        }
      >
        <Step key={at} ode={ode} said={said} cuts={cuts} />
      </WalkCard>
      {ode.players.length === 0 && (
        <p class="note-box" data-testid="walk-piano">
          A piano plays every voice, because “Each part on its own instrument” is switched off in
          the settings. This page is written for voices.{' '}
          <a href={href('settings/sound')}>To the settings</a>
        </p>
      )}
      <Terms terms={ode.terms} />
    </>
  );
}

export function SentencesScreen() {
  const got = usePage(ODE, phrasesOf);
  return (
    <main class="page works" data-testid="sentences" data-state={got.state}>
      <PageTop title="Musical sentences" label="How a piece works" tone="slate" above="works" />
      {got.state === 'fetching' && (
        <p class="muted" role="status" data-testid="sentences-fetching">
          Fetching the notes of the piece.
        </p>
      )}
      {got.state === 'failed' && (
        <div class="note-box warn" data-testid="sentences-failed">
          <p>The notes of this piece could not be fetched. {got.why}</p>
          <button type="button" onClick={got.again} data-testid="sentences-again">
            Try again
          </button>
        </div>
      )}
      {got.state === 'here' && <Walk ode={got.song} />}
    </main>
  );
}
