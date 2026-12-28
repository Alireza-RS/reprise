// Which line? A round of questions about a few bars of the birdsong: one of
// its three violins comes in on the way, drops out, or is not there at all.
// It is played by the same violins as the piece itself, so nothing is asked
// before their recordings are here.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { listenToKeys } from '../../app/host';
import { href } from '../../app/router';
import { backTo, stepBack } from '../../ui/PageTop';
import { learner } from '../../app/state';
import { fetchInstrument } from '../../audio/instruments';
import type { DrillProps, DrillResult } from '../../drills/types';
import { endOfRound, levelFor, Round } from '../../engine/ear/round';
import { dice } from '../../engine/random';
import { excerptOf, type Excerpt, type Span } from '../../engine/works/excerpt';
import { linesGame, type LineQuestion, type LinesGame } from '../../engine/works/which';
import { anySeed, RoundEnd } from '../ear/Choose';
import { Beads, HearButton, LevelLine, LevelPick, Told, Waves } from '../ear/parts';
import type { Birdsong } from './birdsong';
import { Rows } from './Rows';
import { useStretchPlayer, type Heard } from './stretch';
import { useBirdsong } from './use';
import { WHICH } from './words';

type Phase = 'teach' | 'ask' | 'right' | 'miss' | 'done';

/** How long a right answer is shown before the next question, in ms. */
const GLANCE = 900;
/** Something of the change has sounded this long after it, in seconds. */
const AFTER_CHANGE = 0.7;
/** Of a line that is missing from the start, so much is heard before anybody can know. */
const BEFORE_TELLING = 2.5;

/** What is heard of a question, and where the line that was switched is not. */
function heardOf({ right, kind, span, change }: LineQuestion): { heard: Heard; unheard: Span } {
  if (kind === 'gone') return { heard: { span, silent: [right] }, unheard: span };
  const comes = kind === 'in';
  return {
    heard: { span, switched: { line: right, at: change, comes } },
    unheard: comes ? { from: span.from, to: change } : { from: change, to: span.to },
  };
}

const tellsAt = ({ kind, span, change }: LineQuestion): number =>
  kind === 'gone'
    ? Math.min(BEFORE_TELLING, (span.to - span.from) / 2)
    : change - span.from + AFTER_CHANGE;

