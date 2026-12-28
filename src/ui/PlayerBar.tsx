// What plays now, held at the bottom of every page while it plays: its name, a
// pause, a stop, how far it has come, and who plays in it, each with a switch.
// A piece goes on while the page above it changes, so there has to be one place
// where it can always be held or ended.

import { signal, useComputed } from '@preact/signals';
import { useLayoutEffect, useState } from 'preact/hooks';
import { backToMusic, isAway } from '../app/along';
import { goOn, isBarSeen, jump, now, pause, position, stop } from '../app/player';
import { href } from '../app/router';
import { prefs, savePrefs } from '../app/state';
import { PartRows } from './PartRows';
import { RangeInput } from './RangeInput';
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
function Far({ of }: { of: number }) {
  const at = useComputed(() => Math.floor(position.value)).value;
  /** Where the knob is held while it is being moved. The piece plays on until it is let go. */
  const [held, setHeld] = useState<number | null>(null);
  const shown = Math.min(held ?? at, of);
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
        onInput={(event) => setHeld(valueOf(event))}
        onChange={(event) => {
          jump(valueOf(event));
          setHeld(null);
        }}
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
export function PlayerBar({ onSheet = false }: { onSheet?: boolean }) {
  const plays = now.value;
  if (!plays) return null;
  const { piece, isPaused } = plays;
  const says = isPaused ? 'Go on' : 'Pause';
  const hasParts = piece.parts.filter(({ isUnheard }) => !isUnheard).length > 1;
  const isOpen = hasParts && (piece.isAlong ? opened.value === piece.name : prefs.value.partsOpen);
  const turnRows = () => {
    if (piece.isAlong) opened.value = isOpen ? null : piece.name;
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
        <button
          type="button"
          class="now-button primary"
          onClick={isPaused ? goOn : pause}
          aria-label={says}
          title={says}
          data-testid="now-pause"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {isPaused ? (
              <path d="M8 5.2v13.6L19 12z" />
            ) : (
              <path d="M7 5.2h3.4v13.6H7zM13.6 5.2H17v13.6h-3.4z" />
            )}
          </svg>
        </button>
        <button
          type="button"
          class="now-button"
          onClick={stop}
          aria-label="Stop"
          title="Stop"
          data-testid="now-stop"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6.6 6.6h10.8v10.8H6.6z" />
          </svg>
        </button>
        <div class="now-what">
          <strong class="now-title" data-testid="now-title">
            {piece.home ? <a href={href(piece.home)}>{piece.title}</a> : piece.title}
          </strong>
          <Far of={piece.seconds} />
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
