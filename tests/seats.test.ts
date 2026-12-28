// How an orchestra plays: who is a group and who stands in front of it, where
// everybody sits, out of which recordings a note is put together, and the hall.

import { describe, expect, it } from 'vitest';
import kept from '../borrowed/instruments/notes.json';
import { hallOf } from '../src/audio/hall';
import { playersOf } from '../src/engine/score/players';
import { desksOf, strokesOf } from '../src/engine/score/seats';
import { cutsFor } from '../src/engine/score/strokes';

/** Each part lies where such players play. */
const lies = (name: string) => (/bass/i.test(name) ? 40 : /cell|horn/i.test(name) ? 52 : 70);
const named = (names: string[], title = '') =>
  playersOf(
    names.map((name) => ({ name })),
    names.map(lies),
    title,
  );

describe('who plays in an orchestra', () => {
  it('has groups of violins, and somebody in front of them where there are more than two parts', () => {
    expect(named(['Oboe', 'Horn', 'Violin I', 'Violin II', 'Viola', 'Cello'])).toEqual([
      ...['oboe', 'horn', 'violins', 'violins', 'viola', 'cello'],
    ]);
    const concerto = ['Violino principale', 'Violino I', 'Violino II', 'Viola', 'Contrabbasso'];
    expect(named(concerto).slice(0, 3)).toEqual(['violin', 'violins', 'violins']);
  });

  it('is not what a quartet is, nor anything else for a few', () => {
    expect(named(['Violin I', 'Violin II', 'Viola', 'Cello'])[0]).toBe('violin');
    const octet = ['Clarinet', 'Horn', 'Bassoon', 'Violin I', 'Violin II', 'Viola', 'Double Bass'];
    expect(named(octet)[3]).toBe('violins');
    expect(named(octet, 'Septet in E flat')[3]).toBe('violin');
  });
});

describe('where everybody sits', () => {
  it('has the first violins on the left and the second ones on the right, and two horns share a line', () => {
    const notes = [
      { at: 0, midi: 72, lane: 0 },
      { at: 0, midi: 67, lane: 1 },
      { at: 0, midi: 60, lane: 2 },
      { at: 1, midi: 60, lane: 2 },
      { at: 1, midi: 64, lane: 2 },
    ];
    const [first, second, alone, low, high] = desksOf(['violins', 'violins', 'horn'], notes);
    expect(first![0]!.pan).toBeLessThan(0);
    expect(second![0]!.pan).toBeCloseTo(-first![0]!.pan);
    // One note is for both of them, each a little softer. Of two notes each has one.
    expect(alone).toHaveLength(2);
    expect([low!.length, high!.length]).toEqual([1, 1]);
    expect(low![0]!.pan).not.toBe(high![0]!.pan);
    expect(alone![0]!.times).toBeLessThan(high![0]!.times);
  });

  it('has a harp at the edge, one that plays most of all in front, and plucked strings where the strings sit', () => {
    const cast = ['violins', 'violins', 'harp', 'harp'] as const;
    const often = (harps: number, others: number, of: readonly (typeof cast)[number][]) =>
      of.flatMap((who, lane) =>
        Array.from({ length: who === 'harp' ? harps : others }, (_, at) => ({
          at,
          midi: 60,
          lane,
        })),
      );
    const pans = (harps: number, others: number, of: readonly (typeof cast)[number][] = cast) => {
      const notes = often(harps, others, of);
      const desks = desksOf(of, notes);
      return of.flatMap((who, lane) =>
        who === 'harp' ? [desks[notes.findIndex((note) => note.lane === lane)]![0]!.pan] : [],
      );
    };
    expect(pans(2, 9)).toEqual([-0.5, -0.5]);
    const [right, left] = pans(9, 2);
    expect(right).toBe(left);
    expect(Math.abs(right!)).toBeLessThan(0.2);
    const four = pans(9, 9, [...cast, 'harp', 'harp']);
    expect(new Set(four).size).toBe(4);
    expect(Math.abs(four.reduce((sum, pan) => sum + pan, 0))).toBeLessThan(0.1);
  });
});

