// What a played passage says about its single notes. "Four wrong of twenty" is
// a mark. Which four, what was played for them and how the hand came there is
// what the app needs to find out why.

import type { NoteInside, PassageDetail } from '../skills/types';

export interface PassageNote {
  midi: number;
  bar: number;
  /** The skill of finding this note. */
  skill: string;
}

export interface WrongKey {
  /** The place of the note in the passage. */
  index: number;
  /** What was pressed for it. Null when nothing was, in time: that says nothing about whether the key was known. */
  got: number | null;
}

/** From this many semitones on, the hand has to leave its place to reach the next note. */
export const FAR = 5;
/** Up to this many, the next note lies under the next finger. */
const NEAR = 2;

/** Sorts what went wrong in a passage by note, by the way to it, and by bar. */
export function lookInside(
  notes: readonly PassageNote[],
  wrong: readonly WrongKey[],
): Required<Omit<PassageDetail, 'seen'>> {
  // What was pressed first for a note counts. The presses after it are a search.
  const first = new Map<number, number | null>();
  for (const { index, got } of wrong) if (!first.has(index)) first.set(index, got);

  const bySkill = new Map<string, { of: number; got: number[] }>();
  const step: [number, number] = [0, 0];
  const jump: [number, number] = [0, 0];
  const bars: number[] = [];
  notes.forEach((note, i) => {
    const got = first.get(i);
    if (got !== undefined) bars.push(note.bar);
    if (got !== null) {
      const entry = bySkill.get(note.skill) ?? { of: 0, got: [] };
      bySkill.set(note.skill, entry);
      entry.of += 1;
      if (got !== undefined) entry.got.push(got);
    }
    const before = notes[i - 1];
    if (!before) return;
    const width = Math.abs(note.midi - before.midi);
    const kind = width >= FAR ? jump : width >= 1 && width <= NEAR ? step : null;
    if (!kind) return;
    kind[0] += 1;
    if (got !== undefined) kind[1] += 1;
  });

  return {
    inside: [...bySkill].map(([skill, { of, got }]): NoteInside => ({
      skill,
      of,
      missed: got.length,
      ...(got.length > 0 ? { got } : {}),
    })),
    moves: { step, jump },
    bars,
  };
}
