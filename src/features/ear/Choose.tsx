// The games in which one answer is picked out of several: a round of short
// questions. Each is heard, answered, and, when it was missed, settled by ear.

import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { listenToKeys } from '../../app/host';
import { learner } from '../../app/state';
import { Outcome } from '../../drills/common';
import type { DrillProps, DrillResult } from '../../drills/types';
import { gameFor, inTurn, type GameId, type Proof, type Question } from '../../engine/ear/games';
import { endOfRound, levelFor, Round } from '../../engine/ear/round';
import { dice } from '../../engine/random';
import { BeatLights } from '../time/parts';
import { Beads, HearButton, LevelLine, LevelPick, OnTheKeys, Told, Waves } from './parts';
import { usePlayer } from './sound';
import { roundWords, WORDS } from './words';

type Phase = 'teach' | 'ask' | 'right' | 'miss' | 'done';

/** How long a right answer is shown before the next question, in ms. */
const GLANCE = 750;

export const anySeed = () => Math.floor(Math.random() * 2 ** 32);

/** The keys to be shown with what a question was, where it was about keys. */
function keysIn(game: GameId, { was }: Question): { marked: number[]; missed?: number } | null {
  if (game === 'mode')
    return { marked: [was.home!, was.third!, was.home! + 7], missed: was.otherThird! };
  const pair = [was.first!, was.second!];
  const areKeys = pair.every(Number.isInteger);
  return ['higher', 'step-jump', 'interval'].includes(game) && areKeys ? { marked: pair } : null;
}

