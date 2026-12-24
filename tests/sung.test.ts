// A passage as it was sung, against the notes it was meant to be: which notes
// were right, and the one thing behind those that were not. The singer is made
// up, so what went wrong is known beforehand.

import { describe, expect, it } from 'vitest';
import { dice } from '../src/engine/random';
import { rules, setRules } from '../src/engine/rules';
import { sungFindings, type SungFinding } from '../src/engine/voice/findings';
import { judgeSung, type SungTarget } from '../src/engine/voice/sung';
import { lineSungAs, passage, type Manner, type Singer } from './helpers/voice';

/** In steps and thirds, with long and short notes. */
const steps = passage(
  [
    [48, 1],
    [50, 1],
    [52, 2],
    [52, 1],
    [50, 1],
    [48, 2],
    [50, 1],
    [52, 1],
    [50, 2],
    [52, 2],
    [48, 2],
  ],
  88,
);
/** With jumps of a third to a fifth. */
const jumps = passage(
  [
    [50, 1],
    [55, 2],
    [57, 1],
    [59, 2],
    [55, 1],
    [57, 2],
    [53, 1],
    [55, 2],
    [50, 1],
    [55, 2],
    [57, 1],
    [59, 2],
    [62, 1],
  ],
  108,
);
const allRight = (targets: readonly SungTarget[]) => targets.map(() => 'right');
const outcomes = (sung: ReturnType<typeof judgeSung>) => sung.notes.map((n) => n.outcome);
const middleOf = (values: readonly number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
const sungBy = (targets: readonly SungTarget[], manner?: Manner, singer?: Singer) =>
  judgeSung(lineSungAs(targets, manner, singer), targets);
const kinds = (found: readonly SungFinding[]) => found.map((f) => f.kind);
/** What is said of a passage sung in some manner, with the microphone's lateness known. */
const saidOf = (targets: readonly SungTarget[], manner?: Manner, singer?: Singer) =>
  sungFindings(sungBy(targets, manner, singer), targets, { isTimed: true });

describe('a passage sung as written', () => {
  it.each([
    ['in steps', steps, {}, {}],
    ['with jumps', jumps, {}, {}],
    ['with a breathy voice', steps, {}, { breath: 0.4 }],
    ['on "oo"', jumps, { by: 12 }, { vowel: 'oo' }],
    ['on "ee"', steps, { by: 12 }, { vowel: 'ee' }],
    ['every note by itself', steps, { apart: () => 70 }, {}],
    ['a little late, as people are', steps, { late: 20, lateBy: (i: number) => (i % 3) * 30 }, {}],
  ] as const)('%s', (_, targets, manner, singer) => {
    const sung = sungBy(targets, manner, singer);
    expect(outcomes(sung)).toEqual(allRight(targets));
    expect([sung.right, sung.total]).toEqual([targets.length, targets.length]);
    for (const n of sung.notes) {
      expect(Math.abs(n.off!)).toBeLessThan(12);
      expect(n.heard).toBeGreaterThan(0.75);
    }
    expect(sung.moved).toBe(0);
    expect(Math.abs(sung.overall!)).toBeLessThan(5);
    expect(Math.abs(sung.drift!)).toBeLessThan(12);
    expect(sungFindings(sung, targets, { isTimed: true })).toEqual([]);
  });

  it('tells apart notes of the same height by the breath between them', () => {
    const same = passage(
      [
        [55, 1],
        [55, 1],
        [55, 1],
        [55, 0.5],
        [55, 0.5],
        [57, 2],
      ],
      90,
    );
    const apart = sungBy(same, { apart: () => 70, late: 20 });
    expect(outcomes(apart)).toEqual(allRight(same));
    for (const n of apart.notes) {
      expect(n.late).toBeGreaterThan(60);
      expect(n.late).toBeLessThan(125);
    }
    // Sung on without a break there is nothing to see where one ends, and nothing is claimed.
    const joined = sungBy(same);
    expect(outcomes(joined)).toEqual(allRight(same));
    expect(joined.notes.slice(1, 5).map((n) => n.late)).toEqual([null, null, null, null]);
  });

  it('leaves the rests to be rests', () => {
    const rests = passage(
      [
        [55, 1],
        [null, 1],
        [57, 1],
        [null, 1.5],
        [59, 0.5],
        [57, 1],
        [55, 2],
      ],
      90,
    );
    const sung = sungBy(rests);
    expect(outcomes(sung)).toEqual(allRight(rests));
    expect(sung.notes.map((n) => Math.round(n.gap / 200))).toEqual([0, 0, 0, 0, 0]);
    // A silence nobody wrote is one the singer made.
    const broken = sungBy(steps, { apart: (i) => (i === 4 ? 300 : 0) });
    expect(broken.notes[4]!.gap).toBeGreaterThan(250);
    expect(broken.notes[3]!.gap + broken.notes[5]!.gap).toBeLessThan(80);
  });

  it('is cut where the notes change, to within a few hundredths of a second, in any octave', () => {
    for (const [name, targets] of Object.entries({ steps, jumps }))
      for (const by of [0, -12, 12]) {
        const roll = dice(targets.length * 100 + by);
        const lates = targets.map(() => (roll() - 0.5) * 120);
        const sung = sungBy(targets, { by, late: 40, lateBy: (i) => lates[i]! });
        // The made-up singer glides for 90 ms from each note to the next, and halfway through one passes into the other.
        const off = sung.notes.flatMap((n, i) =>
          n.late === null ? [] : [n.late - 40 - lates[i]! - (i > 0 ? 45 : 0)],
        );
        const where = `${name} by ${by}`;
        expect(off.length, where).toBeGreaterThanOrEqual(targets.length - 1);
        expect(Math.abs(middleOf(off)), where).toBeLessThan(15);
        for (const ms of off) expect(Math.abs(ms), where).toBeLessThan(60);
      }
  });

  it('is judged by itself, whatever is sung before it and after it', () => {
    const line = lineSungAs(steps);
    const end = steps.at(-1)!.ms + steps.at(-1)!.lengthMs;
    const hum = (from: number, to: number, midi: number) =>
      Array.from({ length: Math.floor((to - from) / 10) }, (_, i) => ({
        ms: from + i * 10,
        midi,
        level: 0.1,
      }));
    const sung = judgeSung(
      [...hum(-6000, -900, 57), ...line, ...hum(end + 900, end + 6000, 41)],
      steps,
    );
    expect(outcomes(sung)).toEqual(allRight(steps));
    expect(sung.lag).toBe(judgeSung(line, steps).lag);
    expect(sung.notes[0]!.from).toBeGreaterThan(-60);
    expect(sung.notes.at(-1)!.to).toBeLessThan(end + 60);
  });

  it('begins a note where the voice is back, when a breath has cost it more than half a beat', () => {
    const quick = passage(
      [
        [55, 1],
        [57, 1],
        [59, 1],
        [57, 1],
        [55, 1],
        [57, 1],
      ],
      130,
    );
    const { notes } = sungBy(quick, { apart: (i) => (i === 3 ? 240 : 0) });
    expect(notes[3]!.gap).toBeGreaterThan(200);
    expect(notes[3]!.late).toBeGreaterThan(200);
    expect(notes[3]!.late).toBeLessThan(280);
    expect(notes[2]!.to).toBeLessThan(quick[3]!.ms + 40);
    expect(notes.map((n) => n.outcome)).toEqual(allRight(quick));
  });

  it('says where the voice came in, and how long it took to settle', () => {
    const rests = passage(
      [
        [55, 2],
        [null, 1],
        [57, 2],
        [null, 1],
        [59, 2],
      ],
      90,
    );
    const slid = sungBy(rests, { from: -220, slide: 0.3 });
    expect(outcomes(slid)).toEqual(allRight(rests));
    for (const n of slid.notes) {
      expect(n.start).toBeLessThan(-180);
      expect(n.settle).toBeGreaterThan(150);
      expect(n.settle).toBeLessThan(330);
    }
    for (const n of sungBy(rests).notes) {
      expect(Math.abs(n.start!)).toBeLessThan(15);
      expect(n.settle).toBeLessThan(40);
    }
    // A wrong note is slid into as well: it settles where it is, and not where it should be.
    const [, wrong] = sungBy(rests, {
      from: -220,
      slide: 0.3,
      off: (i) => (i === 1 ? 150 : 0),
    }).notes;
    expect(wrong!.outcome).toBe('high');
    expect(wrong!.settle).toBeGreaterThan(150);
    expect(wrong!.settle).toBeLessThan(330);
  });

  it('is the same tune an octave higher or lower', () => {
    for (const by of [-12, 12, 24]) {
      const sung = sungBy(by === -12 ? jumps : steps, { by });
      expect([sung.octaves, sung.moved, sung.right], `${by}`).toEqual([by / 12, 0, sung.total]);
    }
  });
});

describe('what went wrong in a passage', () => {
  it('finds the one wrong note, and how far off it was', () => {
    for (const [at, off] of [
      [4, 200],
      [2, -100],
      [8, 70],
      [0, -200],
      [10, 150],
    ] as const) {
      const sung = sungBy(steps, { off: (i) => (i === at ? off : 0) });
      expect(
        outcomes(sung)
          .map((o, i) => (o === 'right' ? '' : `${i} ${o}`))
          .join(''),
        `${at} by ${off}`,
      ).toBe(`${at} ${off < 0 ? 'low' : 'high'}`);
      expect(Math.abs(sung.notes[at]!.off! - off)).toBeLessThan(15);
    }
  });

  it('says which notes were not sung', () => {
    const sung = sungBy(steps, { without: [2, 6] });
    expect(outcomes(sung).flatMap((o, i) => (o === 'missing' ? [i] : []))).toEqual([2, 6]);
    expect(sung.notes[2]).toMatchObject({ off: null, late: null, start: null, wobble: null });
    expect(sung.right).toBe(9);
    expect(judgeSung([], steps)).toMatchObject({ right: 0, total: 11, overall: null, drift: null });
    expect(judgeSung([], [])).toMatchObject({ right: 0, total: 0 });
    expect(saidOf(steps, { without: [1, 2, 3, 4, 5, 6, 7, 8] })).toEqual([
      { kind: 'faint', heard: 3, of: 11 },
    ]);
  });

  it('takes a note that was hardly begun for one that was not sung', () => {
    const long = passage(
      [
        [55, 3],
        [57, 3],
        [59, 3],
      ],
      90,
    );
    /** Each note is sung for some share of its length. */
    const sungFor = (...shares: number[]) =>
      judgeSung(
        long.flatMap((t, i) =>
          Array.from({ length: Math.round((t.lengthMs * shares[i]!) / 10) }, (_, k) => ({
            ms: t.ms + k * 10,
            midi: t.midi,
            level: 0.1,
          })),
        ),
        long,
      );
    const part = sungFor(0.9, 0.2, 0.5);
    expect(outcomes(part)).toEqual(['right', 'missing', 'right']);
    expect(part.notes.map((n) => Math.round(n.heard * 10))).toEqual([9, 2, 5]);
    // Of a very quick note there has to be enough to hear a pitch in.
    const quick: SungTarget[] = [{ ms: 0, lengthMs: 150, midi: 55 }];
    const line = (count: number) =>
      Array.from({ length: count }, (_, k) => ({ ms: k * 10, midi: 55, level: 0.1 }));
    expect(outcomes(judgeSung(line(6), quick))).toEqual(['missing']);
    expect(outcomes(judgeSung(line(9), quick))).toEqual(['right']);
  });

  it('knows another key from wrong notes', () => {
    for (const by of [-5, -3, -2, 2, 4, 5]) {
      const sung = sungBy(jumps, { by });
      expect([sung.moved, sung.octaves, sung.right], `${by}`).toEqual([by, 0, 13]);
      expect(saidOf(jumps, { by })).toEqual([{ kind: 'other-key', semitones: by }]);
    }
    // Three semitones below the octave above.
    expect(sungBy(jumps, { by: 9 })).toMatchObject({ moved: -3, octaves: 1, right: 13 });
    // A single wrong note in another key is still one.
    const both = sungBy(jumps, { by: -3, off: (i) => (i === 6 ? 200 : 0) });
    expect([both.moved, both.right, both.notes[6]!.outcome]).toEqual([-3, 12, 'high']);
    // Four notes of eleven that are off by as much, among others that are off by something else, make no key.
    const muddle = [-300, -300, -300, -300, 150, -150, 250, -120, 400, 120, -200];
    expect(sungBy(steps, { off: (i) => muddle[i]! })).toMatchObject({ moved: 0, right: 0 });
    // Three notes are enough to know a tune by, when all of them are there.
    const three = jumps.slice(0, 3);
    expect(sungBy(three, { by: -3 })).toMatchObject({ moved: -3, right: 3 });
    // Two notes are no tune: nobody can say in which key they are.
    const two = steps.slice(0, 2);
    expect(sungBy(two, { by: -3 })).toMatchObject({ moved: 0, right: 0 });
  });

  it('says when all of it lay low or high, and when it moved away little by little', () => {
    const [low] = saidOf(steps, { off: () => -38 }) as [Extract<SungFinding, { kind: 'all-off' }>];
    expect(low.kind).toBe('all-off');
    expect(low.cents).toBeCloseTo(-38, -1);
    expect(kinds(saidOf(steps, { off: () => 60 }))).toEqual(['all-off']);
    const [sunk] = saidOf(steps, { off: (i) => -i * 9 }) as [
      Extract<SungFinding, { kind: 'drift' }>,
    ];
    expect(sunk.kind).toBe('drift');
    expect(sunk.cents).toBeCloseTo(-90, -1);
    expect(kinds(saidOf(steps, { off: (i) => -i * 9 }))).toEqual(['drift']);
    // One wrong note does not make a drift.
    expect(saidOf(steps, { off: (i) => (i === 9 ? -200 : 0) })).toEqual([]);
  });

  it('sees jumps that come out too short, or too wide', () => {
    const isJump = (i: number) => i > 0 && Math.abs(jumps[i]!.midi - jumps[i - 1]!.midi) >= 3;
    const up = (i: number) => Math.sign(jumps[i]!.midi - (jumps[i - 1]?.midi ?? jumps[i]!.midi));
    const [short] = saidOf(jumps, { off: (i) => (isJump(i) ? -90 * up(i) : 0) });
    expect(short).toMatchObject({ kind: 'jumps' });
    expect((short as Extract<SungFinding, { kind: 'jumps' }>).cents).toBeGreaterThan(75);
    const [wide] = saidOf(jumps, { off: (i) => (isJump(i) ? 90 * up(i) : 0) });
    expect((wide as Extract<SungFinding, { kind: 'jumps' }>).cents).toBeLessThan(-75);
  });

  it('sees the voice stay about where it was while the tune goes up and down', () => {
    expect(saidOf(jumps, { off: (i) => (56 - jumps[i]!.midi) * 100 })).toEqual([
      { kind: 'level', sung: expect.any(Number) as number, asked: 12 },
    ]);
  });

  it('sees notes that are slid into, that sink, that shake, that are cut off', () => {
    const slid = saidOf(steps, { from: -220, apart: () => 60 });
    expect(slid[0]).toMatchObject({ kind: 'slides', of: expect.any(Number) as number });
    expect((slid[0] as Extract<SungFinding, { kind: 'slides' }>).cents).toBeLessThan(-150);
    expect(kinds(saidOf(steps, { sag: -70 }))).toEqual(['sags']);
    expect(saidOf(steps, { sag: -70 })[0]).toMatchObject({ count: 5, of: 6 });
    expect(kinds(saidOf(steps, {}, { stray: 110 }))).toContain('unsteady');
    expect(kinds(saidOf(steps, { apart: () => 220 }))).toContain('gaps');
    // A trained voice wavers on purpose, and between words the mouth closes for a moment.
    expect(saidOf(steps, { apart: () => 80 })).toEqual([]);
  });

  it('says that it was late only when that can be known, or cannot be missed', () => {
    const late = (ms: number, isTimed: boolean) =>
      kinds(sungFindings(sungBy(steps, { late: ms }), steps, { isTimed }));
    expect(late(140, true)).toEqual(['late']);
    expect(late(140, false)).toEqual([]);
    expect(late(20, true)).toEqual([]);
    // A whole beat late is late whatever the microphone does, and still the same tune.
    for (const ms of [682, -500]) {
      const sung = sungBy(jumps, { late: ms });
      expect(sung.right, `${ms}`).toBe(13);
      expect(Math.abs(sung.lag - ms), `${ms}`).toBeLessThan(80);
      expect(kinds(sungFindings(sung, jumps, { isTimed: false })), `${ms}`).toEqual(['late']);
    }
  });

  it('says the thing that explains most first, and never more than three', () => {
    const many = saidOf(
      jumps,
      { by: -3, from: -250, apart: () => 200, sag: -90, late: 150 },
      { stray: 10 },
    );
    expect(many).toHaveLength(3);
    expect(many[0]!.kind).toBe('other-key');
    expect(
      sungFindings(sungBy(jumps, { by: -3, from: -250, apart: () => 200 }), jumps, { most: 1 }),
    ).toHaveLength(1);
  });

  it('marks as strictly as the learner has chosen', () => {
    const line = lineSungAs(steps, { off: () => 35 });
    expect(judgeSung(line, steps).right).toBe(11);
    setRules({ onNoteWithin: 25 });
    expect(rules().onNoteWithin).toBe(25);
    expect(judgeSung(line, steps).right).toBe(0);
    setRules();
    expect(judgeSung(line, steps).right).toBe(11);
  });

  it('reads any tune, sung well or badly, for what it was', () => {
    // Tunes and singers by chance. What each note was sung at is known; the reading has to agree.
    let notes = 0;
    let slips = 0;
    for (let seed = 1; seed <= 30; seed += 1) {
      const roll = dice(seed * 77);
      const pick = <T>(from: readonly T[]) => from[Math.floor(roll() * from.length)]!;
      let midi = 50 + Math.floor(roll() * 12);
      const tune = passage(
        Array.from({ length: 8 + Math.floor(roll() * 8) }, () => {
          midi += pick([-5, -3, -2, -2, -1, 0, 1, 2, 2, 3, 4]);
          midi = Math.max(46, Math.min(70, midi));
          return [midi, pick([0.5, 1, 1, 1, 2, 3])] as const;
        }),
        70 + Math.floor(roll() * 50),
      );
      const offs = tune.map(() =>
        roll() < 0.2 ? pick([-200, -120, 90, 130, 300]) : (roll() - 0.5) * 50,
      );
      const lates = tune.map(() => (roll() - 0.4) * 60);
      const sung = sungBy(
        tune,
        { off: (i) => offs[i]!, late: roll() * 80, lateBy: (i) => lates[i]! },
        {
          seed,
          breath: 0.1 + roll() * 0.25,
          stray: 5 + roll() * 10,
          vowel: pick(['ah', 'ee', 'oo']),
        },
      );
      sung.notes.forEach((n, i) => {
        notes += 1;
        const truth = Math.abs(offs[i]!) <= 50 ? 'right' : offs[i]! < 0 ? 'low' : 'high';
        if (n.outcome !== truth || Math.abs(n.off! - offs[i]!) > 25) slips += 1;
      });
    }
    expect(notes).toBeGreaterThan(300);
    expect(slips / notes).toBeLessThan(0.01);
  });
});
