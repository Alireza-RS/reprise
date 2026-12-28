// Whose notes are shown. A page has no room for a whole orchestra: one player
// is shown at a time, and anybody else can be chosen, also while it plays.

import type { ComponentChildren } from 'preact';
import type { Player } from '../../engine/songs/views';

export function Whose(props: {
  players: readonly Player[];
  /** Which of them is seen, by the place in the list. */
  seen: number;
  onSee: (player: number) => void;
  children?: ComponentChildren;
}) {
  return (
    <div class="row whose-notes">
      <label>
        Notes shown:{' '}
        <select
          value={props.seen}
          onChange={(event) => props.onSee(Number(event.currentTarget.value))}
          data-testid="whose-notes"
        >
          {props.players.map(({ name }, i) => (
            <option value={i}>{name}</option>
          ))}
        </select>
      </label>
      {props.children}
    </div>
  );
}
