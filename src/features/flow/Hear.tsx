// Hearing a flow, and rapping it oneself: the same drums, with the syllables
// or without them, as fast as the record or slower.

import type { ComponentChildren } from 'preact';
import type { Flow } from '../../engine/flow/flow';
import type { Playing } from './sound';

export const SPEEDS = [60, 75, 90, 100] as const;

export interface HearHow {
  percent: number;
  drums: boolean;
  syllables: boolean;
  asTapped: boolean;
}

export const FIRST_HEARD: HearHow = { percent: 100, drums: true, syllables: true, asTapped: false };

/** The buttons for how fast. */
export function Speeds(props: {
  bpm: number;
  percent: number;
  disabled?: boolean;
  onPick: (percent: number) => void;
}) {
  const { bpm, percent, disabled = false, onPick } = props;
  return (
    <div class="tempo-row" role="group" aria-label="How fast, in beats a minute">
      {SPEEDS.map((speed) => (
        <button
          type="button"
          class={`chip${speed === percent ? ' on' : ''}`}
          aria-pressed={speed === percent}
          disabled={disabled}
          onClick={() => onPick(speed)}
          data-testid={`speed-${speed}`}
        >
          {Math.round((bpm * speed) / 100)}
        </button>
      ))}
      <span class="small muted">beats a minute</span>
    </div>
  );
}

export function Hear(props: {
  flow: Flow;
  /** The part of it that is played. */
  part: Flow;
  sound: Playing;
  how: HearHow;
  onHow: (how: HearHow) => void;
  /** Which bars, where there are many. */
  children?: ComponentChildren;
}) {
  const { flow, part, sound, how, onHow } = props;
  const isOn = sound.at !== null;
  const isUneven = flow.syllables.some((one) => one.off);
  const start = (more: Partial<HearHow>, times: number, countIn: number) =>
    void sound.play(part, { ...how, ...more, times, countIn });
  const change = (more: Partial<HearHow>) => {
    if (isOn) sound.stop();
    onHow({ ...how, ...more });
  };
  return (
    <section class="card" data-testid="flow-hear" data-on={isOn ? 'yes' : 'no'}>
      <h2>Hear it, rap it</h2>
      <Speeds bpm={flow.bpm} percent={how.percent} onPick={(percent) => change({ percent })} />
      {props.children}
      <div class="row">
        {isOn ? (
          <button
            type="button"
            class="primary big flow-stop"
            onClick={sound.stop}
            data-testid="hear-stop"
          >
            Stop
          </button>
        ) : (
          <>
            <button
              type="button"
              class="primary big"
              onClick={() => start({ syllables: true }, 1, 0)}
              data-testid="hear-flow"
            >
              Hear it
            </button>
            <button
              type="button"
              onClick={() => start({ syllables: false, drums: true }, 4, 1)}
              data-testid="rap-it"
            >
              Only the drums: rap it
            </button>
          </>
        )}
      </div>
      <div class="flow-options">
        <label>
          <input
            type="checkbox"
            checked={how.drums}
            onChange={(e) => change({ drums: (e.target as HTMLInputElement).checked })}
            data-testid="hear-drums"
          />{' '}
          Drums under it
        </label>
        {isUneven && (
          <label>
            <input
              type="checkbox"
              checked={how.asTapped}
              onChange={(e) => change({ asTapped: (e.target as HTMLInputElement).checked })}
              data-testid="hear-tapped"
            />{' '}
            As it was tapped, not on the slots
          </label>
        )}
      </div>
      <p class="small muted">
        Each syllable is a short tone. A stressed one is higher and louder, and syllables that rhyme
        have the same height. With only the drums there is one bar to get ready, and then room for
        your words four times over: the light in the grid shows where you are.
      </p>
    </section>
  );
}
