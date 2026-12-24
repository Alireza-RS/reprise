// What is said of a sung passage. Here the notes as they were judged are written
// down by hand, so that every rule can be tried right at its edge. How they are
// judged from sound is tested in sung.test.ts.

import { describe, expect, it } from 'vitest';
import { sungFindings, type FindingOptions } from '../src/engine/voice/findings';
import { middle } from '../src/engine/voice/line';
import type { Sung, SungNote, SungTarget } from '../src/engine/voice/sung';
import { passage } from './helpers/voice';

/** Eight notes on one breath, with three jumps: up a fifth, down a fourth, up a third. */
const TUNE = passage(
  [
    [50, 1],
    [52, 1],
    [59, 1],
    [57, 1],
    [52, 1],
    [50, 1],
    [53, 1],
    [52, 1],
  ],
  60,
);

/** The passage as judged. Of every note is told what was not as it should be. */
function judged(
  of: Record<number, Partial<SungNote>> = {},
  more: Partial<Sung> = {},
  targets: readonly SungTarget[] = TUNE,
): Sung {
  const notes = targets.map((target, i): SungNote => {
    const off = of[i]?.off === undefined ? 0 : of[i].off;
    return {
      outcome: off === null ? 'missing' : Math.abs(off) <= 50 ? 'right' : off < 0 ? 'low' : 'high',
      midi: off === null ? null : target.midi + off / 100,
      from: target.ms,
      to: target.ms + target.lengthMs,
      heard: off === null ? 0 : 1,
      start: null,
      settle: null,
      wobble: null,
      sag: null,
      late: null,
      gap: 0,
      ...of[i],
      off,
    };
  });
  const offs = notes.flatMap((n) => (n.off === null ? [] : [n.off]));
  return {
    notes,
    right: notes.filter((n) => n.outcome === 'right').length,
    total: targets.length,
    octaves: 0,
    moved: 0,
    overall: offs.length ? middle(offs) : null,
    drift: null,
    lag: 0,
    ...more,
  };
}

const every = (part: Partial<SungNote>) => Object.fromEntries(TUNE.map((_, i) => [i, part]));
const some = (list: readonly number[], part: Partial<SungNote>) =>
  Object.fromEntries(list.map((i) => [i, part]));
const said = (sung: Sung, options?: FindingOptions, targets = TUNE) =>
  sungFindings(sung, targets, options);
const kinds = (sung: Sung, options?: FindingOptions, targets = TUNE) =>
  said(sung, options, targets).map((f) => f.kind);

describe('what is said of a passage', () => {
  it('is nothing when there is nothing to say', () => {
    expect(said(judged())).toEqual([]);
    expect(sungFindings(judged({}, {}, []), [])).toEqual([]);
  });

  it('is that hardly anything was heard, when less than half was', () => {
    expect(said(judged(some([0, 1, 2, 3, 4], { off: null })))).toEqual([
      { kind: 'faint', heard: 3, of: 8 },
    ]);
    expect(kinds(judged(some([0, 1, 2, 3], { off: null })))).toEqual([]);
  });

  it('is that it lay low or high as a whole, when most notes did, and by a quarter of a semitone or more', () => {
    expect(said(judged(every({ off: -30 })))).toEqual([{ kind: 'all-off', cents: -30 }]);
    expect(said(judged(every({ off: 26 })))).toEqual([{ kind: 'all-off', cents: 26 }]);
    expect(kinds(judged(every({ off: -24 })))).toEqual([]);
    // Six of eight lie together, five do not make it.
    const apart = (n: number) => ({
      ...every({ off: -40 }),
      ...some([0, 1, 3].slice(0, n), { off: 30 }),
    });
    expect(kinds(judged(apart(2)))).toEqual(['all-off']);
    expect(kinds(judged(apart(3)))).toEqual([]);
    // In another key, or when it moved away little by little, that is the thing to say.
    expect(kinds(judged(every({ off: -40 }), { moved: -3 }))).toEqual(['other-key']);
    expect(said(judged(every({ off: -40 }), { drift: -50 }))).toEqual([
      { kind: 'drift', cents: -50 },
    ]);
    expect(kinds(judged({}, { drift: 44 }))).toEqual([]);
    expect(kinds(judged({}, { drift: 45 }))).toEqual(['drift']);
    // Two notes are too few to speak of a whole.
    const two = TUNE.slice(0, 2);
    expect(kinds(judged(some([0, 1], { off: -40 }), {}, two), {}, two)).toEqual([]);
    const three = TUNE.slice(0, 3);
    expect(kinds(judged(some([0, 1, 2], { off: -40 }), {}, three), {}, three)).toEqual(['all-off']);
  });

  it('is that the voice hardly moved, when the tune did', () => {
    const flat = TUNE.map((t) => (53 - t.midi) * 100);
    const sung = judged(Object.fromEntries(flat.map((off, i) => [i, { off }])));
    expect(said(sung)).toEqual([{ kind: 'level', sung: 0, asked: 9 }]);
    // Within three keys nobody can tell.
    const narrow = passage(
      [
        [50, 1],
        [52, 1],
        [50, 1],
        [52, 1],
        [50, 1],
      ],
      60,
    );
    const still = narrow.map((t) => (51 - t.midi) * 100);
    const low = judged(Object.fromEntries(still.map((off, i) => [i, { off }])), {}, narrow);
    expect(kinds(low, {}, narrow)).not.toContain('level');
  });
});

