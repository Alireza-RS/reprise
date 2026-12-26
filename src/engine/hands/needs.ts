// Which rhythms for two hands a passage leans on, so that they can be tapped
// with two fingers before they have to be played with ten.

import { SIDES, type Moment, type Side } from './meet';

const NEAR = 0.02;

const isAt = (beat: number, part: number): boolean =>
  Math.abs(beat - Math.floor(beat + NEAR) - part) < NEAR;

/** The skills under `hands.` that these moments are made of, simplest first. */
export function handsNeeds(moments: readonly Moment[], beatsPerBar: number): string[] {
  const needs = new Set<string>();
  const of = (side: Side) =>
    moments.flatMap(({ beat, notes }) => {
      const mine = notes.filter((note) => note.side === side);
      return mine.length > 0
        ? [{ from: beat, to: beat + Math.max(...mine.map(({ beats }) => beats)) }]
        : [];
    });
  const lines: Record<Side, { from: number; to: number }[]> = {
    right: of('right'),
    left: of('left'),
  };
  const begins = (side: Side, beat: number) =>
    lines[side].some(({ from }) => Math.abs(from - beat) < NEAR);
  const holds = (side: Side, beat: number) =>
    lines[side].some(({ from, to }) => from < beat - NEAR && to > beat + NEAR);

  moments.forEach(({ beat, turn }, i) => {
    if (turn === 'both') return;
    const other: Side = turn === 'right' ? 'left' : 'right';
    if (holds(other, beat)) needs.add('hands.hold');
    else if ([moments[i - 1], moments[i + 1]].some((next) => next?.turn === other))
      needs.add('hands.turns');
    if (isAt(beat, 0)) return;
    needs.add('hands.eighths');
    if (!isAt(beat, 0.5)) return;
    const on = beat - 0.5;
    if (begins(other, on) && !begins(turn, on)) {
      // A beat and a half that lasts up to here: the dotted note.
      const isLong = lines[turn].some(
        ({ from, to }) => Math.abs(from - (beat - 1.5)) < NEAR && Math.abs(to - beat) < NEAR,
      );
      needs.add(isLong ? 'hands.dotted' : 'hands.offbeat');
    }
  });

  const beats = Math.max(0, ...moments.map(({ beat }) => beat)) + 1;
  for (let bar = 0; bar * beatsPerBar < beats; bar += 1) {
    const from = bar * beatsPerBar;
    const inBar = (side: Side) =>
      lines[side]
        .map((note) => note.from - from)
        .filter((at) => at > -NEAR && at < beatsPerBar - NEAR);
    for (const side of SIDES) {
      const mine = inBar(side);
      const theirs = inBar(side === 'right' ? 'left' : 'right');
      const has = (list: readonly number[], ...at: number[]) =>
        list.length === at.length && list.every((one, i) => Math.abs(one - at[i]!) < NEAR);
      if (beatsPerBar !== 3) continue;
      if (has(mine, 0) && theirs.some((at) => at > 1 - NEAR)) needs.add('hands.waltz');
      if (has(mine, 0, 1.5) && has(theirs, 0, 1, 2)) {
        needs.delete('hands.dotted');
        needs.add('hands.three-two');
      }
    }
  }
  const order = ['hold', 'turns', 'waltz', 'eighths', 'dotted', 'offbeat', 'three-two'];
  return order.map((id) => `hands.${id}`).filter((id) => needs.has(id));
}
