// A question to the ear: a passage sounds, and there is one thing to tell of
// it. Nothing of this is written down. It is there so that somebody notices
// that they hear it already, or listens once more for what they have missed.

import { useMemo, useState } from 'preact/hooks';
import { digits, type Both } from '../../app/farsi';
import { feedbackSound } from '../../audio/engine';
import { passageOf } from '../../engine/solo/places';
import type { Span } from '../../engine/solo/phrases';
import { shuffled } from '../../engine/random';
import { Lines, Named } from '../../ui/farsi';
import type { Daramad } from './daramad';
import { Fetched, Listen, Missing } from './Passage';
import { SmallLine } from './Picture';
import { useSounding } from './sounding';
import { useTake } from './takes';
import { AGAIN } from './words';

export interface Round {
  of: Daramad;
  span: Span;
  /** The number of the option that is right. */
  answer: number;
  /** By what one could hear it. */
  because: Both;
}

const NEXT: Both = ['بعدی', 'Next'];
const RESULT: Both = ['ببین چند تا شد', 'See how many'];
const roundOf = (round: number, all: number): Both => [
  `${digits(round)} از ${digits(all)}`,
  `${round} of ${all}`,
];

export function EarGame(props: { options: readonly Both[]; rounds: readonly Round[] }) {
  const { options, rounds } = props;
  const voice = useSounding();
  /** In which order they come. It is another one every time. */
  const [game, setGame] = useState(0);
  const order = useMemo(
    () => (game === 0 ? rounds.map((_, k) => k) : shuffled(rounds.length, game * 7919)),
    [game],
  );
  const [place, setPlace] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const [hasHeard, setHeard] = useState(false);
  const isOver = place >= rounds.length;
  const round = rounds[order[Math.min(place, rounds.length - 1)]!]!;
  const { take } = useTake(round.of);
  const shape = useMemo(() => {
    if (!take) return null;
    const { line, notes, seconds } = passageOf(take.known, round.span);
    const heights = [take.known.home, ...notes.map(({ midi }) => midi)];
    return {
      ...{ points: line, seconds, longest: seconds, home: take.known.home },
      ...{ low: Math.min(...heights) - 1, high: Math.max(...heights) + 1 },
    };
  }, [take, round]);
  const hear = () => {
    setHeard(true);
    voice.play('it', round.of, round.span);
  };
  const again = () => {
    setGame(game + 1);
    setPlace(0);
    setPicked(null);
    setRight(0);
    setHeard(false);
  };
  if (isOver)
    return (
      <div class="ear-game" data-testid="ear-game" data-right={right}>
        <Lines
          class="game-over"
          of={[
            `از ${digits(rounds.length)} تا، ${digits(right)} تا رو درست شنیدی.${right === rounds.length ? ' آفرین!' : ''}`,
            `You heard ${right} of ${rounds.length} right.${right === rounds.length ? ' Well done!' : ''}`,
          ]}
        />
        <button type="button" onClick={again} data-testid="game-again">
          <Named of={AGAIN} />
        </button>
      </div>
    );
  const isRight = picked === round.answer;
  return (
    <div class="ear-game" data-testid="ear-game" data-right={right}>
      <p class="game-place">
        <Named of={roundOf(place + 1, rounds.length)} />
      </p>
      <Listen
        isOn={voice.on !== null}
        onClick={() => (voice.on === null ? hear() : voice.stop())}
        isMain={picked === null && !hasHeard}
      />
      <div class="row">
        {options.map((option, k) => (
          <button
            key={k}
            type="button"
            class={`chip big-chip${picked === null ? '' : k === round.answer ? ' right' : k === picked ? ' wrong' : ''}`}
            disabled={!hasHeard || picked !== null}
            onClick={() => {
              setPicked(k);
              const isIt = k === round.answer;
              if (isIt) setRight(right + 1);
              // (The mark that it was right must not sound over the singer.)
              if (voice.on === null) feedbackSound(isIt);
            }}
            data-testid={`option-${k}`}
          >
            <Named of={option} />
          </button>
        ))}
      </div>
      {picked !== null && (
        <>
          {shape && (
            <span class="game-shape">
              <SmallLine {...shape} />
            </span>
          )}
          <div role="status" data-testid="game-said">
            <Lines
              of={[
                `${isRight ? 'درسته.' : 'نه.'} ${round.because[0]}`,
                `${isRight ? 'Right.' : 'No.'} ${round.because[1]}`,
              ]}
            />
          </div>
          <button
            type="button"
            class="primary"
            onClick={() => {
              voice.stop();
              setPlace(place + 1);
              setPicked(null);
              setHeard(false);
            }}
            data-testid="game-next"
          >
            <Named of={place + 1 === rounds.length ? RESULT : NEXT} />
          </button>
        </>
      )}
      <Missing of={voice} />
      <Fetched all={[round.of]} />
    </div>
  );
}