describe('jumps that miss', () => {
  // The jumps lead to the notes 2, 4 and 6: up, down and up.
  it('are named when half of them do, all the same way', () => {
    expect(said(judged({ 2: { off: -60 }, 4: { off: 70 } }))).toEqual([
      { kind: 'jumps', count: 2, of: 3, cents: 65, note: 4 },
    ]);
    expect(said(judged({ 2: { off: 80 }, 6: { off: 60 } }))).toEqual([
      { kind: 'jumps', count: 2, of: 3, cents: -70, note: 2 },
    ]);
    // One of three is a wrong note and no habit, however far out.
    expect(kinds(judged({ 2: { off: -95 } }))).toEqual([]);
    // One too short and one too wide are two slips.
    expect(kinds(judged({ 2: { off: -60 }, 6: { off: 60 } }))).toEqual([]);
  });

  it('are said of a single jump only when it misses by about a semitone', () => {
    const one = TUNE.slice(0, 4);
    expect(kinds(judged({ 2: { off: -80 } }, {}, one), {}, one)).toEqual([]);
    expect(said(judged({ 2: { off: -90 } }, {}, one), {}, one)).toEqual([
      { kind: 'jumps', count: 1, of: 1, cents: 90, note: 2 },
    ]);
  });

  it('are not blamed when the note before was the wrong one', () => {
    // Too high before each jump up and too low before the jump down: all of them come out short, and land right.
    const before = { 1: { off: 90 }, 3: { off: -90 }, 5: { off: 90 } };
    expect(kinds(judged(before))).toEqual([]);
    // A jump of the right width that began on a wrong note ends on one, and is right all the same.
    const carried = { ...some([1, 2], { off: -60 }), ...some([5, 6], { off: 60 }) };
    expect(kinds(judged(carried))).toEqual([]);
    // Also when all of it lies a little low, and the jumps land where the rest is.
    const low = Object.fromEntries(
      TUNE.map((_, i) => [
        i,
        { off: -20 + ((before as Record<number, { off: number }>)[i]?.off ?? 0) },
      ]),
    );
    expect(kinds(judged(low, { overall: -45 }))).not.toContain('jumps');
  });

  it('are the reason why high notes are low, and that is then not said twice', () => {
    const wide = passage(
      [
        [50, 1],
        [59, 1],
        [50, 1],
        [58, 1],
        [50, 1],
        [52, 1],
      ],
      60,
    );
    const low = judged({ 1: { off: -70 }, 3: { off: -70 } }, {}, wide);
    expect(kinds(low, {}, wide)).toEqual(['jumps']);
  });
});

describe('high notes that stay low', () => {
  const climb = passage(
    [
      [50, 1],
      [52, 1],
      [54, 1],
      [55, 1],
      [57, 1],
      [58, 1],
      [57, 1],
      [55, 1],
    ],
    60,
  );
  it('are named when there are two of them and the others are not', () => {
    // The highest is 58, and what is a semitone below it counts as high too.
    const high = some([4, 5, 6], { off: -50 });
    expect(said(judged(high, {}, climb), {}, climb)).toEqual([
      { kind: 'top-low', cents: -50, midi: 58 },
    ]);
    expect(kinds(judged(some([4, 5, 6], { off: -44 }), {}, climb), {}, climb)).toEqual([]);
    // What counts is how much lower they are than the others.
    const below = { ...some([0, 1, 2, 3, 7], { off: 20 }), ...some([4, 5, 6], { off: -30 }) };
    expect(said(judged(below, {}, climb), {}, climb)).toEqual([
      { kind: 'top-low', cents: -50, midi: 58 },
    ]);
    // One alone may be chance, and so may three notes in all.
    const once = climb.slice(0, 5);
    expect(kinds(judged({ 4: { off: -60 } }, {}, once), {}, once)).toEqual([]);
    const least = climb.slice(1, 7);
    expect(kinds(judged(some([3, 4, 5], { off: -50 }), {}, least), {}, least)).toEqual(['top-low']);
    const few = climb.slice(2, 7);
    expect(kinds(judged(some([2, 3, 4], { off: -50 }), {}, few), {}, few)).toEqual([]);
  });
});

