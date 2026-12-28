// What is kept of a try on a phrase, whether it was sung on the page of that
// phrase or in the middle of a lesson.

import { elsewhere, leaveOut } from '../../app/plan';
import { catalog, now } from '../../app/state';
import { keepResult } from '../../drills/keep';
import type { DrillResult } from '../../drills/types';
import { SOLO_SKILL } from '../../engine/skills/catalog';
import type { Solo } from '../../engine/solo/solo';
import { keepSolo, latest } from './keep';

/** Nothing is moved further than this, in cents. */
const FURTHEST = 1200;

export interface Tries {
  /** Writes a change of the recording down. */
  save: (change: Partial<Solo>) => void;
  /** Keeps what a try came to. */
  keep: (result: DrillResult) => void;
  /** Moves all of it, by so many cents from where it was sung. */
  move: (cents: number) => void;
}

/** The tries on one phrase, counted from 0. */
export function triesOn(id: string, solo: Solo, k: number): Tries {
  const save = (change: Partial<Solo>) => void keepSolo(id, { ...solo, ...change });
  const here = () => ({ at: k, sung: now().getTime() });
  return {
    save,
    keep(result) {
      const def = catalog.value.get(SOLO_SKILL)!;
      // Somebody who sings of their own accord can sing where they are.
      const out = elsewhere(def);
      if (out) void leaveOut(out, false);
      if (solo.at !== k || latest()?.id !== id) save(here());
      void keepResult(def, result);
    },
    move: (cents) =>
      save({ ...here(), moved: Math.max(-FURTHEST, Math.min(FURTHEST, Math.round(cents))) }),
  };
}
