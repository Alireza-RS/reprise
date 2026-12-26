// Hearing a flow, and rapping it oneself: the same beat, with the syllables
// or without them, as fast as the record or slower.

import type { ComponentChildren } from 'preact';
import { href } from '../../app/router';
import type { Flow } from '../../engine/flow/flow';
import { BeatPicture, BeatStyles, chosenBeat } from './Beat';
import { NoBeat } from './fetched';
import { isPattern, LoopChips, LoopSays, useLoops } from './loops';
import type { Playing } from './sound';

export const SPEEDS = [60, 75, 90, 100] as const;

export interface HearHow {
  percent: number;
  /** Whether there is a beat under it. */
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
  sound: Playing;
  how: HearHow;
  onHow: (how: HearHow) => void;
  /** Another beat under it: a drum pattern or a recorded beat, by its id. */
  onBeat: (id: string) => void;
  onHear: () => void;
  /** Only the beat, with room for one's own words so many times. */
  onRap: () => void;
  times: 1 | 4;
  onStop: () => void;
  /** Which bars, where there are many. */
  children?: ComponentChildren;
}) {
  const { flow, sound, how, onHow, onBeat, onStop } = props;
  const loops = useLoops();
  const id = loops.under(flow);
  const loop = loops.called(id);
  const isOn = sound.at !== null;
  const isUneven = flow.syllables.some((one) => one.off);
  const change = (more: Partial<HearHow>) => {
    onStop();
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
            onClick={onStop}
            data-testid="hear-stop"
          >
            Stop
          </button>
        ) : (
          <>
            <button
              type="button"
              class="primary big"
              onClick={props.onHear}
              data-testid="hear-flow"
            >
              Hear it
            </button>
            <button type="button" onClick={props.onRap} data-testid="rap-it">
              Only the beat: rap it
            </button>
          </>
        )}
      </div>
      <NoBeat />
      <div class="flow-options">
        <label>
          <input
            type="checkbox"
            checked={how.drums}
            onChange={(e) => change({ drums: (e.target as HTMLInputElement).checked })}
            data-testid="hear-drums"
          />{' '}
          The beat under it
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
      {how.drums && (
        <div class="beat-under">
          <LoopChips
            id={id}
            loops={loops.all}
            onPick={(next) => {
              onStop();
              onBeat(next.id);
            }}
          />
          {!isPattern(id) && loop && <LoopSays loop={loop} bpm={(flow.bpm * how.percent) / 100} />}
          <p class="small muted beat-kind">
            Or only drums, which keep their sound at any speed.{' '}
            <a href={href('beats')} data-testid="to-shelf">
              All beats, and your own
            </a>
          </p>
          <BeatStyles
            id={isPattern(id) ? id : null}
            onPick={(next) => {
              onStop();
              onBeat(next);
            }}
          />
          {isPattern(id) && (
            <>
              <BeatPicture id={id} changes={{ without: chosenBeat().without }} at={sound.step} />
              <p class="small">
                <a href={href('flow/beats')} data-testid="to-beats">
                  Take it apart, or leave out the bass
                </a>
              </p>
            </>
          )}
        </div>
      )}
      <p class="small muted">
        Each syllable is a tap, with the flat hand where it is stressed or rhymes, else with the tip
        of a finger. With only the beat there is one bar to get ready, and then room for your words
        {props.times === 4 && ' four times over'}: the light in the grid shows where you are.
      </p>
    </section>
  );
}