describe('how notes begin, are held and end', () => {
  it('names slides when half of the notes that begin anew are slid into', () => {
    const slide = { start: -150, settle: 180 };
    const straight = { start: 10, settle: 20 };
    expect(said(judged({ ...some([0, 3], slide), ...some([5, 7], straight) }))).toEqual([
      { kind: 'slides', count: 2, of: 4, cents: -150 },
    ]);
    expect(kinds(judged({ ...some([0, 3], slide), ...some([4, 5, 7], straight) }))).toEqual([]);
    expect(kinds(judged({ 0: slide }))).toEqual([]);
    // From above it is one too. A quick one is not, nor a small one.
    expect(said(judged(some([0, 3], { start: 100, settle: 150 })))[0]).toMatchObject({
      cents: 100,
    });
    expect(kinds(judged(some([0, 3], { start: -150, settle: 90 })))).toEqual([]);
    expect(kinds(judged(some([0, 3], { start: -79, settle: 180 })))).toEqual([]);
    // It is measured from where the note then was, also where that is not the right one.
    expect(kinds(judged(some([0, 3], { off: -60, start: -120, settle: 180 })))).toEqual([]);
  });

  it('names a voice that strays, and then says nothing about the ends of its notes', () => {
    expect(said(judged(some([2, 5], { wobble: 34, sag: -60 })))).toEqual([
      { kind: 'unsteady', cents: 34 },
    ]);
    expect(kinds(judged({ 2: { wobble: 60 } }))).toEqual([]);
    expect(kinds(judged(some([2, 5], { wobble: 29 })))).toEqual([]);
  });

  it('names long notes that sink or rise at the end, when half of them do', () => {
    expect(said(judged({ 2: { sag: -40 }, 7: { sag: 5 } }))).toEqual([
      { kind: 'sags', count: 1, of: 2, cents: -40 },
    ]);
    expect(said(judged({ 2: { sag: 35 } }))).toEqual([
      { kind: 'sags', count: 1, of: 1, cents: 35 },
    ]);
    expect(kinds(judged({ 2: { sag: -40 }, 5: { sag: 0 }, 7: { sag: 5 } }))).toEqual([]);
    expect(kinds(judged({ 2: { sag: -29 } }))).toEqual([]);
  });

  it('names a passage that came late or early, by those notes whose beginning can be told', () => {
    const all = every({ late: 120 });
    expect(said(judged(all), { isTimed: true })).toEqual([{ kind: 'late', ms: 120 }]);
    expect(kinds(judged(every({ late: 109 })), { isTimed: true })).toEqual([]);
    expect(said(judged(every({ late: -130 })), { isTimed: true })).toEqual([
      { kind: 'late', ms: -130 },
    ]);
    // As long as nobody knows how late the microphone runs, only much is said.
    expect(kinds(judged(all))).toEqual([]);
    expect(kinds(judged(every({ late: 349 })))).toEqual([]);
    expect(kinds(judged(every({ late: 350 })))).toEqual(['late']);
    // Three beginnings are the fewest it takes, and a third of the notes.
    const few = (n: number) => some([0, 3, 5].slice(0, n), { late: 200 });
    expect(kinds(judged(few(3)), { isTimed: true })).toEqual(['late']);
    expect(kinds(judged(few(2)), { isTimed: true })).toEqual([]);
    const long = [...TUNE, ...TUNE.map((t) => ({ ...t, ms: t.ms + 8000 }))];
    expect(kinds(judged(few(3), {}, long), { isTimed: true }, long)).toEqual([]);
    // Where a wrong note began cannot be told well enough.
    const wrong = { ...some([0, 3], { late: 200 }), 5: { late: 200, off: -101 } };
    expect(kinds(judged(wrong), { isTimed: true })).toEqual([]);
    expect(kinds(judged({ ...wrong, 5: { late: 200, off: -99 } }), { isTimed: true })).toEqual([
      'late',
    ]);
  });

  it('names silences between notes that belong together', () => {
    // Seven of the eight follow on another. Three silences are more than a third of that, two are not.
    expect(said(judged(some([1, 3, 6], { gap: 160 })))).toEqual([
      { kind: 'gaps', count: 3, of: 7 },
    ]);
    expect(kinds(judged(some([1, 3], { gap: 300 })))).toEqual([]);
    expect(kinds(judged(some([1, 3, 6], { gap: 159 })))).toEqual([]);
    // After a rest on paper nothing is joined.
    const rests = passage(
      [
        [50, 1],
        [null, 1],
        [52, 1],
        [54, 1],
        [null, 1],
        [55, 1],
        [54, 1],
      ],
      60,
    );
    expect(said(judged(some([2, 4], { gap: 200 }), {}, rests), {}, rests)).toEqual([
      { kind: 'gaps', count: 2, of: 2 },
    ]);
    expect(kinds(judged({ 2: { gap: 200 } }, {}, rests), {}, rests)).toEqual([]);
  });
});

describe('several things at once', () => {
  const many = judged(
    {
      ...every({ late: 400, gap: 200 }),
      ...some([2, 5], { late: 400, gap: 200, sag: -60, start: -200, settle: 200 }),
    },
    { moved: 2 },
  );
  it('are said with the one first that explains the most, three at the most', () => {
    expect(kinds(many)).toEqual(['other-key', 'slides', 'sags']);
    expect(kinds(many, { most: 5 })).toEqual(['other-key', 'slides', 'sags', 'late', 'gaps']);
    expect(kinds(many, { most: 1 })).toEqual(['other-key']);
  });
});
