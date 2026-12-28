// The three birds: the way into hearing several tunes at once, on half a
// minute of Vivaldi's "Spring". One violin alone, then two, then the
// listener's own attention moved from one to the other, then three, and at
// the end the same three where they play as one. The piece plays through the
// one player of the app, with a switch for every violin.

import { useSignal } from '@preact/signals';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { isOn, now, play, stop } from '../../app/player';
import { href } from '../../app/router';
import { excerptOf, type Excerpt, type Span } from '../../engine/works/excerpt';
import { PageTop } from '../../ui/PageTop';
import { PartRows } from '../../ui/PartRows';
import { Rich } from '../../ui/Rich';
import { SignButton } from '../../ui/Sign';
import { Terms } from '../../ui/Terms';
import type { Birdsong } from './birdsong';
import { useBirdsong } from './use';
import { WalkCard } from './Walk';
import { bird, walkOf, type WalkStep } from './words';

/** What the two stretches are called among the pieces that play. */
export const BIRDS_NAME = 'works birds';
const AFTER_NAME = 'works after the birds';

/** A stretch of the movement with the three violins, and who of them is silent in it. */
function useStretch(song: Birdsong, name: string, title: string, span: Span) {
  const ids = useMemo(() => song.lines.map(({ id }) => id), [song]);
  // (A signal: the rows read it as they are drawn, and are drawn anew when it changes.)
  const quiet = useSignal<readonly string[]>([]);
  const piece = useMemo<Excerpt>(
    () =>
      excerptOf(song.piece, span, {
        name,
        title,
        home: 'works/birds',
        parts: ids,
        // (Its rows stand on the page itself.)
        isAlong: true,
        silent: () => quiet.value,
        onSwitch: (silent) => void (quiet.value = silent),
      }),
    [song, name, span.from, span.to],
  );
  /** Switches on only some of the violins, by their place in the order of coming in. */
  const show = (heard: readonly number[]) => {
    quiet.value = ids.filter((_, place) => !heard.includes(place));
  };
  /** Plays it from its beginning with only those. */
  const hear = (heard: readonly number[]) => {
    show(heard);
    play(piece);
  };
  return { piece, ids, show, hear };
}

function Step(props: {
  step: WalkStep;
  song: Birdsong;
  birds: ReturnType<typeof useStretch>;
  after: ReturnType<typeof useStretch>;
}) {
  const { step, song, birds, after } = props;
  const stretch = step.isAfter ? after : birds;
  const [front, setFront] = useState<number | null>(null);
  const isPlaying = isOn(stretch.piece.name) && !now.value?.isPaused;
  const lean = (place: number | null) => {
    setFront(place);
    stretch.piece.lean(place === null ? null : stretch.ids[place]!);
  };
  // The switches show who the step is about, before anything is pressed.
  useEffect(() => stretch.show(step.heard), []);
  // Nobody stays in front when the step is left.
  useEffect(
    () => () => {
      birds.piece.lean(null);
      after.piece.lean(null);
    },
    [birds.piece, after.piece],
  );
  const hear = (heard: readonly number[]) => {
    // Somebody who was brought forward and does not play would leave the others standing back.
    if (front !== null && !heard.includes(front)) lean(null);
    stretch.hear(heard);
  };
  return (
    <>
      {step.text.filter(Boolean).map((text) => (
        <p>
          <Rich text={text} />
        </p>
      ))}
      <div class="who-plays walk-rows">
        <PartRows piece={stretch.piece} />
      </div>
      <div class="row left">
        <button
          type="button"
          class="primary"
          onClick={() => hear(step.heard)}
          data-testid="walk-hear"
        >
          {step.hear}
        </button>
        {step.also && (
          <button type="button" onClick={() => hear(step.also!.heard)} data-testid="walk-also">
            {step.also.hear}
          </button>
        )}
        {step.isAfter && (
          <button
            type="button"
            onClick={() => birds.hear(song.lines.map((_, place) => place))}
            data-testid="walk-again"
          >
            Hear the birdsong once more
          </button>
        )}
        {isPlaying && (
          <SignButton
            class="quiet"
            onClick={stop}
            sign="stop"
            says="Stop"
            data-testid="walk-stop"
          />
        )}
      </div>
      {step.canLean && (
        <div class="row left walk-front" role="group" aria-label="Who is brought forward">
          <span class="small muted" aria-hidden="true">
            In front
          </span>
          <button
            type="button"
            class={`chip${front === null ? ' on' : ''}`}
            aria-pressed={front === null}
            onClick={() => lean(null)}
            data-testid="front-nobody"
          >
            Nobody
          </button>
          {step.heard.map((place) => (
            <button
              type="button"
              class={`chip${front === place ? ' on' : ''}`}
              aria-pressed={front === place}
              onClick={() => lean(place)}
              data-testid={`front-${place}`}
            >
              {song.lines[place]!.name}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function Walk({ song }: { song: Birdsong }) {
  const steps = useMemo(() => walkOf(song), [song]);
  const [at, setAt] = useState(0);
  const birds = useStretch(song, BIRDS_NAME, 'The three birds', song.span);
  const after = useStretch(song, AFTER_NAME, 'The three birds, right after', song.after);
  const go = (to: number) => {
    stop();
    setAt(to);
  };
  // What plays here ends when the page is left: its steps are not there any more.
  useEffect(() => () => [BIRDS_NAME, AFTER_NAME].some(isOn) && stop(), []);
  const step = steps[at];
  if (!step)
    return (
      <p class="note-box warn" data-testid="walk-other">
        The file of this piece is not as this page knows it: it does not have three lines in these
        bars.
      </p>
    );
  const bars = birds.piece.bars;
  return (
    <>
      <p class="small muted" data-testid="walk-where">
        {song.by}, {song.title}, first movement, bars {bars[0]?.number} to {bars.at(-1)?.number}.{' '}
        {song.lines.map(({ name }, place) => `${name} is ${bird(place)}`).join(', ')}, in the order
        in which they come in.
      </p>
      <WalkCard
        at={at}
        titles={steps.map(({ title }) => title)}
        onGo={go}
        end={
          <a class="button primary" href={href('practise/ear.lines')} data-testid="walk-game">
            Now ask me
          </a>
        }
      >
        <Step key={at} step={step} song={song} birds={birds} after={after} />
      </WalkCard>
      {song.players.length === 0 && (
        <p class="note-box" data-testid="walk-piano">
          A piano plays all three lines, because “Each part on its own instrument” is switched off
          in the settings. This page is written for three violins.{' '}
          <a href={href('settings/sound')}>To the settings</a>
        </p>
      )}
      <p class="small">
        <a href={href('why/following')} data-testid="walk-why">
          Why this works: how you follow one line among several
        </a>
      </p>
      <Terms terms={song.terms} />
    </>
  );
}

export function BirdsScreen() {
  const got = useBirdsong();
  return (
    <main class="page works" data-testid="birds" data-state={got.state}>
      <PageTop title="The three birds" label="How a piece works" above="works" />
      {got.state === 'fetching' && (
        <p class="muted" role="status" data-testid="birds-fetching">
          Fetching the notes of the piece.
        </p>
      )}
      {got.state === 'failed' && (
        <div class="note-box warn" data-testid="birds-failed">
          <p>The notes of this piece could not be fetched. {got.why}</p>
          <button type="button" onClick={got.again} data-testid="birds-again">
            Try again
          </button>
        </div>
      )}
      {got.state === 'here' && <Walk song={got.song} />}
    </main>
  );
}