export function Choose({ def, fresh, inParts, onDone }: DrillProps) {
  const id = def.params.game as GameId;
  const words = WORDS[id];
  const player = usePlayer();
  const [game] = useState(() => gameFor(def.params)!);
  const [round, setRound] = useState(() => {
    const level = levelFor(learner().get(def.id), game, !inParts);
    return new Round(game, level, dice(anySeed()));
  });
  const [phase, setPhase] = useState<Phase>(fresh ? 'teach' : 'ask');
  /** Whether enough has sounded to know the answer. */
  const [canTell, setCanTell] = useState(false);
  /** What settles the question that was missed, and which of it is sounding, with its beat. */
  const [proofs, setProofs] = useState<readonly Proof[]>([]);
  const [settling, setSettling] = useState<{ proof: Proof; beat: number | null } | null>(null);
  const began = useRef(performance.now());
  const timer = useRef(0);
  const goOn = useRef<HTMLButtonElement>(null);
  const [end, setEnd] = useState<{ result: DrillResult; next: number } | null>(null);
  const { question } = round;
  const last = round.asked.at(-1);

  const hear = (of = round) =>
    void player.play(of.question.piece, {
      moments: [of.question.tells],
      onMoment: () => setCanTell(true),
    });

  const ask = (of = round) => {
    setCanTell(false);
    setSettling(null);
    setPhase('ask');
    hear(of);
  };

  /** Lets what settles a miss be heard, one thing after the other, with the count where there is one. */
  const settle = (these: readonly Proof[]) => {
    const [first, ...others] = these;
    if (!first) return setSettling(null);
    setSettling({ proof: first, beat: null });
    void player.play(first.piece, {
      ...(first.count ? { moments: first.count.map((one) => one.at) } : {}),
      onMoment: (beat) => setSettling({ proof: first, beat }),
      onEnd: () => {
        timer.current = window.setTimeout(() => settle(others), 350);
      },
    });
  };

  const answer = (said: string) => {
    if (phase !== 'ask' || !canTell) return;
    window.clearTimeout(timer.current);
    if (round.answer(said)) {
      setPhase('right');
      timer.current = window.setTimeout(next, GLANCE);
    } else {
      const missed = question.proof(said);
      setProofs(missed);
      setPhase('miss');
      timer.current = window.setTimeout(() => settle(missed), 500);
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
        mixed: missed.map((one): [string, string] => [one.right, one.said]),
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

  if (phase === 'teach')
    return (
      <div class="drill ear" data-testid="drill-ear" data-game={id} data-phase="teach">
        <p class="prompt" data-testid="teach">
          New: {words.ask(1)}
        </p>
        <p class="left">{words.how}</p>
        <div class="row">
          <Samples game={id} def={def} player={player} />
        </div>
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
  const keys = phase === 'miss' ? keysIn(id, question) : null;
  // The lights stand there from the beginning, so that nothing moves when the count sets in.
  const counted = settling?.proof ?? proofs[0];
  return (
    <div
      class="drill ear"
      data-testid="drill-ear"
      data-game={id}
      data-phase={phase}
      data-level={round.at}
      data-asked={round.asked.length}
      data-tell={canTell ? 'yes' : 'no'}
    >
      {phase !== 'done' && (
        <>
          <LevelLine level={round.at} words={words.levels} needed={game.needed} />
          <p class="prompt">{words.ask(round.at)}</p>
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
          <div class={`answers${rows(game.answers.length)}`}>
            {game.answers.map((one) => (
              <button
                type="button"
                class={`choice wide${isShown && one === question.right ? ' right' : ''}${isShown && one === last?.said && one !== question.right ? ' wrong' : ''}`}
                disabled={isShown}
                aria-disabled={!canTell}
                onClick={() => answer(one)}
                data-testid={`answer-${one}`}
              >
                {words.answer(one, game.answers)}
              </button>
            ))}
          </div>
        </>
      )}
      <Beads of={round.of} answered={round.asked.map((one) => one.right === one.said)} />
      {!inParts && round.asked.length === 0 && (
        <LevelPick
          level={round.level}
          words={words.levels}
          onPick={(level) => {
            const other = new Round(game, level, dice(anySeed()));
            setRound(other);
            ask(other);
          }}
        />
      )}
      {phase === 'miss' && last && (
        <Told testId="ear-miss">
          <p>{words.was(question, last.said, round.at)}</p>
          {keys && <OnTheKeys {...keys} />}
          {counted?.count && (
            <BeatLights
              beatsPerBar={Number(counted.answer)}
              beat={settling?.beat ?? null}
              countIn={Infinity}
              phase="count"
            />
          )}
          <div class="row">
            {proofs.map((proof) => (
              <HearButton
                testId={`proof-${proof.answer}`}
                isOn={settling?.proof === proof}
                onClick={() => {
                  window.clearTimeout(timer.current);
                  settle([proof]);
                }}
              >
                {words.proof(proof.answer, question)}
              </HearButton>
            ))}
          </div>
          <button type="button" class="primary" ref={goOn} onClick={next} data-testid="go-on">
            Go on
          </button>
        </Told>
      )}
      {phase === 'done' && end && (
        <RoundEnd
          {...end}
          words={words.levels}
          eased={round.asked.some((one) => one.level < round.level)}
          inParts={inParts}
          onDone={onDone}
        />
      )}
    </div>
  );
}

/** Two answers stand side by side, and so do more than fit under each other on a phone. Twelve move closer together. */
const rows = (answers: number) =>
  answers > 8 ? ' two many' : answers === 2 || answers > 4 ? ' two' : '';

/** What a round came to, what comes next, and the way on. */
export function RoundEnd(props: {
  result: DrillResult;
  /** The level that will be offered the next time. */
  next: number;
  words: readonly string[];
  /** Whether the last questions of a lost round came from an easier level. */
  eased?: boolean;
  inParts: boolean | undefined;
  onDone: (result: DrillResult) => void;
}) {
  const { result, next, words, eased, inParts, onDone } = props;
  return (
    <Outcome
      result={result}
      auto={false}
      {...(inParts ? {} : { label: 'Another round' })}
      onNext={() => onDone(result)}
    >
      <p data-testid="round-words">{roundWords(result, next, words, eased)}</p>
    </Outcome>
  );
}

/** Before the first question: what each answer sounds like. */
function Samples(props: {
  game: GameId;
  def: DrillProps['def'];
  player: ReturnType<typeof usePlayer>;
}) {
  const { game: id, def, player } = props;
  const words = WORDS[id];
  const [game] = useState(() => gameFor(def.params)!);
  const [roll] = useState(() => dice(anySeed()));
  // A measure needs only itself to be heard.
  const all = words.sample ? ['pace'] : game.answers;
  return (
    <>
      {all.map((answer) => (
        <button
          type="button"
          onClick={() => {
            const { piece, proof } = game.make(1, words.sample ? game.answers[0]! : answer, roll);
            void player.play(words.sample ? inTurn([proof('')[0]!.piece]) : piece);
          }}
          data-testid={`sample-${answer}`}
        >
          {words.sample
            ? words.sample(answer)
            : `Hear ${sampleName(id, words.answer(answer, game.answers))}`}
        </button>
      ))}
    </>
  );
}

/** "Hear major", "Hear a step", "Hear one where the first is higher". */
function sampleName(game: GameId, label: string): string {
  const said = label.charAt(0).toLowerCase() + label.slice(1);
  if (game === 'higher') return `one where ${said} is higher`;
  if (game === 'bright') return `one where ${said} is brighter`;
  if (game === 'busy') return `one where ${said} is busier`;
  if (game === 'interval') return `${/^[aeiou]/.test(said) ? 'an' : 'a'} ${said}`;
  return said;
}
