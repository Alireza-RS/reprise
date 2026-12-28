// The space bar, as every player of music has it: it holds what plays, and
// pressed again it goes on from the same spot. This is the one place for it.
// Whatever can be halted and gone on with by itself says so here; all else that
// sounds is held as a whole (see `hold` in audio/engine).
//
// Somebody who types wants a space, and a button that was gone to with the keys
// is pressed by it, as everywhere. But a click leaves the focus on what was
// clicked, long after anybody thinks of it: the space bar is the music's then.

import { useEffect, useRef } from 'preact/hooks';
import { hold, isHeld, isSounding, letGo } from '../audio/engine';
import { isLeftByPointer, listenToKeys } from './host';
import { goOn, now, pause } from './player';

/** Something that can be halted, and gone on with, by itself. */
interface Player {
  /** `busy`: it listens to the learner, and is not to be disturbed. Null while there is nothing. */
  state: () => PlayerState;
  halt: () => void;
  goOn: () => void;
}
export type PlayerState = 'plays' | 'waits' | 'busy' | null;

const thePiece: Player = {
  state: () => now.peek() && (now.peek()!.isPaused ? 'waits' : 'plays'),
  halt: pause,
  goOn,
};
const players = new Set([thePiece]);
/** The one that the space bar has halted last. */
let halted: Player | null = null;

/** Halts what plays, or goes on with what was halted. False where there is neither. */
function turn(): boolean {
  if (isHeld.peek()) {
    // (It may have been ended meanwhile, with its own button.)
    const isThere = isSounding();
    letGo();
    if (isThere) return true;
  }
  const oneThat = (is: PlayerState) => [...players].findLast(({ state }) => state() === is);
  if (oneThat('busy')) return false;
  const plays = oneThat('plays');
  if (plays) {
    halted = plays;
    plays.halt();
    return true;
  }
  const waits = halted?.state() === 'waits' ? halted : null;
  if (!waits && isSounding()) {
    hold();
    return true;
  }
  const next = waits ?? oneThat('waits');
  next?.goOn();
  return !!next;
}

const TYPED_IN =
  'textarea, [contenteditable]:not([contenteditable="false"]), input:not([type="checkbox"], [type="color"], [type="file"], [type="radio"], [type="range"])';
/** What the space bar presses, opens or switches while it has the focus. (On a slider it does nothing.) */
const PRESSED = 'button, summary, select, input:not([type="range"]), [role="switch"]';
/** The buttons of what plays. There the space bar means what it means everywhere, and only Enter presses them. */
const OF_WHAT_PLAYS = '[data-sign="stop"], [data-sign="pause"]';

/** Whether the space bar is meant for the thing on the page that has the focus. */
function isSpokenFor(event: KeyboardEvent): boolean {
  const at = event.composedPath()[0] as Partial<Element> | undefined;
  if (at?.closest?.(TYPED_IN)) return true;
  const control = at?.closest?.(PRESSED);
  return !!control && !control.matches(OF_WHAT_PLAYS) && !isLeftByPointer(control);
}

/** From now on the space bar holds what plays. Returns how to end that. */
export const followSpace = (): (() => void) =>
  listenToKeys((event) => {
    if (event.key === ' ' && !event.shiftKey && !isSpokenFor(event) && turn())
      event.preventDefault();
  }, 'left over');

/** For whatever can be halted and gone on with by itself, while it is on the page. */
export function useSpace(state: PlayerState, halt: () => void, goOnWith: () => void): void {
  const latest = useRef({ state, halt, goOnWith });
  latest.current = { state, halt, goOnWith };
  useEffect(() => {
    const one: Player = {
      state: () => latest.current.state,
      halt: () => latest.current.halt(),
      goOn: () => latest.current.goOnWith(),
    };
    players.add(one);
    return () => {
      players.delete(one);
      if (halted === one) halted = null;
    };
  }, []);
}
