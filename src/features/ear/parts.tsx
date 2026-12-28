// Pieces shared by the ear games: the row of answers so far, the levels, and
// the keys that a question was made of.

import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { showWhole } from '../../app/scroll';
import { learner } from '../../app/state';
import { Keyboard } from '../../ui/Keyboard';
import { Sign } from '../../ui/Sign';

/** One bead for each question of a round: a tick, a cross, or still empty. */
export function Beads(props: { of: number; answered: readonly boolean[] }) {
  const { of, answered } = props;
  const right = answered.filter(Boolean).length;
  return (
    <ol
      class="beads"
      data-testid="beads"
      aria-label={`${answered.length} of ${of} answered, ${right} right`}
    >
      {Array.from({ length: of }, (_, i) => (
        <li class={answered[i] === undefined ? '' : answered[i] ? 'right' : 'wrong'}>
          {answered[i] === undefined ? '' : answered[i] ? '✓' : '✗'}
        </li>
      ))}
    </ol>
  );
}

/** What the level in hand is about. */
export function LevelLine(props: {
  level: number;
  words: readonly string[];
  /** The level that music asks for. */
  needed: number;
}) {
  const { level, words, needed } = props;
  return (
    <p class="small muted" data-testid="ear-level">
      Level {level} of {words.length}: {words[level - 1]!.toLowerCase().replace(/ i /g, ' I ')}.
      {level > needed ? ' More than music asks for.' : ''}
    </p>
  );
}

/**
 * The levels to choose from, for whoever has come for the game. They stand
 * below everything else: they go when the round begins, and nothing that is
 * pressed in a hurry may move then.
 */
export function LevelPick(props: {
  level: number;
  words: readonly string[];
  onPick: (level: number) => void;
}) {
  const { level, words, onPick } = props;
  return (
    <div class="ear-levels" role="group" aria-label="Level">
      <span class="small muted" aria-hidden="true">
        Level
      </span>
      {words.map((text, i) => (
        <button
          type="button"
          class={`chip${i + 1 === level ? ' on' : ''}`}
          aria-pressed={i + 1 === level}
          aria-label={`Level ${i + 1}: ${text}`}
          onClick={() => onPick(i + 1)}
          data-testid={`level-${i + 1}`}
        >
          {i + 1}
        </button>
      ))}
    </div>
  );
}

/** What a question was, once it has been answered. It is brought into view as a whole when it appears. */
export function Told(props: {
  testId: string;
  /** Whether the answer was right. Left out where that is to be seen on the answers themselves. */
  isRight?: boolean;
  children: ComponentChildren;
}) {
  const { testId, isRight, children } = props;
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => showWhole(box.current!, box.current!), []);
  return (
    <div
      class={`note-box ear-told${isRight === undefined ? '' : isRight ? ' good' : ' bad'}`}
      ref={box}
      data-testid={testId}
      {...(isRight === undefined ? {} : { 'data-right': isRight ? 'yes' : 'no' })}
    >
      {children}
    </div>
  );
}

/** Lets something be heard. What it is stands beside the loudspeaker. */
export function HearButton(props: {
  testId: string;
  isOn?: boolean;
  onClick: () => void;
  children: ComponentChildren;
}) {
  return (
    <button
      type="button"
      class={`hear-chip${props.isOn ? ' on' : ''}`}
      onClick={props.onClick}
      data-testid={props.testId}
    >
      <Waves />
      {props.children}
    </button>
  );
}

/** Plays what a question is about once more. While it sounds a loudspeaker shows that it does. */
export function HearAgain(props: { isOn: boolean; disabled?: boolean; onClick: () => void }) {
  const { isOn, disabled = false, onClick } = props;
  const says = isOn ? 'Listen' : 'Hear it again';
  return (
    <button
      type="button"
      class={`play-button ear-hear${isOn ? ' on' : ''}`}
      aria-label={says}
      title={says}
      disabled={disabled}
      onClick={onClick}
      data-testid="hear"
    >
      {isOn ? <Waves /> : <Sign of="play" />}
    </button>
  );
}

/** A loudspeaker and its sound, drawn in the colour of the words beside it. */
export function Waves() {
  return (
    <svg viewBox="0 0 24 24" width="1.4em" height="1.4em" role="img" aria-label="Hear">
      <path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" />
      <path
        d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
      />
    </svg>
  );
}

/** Two or three keys that a question was made of, marked where they lie. */
export function OnTheKeys(props: { marked: readonly number[]; missed?: number | null }) {
  const all = [...props.marked, ...(props.missed ? [props.missed] : [])];
  const low = Math.floor(Math.min(...all) / 12) * 12;
  const high = Math.max(low + 12, Math.ceil(Math.max(...all) / 12) * 12);
  return (
    <Keyboard
      low={low}
      high={high}
      marked={props.marked}
      missed={props.missed ?? null}
      names="c"
      computerKeys={false}
      forShow
    />
  );
}

/** How far a game has been taken: a mark for each of its levels, filled as far as the learner has come. */
export function Reached(props: { skill: string; levels: number }) {
  const { skill, levels } = props;
  const state = learner().get(skill);
  const level = state?.level ?? 0;
  return (
    <span class="reached small muted" data-testid={`reached-${skill}`}>
      <span class="pips" aria-hidden="true">
        {Array.from({ length: levels }, (_, i) => (
          <i class={i < level ? 'on' : ''} />
        ))}
      </span>
      {level > 0
        ? `${level === levels ? 'All' : level} of ${levels} levels`
        : state
          ? 'Begun'
          : `${levels} levels`}
    </span>
  );
}
