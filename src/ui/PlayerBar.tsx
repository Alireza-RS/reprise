// What plays now, held at the bottom of every page while it plays: its name, a
// pause, a stop, how far it has come, and who plays in it, each with a switch.
// A piece goes on while the page above it changes, so there has to be one place
// where it can always be held or ended.

import { signal, useComputed } from '@preact/signals';
import { useEffect, useLayoutEffect } from 'preact/hooks';
import { backToMusic, isAway } from '../app/along';
import {
  forget,
  goOn,
  isBarSeen,
  jump,
  now,
  pause,
  play,
  position,
  seek,
  sought,
  stop,
  wait,
} from '../app/player';
import { href } from '../app/router';
import { useSpace } from '../app/space';
import { prefs, savePrefs } from '../app/state';
import type { Piece } from '../engine/player/piece';
import { PartRows } from './PartRows';
import { RangeInput } from './RangeInput';
import { SignButton } from './Sign';
import { SoundsLine } from './SoundsLine';

/** Minutes and seconds, as a record player shows them. */
export const clock = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

/** How many sheets lie over the page. The bar is then in the topmost one, where it can be reached. */
const sheets = signal(0);
/** For a sheet that lies over the page. */
export function useCover(): void {
  useLayoutEffect(() => {
    sheets.value += 1;
    return () => void (sheets.value -= 1);
  }, []);
}
/** The bar where no sheet lies over the page. */
export const PageBar = () => (sheets.value > 0 || !isBarSeen() ? null : <PlayerBar />);

/** How far the piece has come: a slider to move it by, and the clock. */
function Far({ of, onTake }: { of: number; onTake: () => void }) {
  const at = useComputed(() => (now.value ? Math.floor(sought.value ?? position.value) : 0)).value;
  const shown = Math.min(at, of);
  const valueOf = (event: Event) => Number((event.currentTarget as HTMLInputElement).value);
  return (
    <div class="now-far">
      <RangeInput
        min={0}
        max={Math.max(1, Math.round(of))}
        step={1}
        value={Math.round(shown)}
        aria-label="How far the piece has come"
        aria-valuetext={`${clock(shown)} of ${clock(of)}`}
        data-testid="now-where"
        onInput={(event) => {
          onTake();
          seek(valueOf(event));
        }}
        onChange={(event) => jump(valueOf(event))}
      />
      <span class="now-clock" data-testid="now-clock">
        {clock(shown)} / {clock(of)}
      </span>
    </div>
  );
}

/** For a reader who has scrolled away while a piece plays. Nothing pulls them back, so there has to be a way. */
export const ToMusic = ({ onSheet = false }: { onSheet?: boolean }) =>
  isAway(onSheet) ? (
    <button type="button" class="primary to-music" onClick={backToMusic} data-testid="to-music">
      Back to the music
    </button>
  ) : null;

/** The piece whose rows were opened though its page needs the room. */
const opened = signal<string | null>(null);

/** The bar with what plays, on the page or on the sheet that lies over it. */
export function PlayerBar(props: {
  onSheet?: boolean;
  /** It is always there, and while nothing plays this piece waits in it. Who plays is shown only when it is asked for. */
  waits?: Piece;
}) {
  const { onSheet = false, waits } = props;
  const isAtRest = !now.value;
  const plays = now.value ?? (waits && { piece: waits, isPaused: true });
  /** Whatever is done with a piece that only waits here, it has to be in the player for it. */
  const take = () => {
    if (waits && !now.peek()) wait(waits);
  };
  const begin = () => (waits && !now.peek() ? play(waits) : goOn());
  useSpace(waits && isAtRest ? 'waits' : null, pause, begin);
  useEffect(() => (waits ? forget : undefined), []);
  if (!plays) return null;
  const { piece, isPaused } = plays;
  const hasParts = piece.parts.filter(({ isUnheard }) => !isUnheard).length > 1;
  const isAsked = !!waits || piece.isAlong;
  const isOpen = hasParts && (isAsked ? opened.value === piece.name : prefs.value.partsOpen);
  const turnRows = () => {
    take();
    if (isAsked) opened.value = isOpen ? null : piece.name;
    else void savePrefs({ partsOpen: !isOpen });
  };
  return (
    <div
      class={`now-playing${isPaused ? ' is-paused' : ''}`}
      role="region"
      aria-label="Playing now"
      data-testid="now-playing"
      data-piece={piece.name}
    >
      <ToMusic onSheet={onSheet} />
      {isOpen && <PartRows key={piece.name} piece={piece} />}
      <div class="now-line">
        <SignButton
          class="now-button primary"
          onClick={isPaused ? begin : pause}
          sign={isPaused ? 'play' : 'pause'}
          says={isAtRest ? 'Hear it' : isPaused ? 'Go on' : 'Pause'}
          data-testid="now-pause"
        />
        <SignButton
          class="now-button"
          disabled={isAtRest}
          onClick={stop}
          sign="stop"
          says="Stop"
          data-testid="now-stop"
        />
        <div class="now-what">
          <strong class="now-title" data-testid="now-title">
            {piece.home ? <a href={href(piece.home)}>{piece.title}</a> : piece.title}
          </strong>
          <Far of={piece.seconds} onTake={take} />
        </div>
        {hasParts && (
          <button
            type="button"
            class={`now-button${isOpen ? ' on' : ''}`}
            aria-expanded={isOpen}
            aria-label="Who plays"
            title="Who plays"
            onClick={turnRows}
            data-testid="now-parts"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 6h7v2H4zM15 6h5v2h-5zM12 4.5h2v5h-2zM4 11h3v2H4zM11 11h9v2h-9zM8 9.5h2v5H8zM4 16h9v2H4zM17 16h3v2h-3zM14 14.5h2v5h-2z" />
            </svg>
          </button>
        )}
      </div>
      <SoundsLine />
    </div>
  );
}