describe('a note of an orchestra', () => {
  const wanted = { key: 67, holds: 'bow' as const };
  const { violins, clarinet } = kept;

  it('is a stroke that was recorded short where it is short and alone, and the next one is another recording', () => {
    const quick = [0, 1].map((stroke) =>
      cutsFor(violins, { ...wanted, lasts: 0.1, rest: 1, stroke }),
    );
    for (const cuts of quick) {
      expect(cuts).toHaveLength(1);
      expect(violins.short.some(({ at }) => at === cuts[0]!.from)).toBe(true);
      // It speaks on the beat, and so is begun before it.
      expect(cuts[0]!.begins).toBeLessThan(0);
    }
    expect(quick[0]![0]!.from).not.toBe(quick[1]![0]!.from);
    // With another note right behind it a tone carries it on, or a quick run would be full of holes.
    expect(cutsFor(violins, { ...wanted, lasts: 0.1, stroke: 0 })).toHaveLength(2);
  });

  it('is held where it is long, under a stroke, and closes as its players closed it', () => {
    const [one, other] = [0, 1].map((stroke) =>
      cutsFor(violins, { ...wanted, holds: 'bows', lasts: 2, rest: 1, stroke }),
    );
    const [tone, end, stroke] = one!;
    expect(tone!.turn).toBeDefined();
    expect(tone!.from).toBeGreaterThan(tone!.turn![0] - 1e-9);
    expect(tone!.from).not.toBeCloseTo(other![0]!.from, 2);
    expect(violins.notes.some(({ ends }) => ends[0] === end!.from)).toBe(true);
    expect(end!.begins).toBe(tone!.until);
    expect(end!.begins).toBe(2);
    expect(violins.short.some(({ at }) => at === stroke!.from)).toBe(true);
    // A breath begins as its player began it.
    const [blown] = cutsFor(clarinet, { ...wanted, holds: 'breath', lasts: 2, stroke: 1 });
    expect(clarinet.notes.some(({ at }) => at === blown!.from)).toBe(true);
  });

  it('is taken up in its middle, without a stroke, where a piece goes on from there', () => {
    const cuts = cutsFor(violins, { ...wanted, lasts: 1, rest: 1, stroke: 0, already: 1.5 });
    expect(cuts).toHaveLength(2);
    expect(cuts[0]!.begins).toBe(0);
  });

  it('goes over into the next one under a slur, and makes way for a new stroke without a hole', () => {
    const its = { ...wanted, holds: 'bows' as const, lasts: 1, stroke: 0 };
    const [first] = cutsFor(violins, { ...its, goesOver: true });
    const [then, ...more] = cutsFor(violins, { ...its, isJoined: true, rest: 1 });
    // The one goes while the other comes, round the beat, and no stroke begins it.
    expect(first!.until! + first!.goesIn / 2).toBeCloseTo(1);
    expect(then!.begins + then!.comesIn / 2).toBeCloseTo(0);
    expect(more.some(({ from }) => violins.short.some(({ at }) => at === from))).toBe(false);
    // With a stroke of its own it gets lighter first, and is still heard when the next one begins.
    const [bowed] = cutsFor(violins, its);
    expect(bowed!.easesBy).toBeGreaterThan(0);
    expect(bowed!.until! + bowed!.goesIn).toBeGreaterThan(1);
  });

  it('knows how often its key was struck before in the same part', () => {
    const at = (second: number, midi: number, lane = 0) => ({ at: second, midi, lane });
    expect(strokesOf([at(0, 60), at(1, 62), at(3, 60), at(2, 60), at(2, 60, 1)])).toEqual([
      0, 0, 2, 1, 0,
    ]);
  });
});

it('a hall answers late, is as strong as the clap, and dies away, differently for each ear', () => {
  const rate = 16000;
  const [left, right] = hallOf(rate);
  const power = (x: Float32Array, from: number, to: number) =>
    x.subarray(from * rate, to * rate).reduce((sum, one) => sum + one * one, 0);
  expect((power(left, 0, 3) + power(right, 0, 3)) / 2).toBeCloseTo(1, 3);
  expect(power(left, 0, 0.015)).toBeLessThan(1e-4);
  expect(power(left, 1.5, 1.7) / power(left, 0.02, 0.22)).toBeLessThan(1e-5);
  // As strong in the one ear as in the other, and in neither the same: only of long waves they share some.
  expect(10 * Math.log10(power(left, 0, 3) / power(right, 0, 3))).toBeCloseTo(0, 0);
  const alike = left.reduce((sum, one, i) => sum + one * right[i]!, 0);
  expect(Math.abs(alike)).toBeLessThan(0.2);
});
