// Taking a flow down without a browser: one tap after the other, as somebody
// makes them who has a record on.

import { describe, expect, it } from 'vitest';
import { bpmOf, errorAt, momentOf } from '../src/engine/flow/beat';
import { flowFrom, MOST_BARS } from '../src/engine/flow/flow';
import {
  barAt,
  endOf,
  exactBeat,
  newTake,
  slotAt,
  takenFrom,
  tapBeat,
  tapSyllable,
  type Take,
} from '../src/engine/flow/take';

/** A beat of 100 a minute, and a slot of it. */
const BEAT = 600;
const SLOT = BEAT / 4;
const START = 10_000;
const onBeat = (k: number) => START + k * BEAT;
const onSlot = (s: number) => START + s * SLOT;

const beats = (take: Take, from: number, count: number) =>
  Array.from({ length: count }, (_, i) => onBeat(from + i)).reduce(tapBeat, take);
const syllables = (take: Take, slots: number[]) => slots.map(onSlot).reduce(tapSyllable, take);
const ready = (bars: number | null = 4) => beats(newTake(bars), 0, 8);

describe('the beat first', () => {
  it('syllables count once the beat is known, and not before', () => {
    const three = beats(newTake(4), 0, 3);
    expect(three.beat).toBeNull();
    expect(syllables(three, [16]).syllables).toEqual([]);
    const four = beats(three, 3, 1);
    expect(bpmOf(four.beat!)).toBeCloseTo(100, 6);
    expect(syllables(four, [16]).syllables).toEqual([onSlot(16)]);
  });

  it('begins anew with another song, and goes on after a pause in the same one', () => {
    const take = ready();
    // After four beats of rest, still on the beat, or nearly.
    expect(tapBeat(take, onBeat(11) + 80).beats).toHaveLength(9);
    // Between two beats, at once: that is an unsteady hand. After a pause it is another song.
    expect(tapBeat(take, onBeat(8) + 250).beats).toHaveLength(9);
    const other = tapBeat(take, onBeat(12) + 250);
    expect(other.beats).toEqual([onBeat(12) + 250]);
    expect(other.beat).toBeNull();
    // Two taps with a long time between them are no beat.
    const two = beats(newTake(4), 0, 2);
    expect(tapBeat(two, onBeat(1) + 2400).beats).toHaveLength(3);
    expect(tapBeat(two, onBeat(1) + 2600).beats).toEqual([onBeat(1) + 2600]);
    // Once there are syllables nothing is thrown away.
    const verse = syllables(take, [32]);
    expect(tapBeat(verse, onBeat(30) + 250).beats).toHaveLength(9);
  });
});

describe('then the syllables', () => {
  it('for so many bars, from the first line of the bar they begin in', () => {
    const take = syllables(ready(4), [34, 36]);
    expect(take.span).toEqual({ from: 8, to: 24 });
    expect(endOf(take)).toBeCloseTo(onSlot(96.5), 6);
    expect(barAt(take, onSlot(34))).toEqual({ bar: 1, of: 4 });
    expect(barAt(take, onSlot(48) - 1)).toEqual({ bar: 1, of: 4 });
    expect(barAt(take, onSlot(48) + 1)).toEqual({ bar: 2, of: 4 });
    expect(barAt(take, onSlot(96.4))).toEqual({ bar: 4, of: 4 });
    // What is tapped after the end does not count, and in the last half slot it belongs to the next bar.
    const full = syllables(take, [95, 96, 97, 98]);
    expect(full.syllables).toHaveLength(4);
    expect(takenFrom(full)!.taps).toEqual([34, 36, 95].map((s) => s * SLOT));
    const flow = flowFrom(takenFrom(full)!)!;
    expect(flow.syllables.map(({ slot }) => slot)).toEqual([2, 4, 63]);
    expect(flow.bars).toBe(4);
  });

  it('a syllable that comes a little early belongs to the bar it is meant for', () => {
    const early = [onSlot(32) - 60, onSlot(34)].reduce(tapSyllable, ready(4));
    expect(early.span).toEqual({ from: 8, to: 24 });
  });

  it('an upbeat before the first bar line is not one of the bars', () => {
    expect(syllables(ready(4), [44]).span).toEqual({ from: 8, to: 28 });
    expect(syllables(ready(4), [43]).span).toEqual({ from: 8, to: 24 });
    // Not more bars than there is room for, with the upbeat or without.
    for (const slot of [32, 47]) {
      const { from, to } = syllables(ready(null), [slot]).span!;
      expect((to - from) / 4).toBe(MOST_BARS);
    }
  });

  it('a slip long before the verse is forgotten', () => {
    const slip = syllables(ready(4), [36]);
    expect(syllables(slip, [67]).syllables).toHaveLength(2);
    const later = syllables(slip, [80, 82]);
    expect(later.syllables).toEqual([onSlot(80), onSlot(82)]);
    expect(later.span).toEqual({ from: 20, to: 36 });
    // A long rest after the second syllable is a rest.
    expect(syllables(syllables(ready(null), [36, 38]), [80]).syllables).toHaveLength(3);
  });

  it('without an end chosen it goes on until there has been silence for four bars', () => {
    const take = syllables(ready(null), [32, 34, 36]);
    expect(take.span!.to).toBe(8 + 4 * MOST_BARS);
    expect(endOf(take)).toBeCloseTo(onSlot(36) + 16 * BEAT, 6);
    expect(syllables(take, [36 + 63]).syllables).toHaveLength(4);
    expect(syllables(take, [36 + 65]).syllables).toHaveLength(3);
    expect(endOf(ready(4))).toBeNull();
    expect(barAt(ready(4), onSlot(40))).toBeNull();
    expect(takenFrom(ready(4))).toBeNull();
  });
});