function Game(props: DrillProps & { piece: Excerpt; game: LinesGame }) {
  const { def, fresh, inParts, onDone, piece, game } = props;
  const player = useStretchPlayer();
  const [round, setRound] = useState(() => {
    const level = levelFor(learner().get(def.id), game, !inParts);
    return new Round<LineQuestion>(game, level, dice(anySeed()));
  });
  const [phase, setPhase] = useState<Phase>(fresh ? 'teach' : 'ask');
  /** Whether enough has sounded to know the answer. */
  const [canTell, setCanTell] = useState(false);
  /** What is heard once more after a miss. */
  const [proof, setProof] = useState<string | null>(null);
  const [isLost, setLost] = useState(false);
  const began = useRef(performance.now());
  const timer = useRef(0);
  const goOn = useRef<HTMLButtonElement>(null);
  const [end, setEnd] = useState<{ result: DrillResult; next: number } | null>(null);
  const { question } = round;
  const last = round.asked.at(-1);
  const nameOf = (id: string) => piece.parts.find((part) => part.id === id)?.name ?? id;

  const hear = (of = round) => {
    setProof(null);
    void player.play(piece, heardOf(of.question).heard, {
      tells: tellsAt(of.question),
      onTell: () => setCanTell(true),
      onFail: () => setLost(true),
    });
  };
  const ask = (of = round) => {
    setCanTell(false);
    setPhase('ask');
    hear(of);
  };
  /** After a miss: the same again, the line by itself, or everybody. */
  const settle = (what: string, heard: Heard) => {
    window.clearTimeout(timer.current);
    setProof(what);
    void player.play(piece, heard, { onEnd: () => setProof(null), onFail: () => setLost(true) });
  };
  const answer = (said: string) => {
    if (phase !== 'ask' || !canTell) return;
    window.clearTimeout(timer.current);
    if (round.answer(said)) {
      setPhase('right');
      timer.current = window.setTimeout(next, GLANCE);
    } else {
      player.stop();
      setPhase('miss');
    }
  };
  const next = () => {
    window.clearTimeout(timer.current);
    if (round.isOver) {
      player.stop();
      const { result, next: level } = endOfRound(round, learner().get(def.id), game, !inParts);
      const missed = round.asked.filter((one) => one.said !== one.right);
      const more = {
        ms: performance.now() - began.current,
        source: 'screen',
        mixed: missed.map((one): [string, string] => [nameOf(one.right), nameOf(one.said)]),
      };
      setEnd({ result: { ...result, ...more }, next: level });
      return setPhase('done');
    }
    round.next();
    ask();
  };

  useEffect(() => {
    if (phase === 'ask') ask();
    return () => window.clearTimeout(timer.current);
  }, []);
  useEffect(() => {
    if (phase === 'miss') goOn.current?.focus({ preventScroll: true });
  }, [phase]);
  useLayoutEffect(
    () =>
      listenToKeys((event) => {
        if (event.repeat || phase !== 'ask') return;
        const picked = game.answers[Number(event.key) - 1];
        if (picked && /^[1-9]$/.test(event.key)) answer(picked);
        else if (event.key.toLowerCase() === 'h') hear();
      }),
    [phase, canTell, round],
  );

  if (isLost) return <Lost inParts={inParts} onLeave={() => leave(onDone, began.current)} />;

  if (phase === 'teach')
    return (
      <div class="drill ear" data-testid="drill-lines" data-phase="teach">
        <p class="prompt" data-testid="teach">
          New: {WHICH.ask.in}
        </p>
        <p class="left">{WHICH.how}</p>
        <div class="row">
          {game.answers.map((id) => (
            <HearButton
              testId={`sample-${id}`}
              isOn={player.isOn && proof === id}
              onClick={() =>
                settle(id, {
                  span: { from: 0, to: piece.seconds },
                  silent: game.answers.filter((one) => one !== id),
                })
              }
            >
              {nameOf(id)} alone
            </HearButton>
          ))}
        </div>
        <p class="small muted">
          <a href={href('works/birds')}>Or take the way through the three birds first.</a>
        </p>
        <button
          type="button"
          class="primary"
          data-testid="try-it"
          onClick={() => {
            began.current = performance.now();
            ask();
          }}
        >
          Got it, ask me
        </button>
      </div>
    );

  const isShown = phase === 'right' || phase === 'miss';
  const { heard, unheard } = heardOf(question);
  return (
    <div
      class="drill ear"
      data-testid="drill-lines"
      data-phase={phase}
      data-level={round.at}
      data-asked={round.asked.length}
      data-tell={canTell ? 'yes' : 'no'}
      data-right={question.right}
      data-kind={question.kind}
    >
      {phase !== 'done' && (
        <>
          <LevelLine level={round.at} words={WHICH.levels} needed={game.needed} />
          <p class="prompt">{WHICH.ask[question.kind]}</p>
          <button
            type="button"
            class={`ear-hear${player.isOn && phase === 'ask' ? ' on' : ''}`}
            disabled={phase !== 'ask'}
            onClick={() => hear()}
            data-testid="hear"
          >
            <Waves />
            {player.isOn && phase === 'ask' ? 'Listen' : 'Hear it again'}
          </button>
          <div class="answers">
            {game.answers.map((one) => (
              <button
                type="button"
                class={`choice wide${isShown && one === question.right ? ' right' : ''}${isShown && one === last?.said && one !== question.right ? ' wrong' : ''}`}
                disabled={isShown}
                aria-disabled={!canTell}
                onClick={() => answer(one)}
                data-testid={`answer-${one}`}
              >
                {nameOf(one)}
              </button>
            ))}
          </div>
        </>
      )}
      <Beads of={round.of} answered={round.asked.map((one) => one.right === one.said)} />
      {!inParts && round.asked.length === 0 && (
        <LevelPick
          level={round.level}
          words={WHICH.levels}
          onPick={(level) => {
            const other = new Round<LineQuestion>(game, level, dice(anySeed()));
            setRound(other);
            ask(other);
          }}
        />
      )}
      {phase === 'miss' && last && (
        <Told testId="ear-miss">
          <p>
            {WHICH.was(question.kind, nameOf(question.right))} Its notes are hollow where it was not
            heard.
          </p>
          <Rows
            parts={piece.parts}
            bars={piece.bars}
            span={question.span}
            unheard={{ line: question.right, span: unheard }}
            at={player.at}
            label={`The bars that were asked about, a row for each of the ${piece.parts.length} violins`}
          />
          <div class="row">
            <HearButton
              testId="proof-again"
              isOn={proof === 'again'}
              onClick={() => settle('again', heard)}
            >
              The same again
            </HearButton>
            <HearButton
              testId="proof-alone"
              isOn={proof === 'alone'}
              onClick={() =>
                settle('alone', {
                  span: question.span,
                  silent: game.answers.filter((one) => one !== question.right),
                })
              }
            >
              {nameOf(question.right)} alone
            </HearButton>
            <HearButton
              testId="proof-all"
              isOn={proof === 'all'}
              onClick={() => settle('all', { span: question.span })}
            >
              All of them
            </HearButton>
          </div>
          <button type="button" class="primary" ref={goOn} onClick={next} data-testid="go-on">
            Go on
          </button>
        </Told>
      )}
      {phase === 'done' && end && (
        <RoundEnd
          {...end}
          words={WHICH.levels}
          eased={round.asked.some((one) => one.level < round.level)}
          inParts={inParts}
          onDone={onDone}
        />
      )}
    </div>
  );
}

