// What plays now, held at the bottom of the page while it plays: its name, a
// pause, a stop, and how far it has come. A piece goes on while the list above
// it changes, so there has to be one place where it can always be held or ended.

import { useEffect, useState } from 'preact/hooks';
import { RangeInput } from '../../ui/RangeInput';
import { SoundsLine } from '../../ui/SoundsLine';
import type { Player } from './player';

/** Minutes and seconds, as a record player shows them. */
export const clock = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

/** How often the bar looks how far the piece has come, in ms. */
const LOOKS_EVERY_MS = 250;

export function PlayerBar({ player }: { player: Player }) {
  const [at, setAt] = useState(0);
  /** Where the knob is held while it is being moved. The piece plays on until it is let go. */
  const [held, setHeld] = useState<number | null>(null);
  useEffect(() => {
    if (!player.playing) return;
    setAt(player.where().at);
    if (player.isPaused) return;
    const timer = window.setInterval(() => setAt(player.where().at), LOOKS_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [player.playing, player.isPaused]);
  if (!player.playing) return null;

  const of = player.where().of;
  // While it is held, the clock shows where it stands, from the moment the button changes its name.
  const shown = Math.min(held ?? (player.isPaused ? player.where().at : at), of);
  const toggle = player.isPaused ? 'Go on' : 'Pause';
  const valueOf = (event: Event) => Number((event.currentTarget as HTMLInputElement).value);
  return (
    <div
      class={`now-playing${player.isPaused ? ' is-paused' : ''}`}
      role="region"
      aria-label="Playing now"
      data-testid="now-playing"
    >
      <button
        type="button"
        class="now-button primary"
        onClick={() => (player.isPaused ? player.goOn() : player.pause())}
        aria-label={toggle}
        title={toggle}
        data-testid="now-pause"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {player.isPaused ? (
            <path d="M8 5.2v13.6L19 12z" />
          ) : (
            <path d="M7 5.2h3.4v13.6H7zM13.6 5.2H17v13.6h-3.4z" />
          )}
        </svg>
      </button>
      <button
        type="button"
        class="now-button"
        onClick={() => player.stop()}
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
          {player.title}
        </strong>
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
              const to = valueOf(event);
              player.jump(to);
              setHeld(null);
              setAt(to);
            }}
          />
          <span class="now-clock" data-testid="now-clock">
            {clock(shown)} / {clock(of)}
          </span>
        </div>
        <SoundsLine />
      </div>
    </div>
  );
}