describe('and the beat again, where it is needed', () => {
  /** Eight taps of a hand that drags a little: each comes a few milliseconds later than the one before. */
  const dragging = [-17, -16, -6, -8, 6, 5, 18, 18]
    .map((off, k) => onBeat(k) + off)
    .reduce(tapBeat, newTake(16));

  it('eight beats of a steady hand settle where a verse lies, and those of one that drags do not, until it taps the beat again', () => {
    const read = (take: Take) => flowFrom(takenFrom(take)!)!;
    /** Sixteen bars, from one bar on. */
    const verse = (bar: number) =>
      Array.from({ length: 16 * 16 }, (_, i) => bar * 16 + i).filter(
        (s) => ![1, 4, 7, 9].includes(s % 16),
      );
    const found = (take: Take) => read(take).syllables.map(({ slot }) => slot);
    const wanted = verse(0);
    const atOnce = syllables(ready(16), verse(2));
    expect(read(atOnce).doubts).toBeUndefined();
    expect(found(atOnce)).toEqual(wanted);
    const dragged = syllables(dragging, verse(2));
    expect(read(dragged).doubts).toMatchObject([{ by: 1 }]);
    const again = beats(dragged, 73, 4);
    expect(again.syllables).toEqual(dragged.syllables);
    expect(read(again).doubts).toBeUndefined();
    expect(found(again)).toEqual(wanted);
    expect(read(again).bpm).toBeCloseTo(100, 0);
    // The clock of what is kept begins with the first beat that was tapped.
    const kept = takenFrom(again)!;
    expect(kept.beat.first).toBe(0);
    expect(kept.strokes).toHaveLength(4);
    expect(Math.abs(kept.taps[0]! - 8 * BEAT)).toBeLessThan(40);
  });

  it('where a tap lies in its bars is known at once', () => {
    let take = ready(null);
    expect(slotAt(take, onSlot(40))).toBeNull();
    // Counted from the first line of the bar that the verse begins in, over many bars.
    for (let slot = 34; slot < 800; slot += slot % 5 === 0 ? 3 : 1) {
      take = syllables(take, [slot]);
      expect(slotAt(take, onSlot(slot))).toBeCloseTo(slot - 32, 1);
    }
    expect(slotAt(take, onSlot(1000))).toBeCloseTo(968, 1);
  });

  it('a beat that the app keeps itself is known, and cannot be tapped away', () => {
    const own = newTake(4, exactBeat(2000, 500));
    expect(own.isOwn).toBe(true);
    expect(tapBeat(own, 2100)).toBe(own);
    expect(momentOf(own.beat!, 6)).toBe(5000);
    for (const k of [0, 40, 130]) expect(errorAt(own.beat!, k)).toBeLessThan(1);
    // Before the first bar there can be an upbeat.
    const take = [1875, 2000, 2250].reduce(tapSyllable, own);
    expect(take.span).toEqual({ from: -4, to: 16 });

    expect(flowFrom(takenFrom(take)!)!.syllables.map(({ slot }) => slot)).toEqual([15, 16, 18]);
    // It has to survive being written into a file.
    expect(JSON.parse(JSON.stringify(takenFrom(take)))).toEqual(takenFrom(take));
  });
});