/** Nothing was asked: there is nothing to mark. */
const leave = (onDone: DrillProps['onDone'], began: number) =>
  onDone({ correct: false, grade: 1, ms: performance.now() - began, unmarked: true });

function Lost(props: {
  why?: string;
  onAgain?: () => void;
  inParts?: boolean;
  onLeave: () => void;
}) {
  return (
    <div class="drill ear" data-testid="drill-lines" data-phase="lost">
      <p class="note-box warn" data-testid="lines-lost">
        The three violins cannot be had just now{props.why ? `: ${props.why}` : '.'} Their notes and
        their recordings are fetched when they are first needed, and that takes a connection.
        Nothing was asked, and nothing is marked.
      </p>
      <div class="row">
        {props.onAgain && (
          <button type="button" onClick={props.onAgain} data-testid="lines-again">
            Try again
          </button>
        )}
        {props.inParts ? (
          // In a session the next thing comes.
          <button type="button" class="quiet" onClick={props.onLeave} data-testid="lines-leave">
            Leave it for now
          </button>
        ) : (
          <a class="button quiet" {...backTo(stepBack('works'))} data-testid="lines-leave">
            Back
          </a>
        )}
      </div>
    </div>
  );
}

/** The file of the piece is not the one that the questions were made for. */
function Other(props: { inParts?: boolean; onLeave: () => void }) {
  return (
    <div class="drill ear" data-testid="drill-lines" data-phase="other">
      <p class="note-box warn" data-testid="lines-other">
        The file of this piece is not as this game knows it: it has no bars in which each of three
        lines can be asked about. Nothing was asked, and nothing is marked.
      </p>
      <div class="row">
        {props.inParts ? (
          <button type="button" class="quiet" onClick={props.onLeave} data-testid="lines-leave">
            Leave it for now
          </button>
        ) : (
          <a class="button quiet" {...backTo(stepBack('works'))} data-testid="lines-leave">
            Back
          </a>
        )}
      </div>
    </div>
  );
}

type Sound = { state: 'here' | 'coming' } | { state: 'failed'; again: () => void };

/**
 * The recordings of the instruments that play the lines: there, on their way,
 * or not to be had. A question about three violins is not asked on a piano
 * that stands in for them.
 */
function useRecordings(song: Birdsong | null): Sound {
  const [state, setState] = useState<'here' | 'coming' | 'failed'>('coming');
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!song) return;
    let isMine = true;
    setState('coming');
    Promise.all(song.players.map((one) => fetchInstrument(one))).then(
      () => isMine && setState('here'),
      () => isMine && setState('failed'),
    );
    return () => void (isMine = false);
  }, [song, tries]);
  return state === 'failed' ? { state, again: () => setTries((n) => n + 1) } : { state };
}

export function WhichLine(props: DrillProps) {
  const got = useBirdsong();
  const song = got.state === 'here' ? got.song : null;
  const sound = useRecordings(song);
  const began = useRef(performance.now());
  const made = useMemo(() => {
    if (!song) return null;
    // The answers stand as the parts stand on the page of the piece, whoever comes in first.
    const ids = song.piece.parts
      .map(({ id }) => id)
      .filter((id) => song.lines.some((line) => line.id === id));
    const piece = excerptOf(song.piece, song.span, {
      name: 'works which line',
      title: WHICH.name,
      parts: ids,
    });
    const game = linesGame(piece, ids);
    return game ? { piece, game } : null;
  }, [song]);
  const onLeave = () => leave(props.onDone, began.current);
  if (got.state === 'failed')
    return <Lost why={got.why} onAgain={got.again} inParts={props.inParts} onLeave={onLeave} />;
  if (sound.state === 'failed')
    return <Lost onAgain={sound.again} inParts={props.inParts} onLeave={onLeave} />;
  if (song && !made) return <Other inParts={props.inParts} onLeave={onLeave} />;
  if (!song || !made || sound.state === 'coming')
    return (
      <div class="drill ear" data-testid="drill-lines" data-phase="fetching">
        <p class="muted" role="status">
          Fetching the three violins.
        </p>
      </div>
    );
  return <Game {...props} piece={made.piece} game={made.game} />;
}
