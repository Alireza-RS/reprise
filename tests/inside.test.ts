import { beforeAll, describe, expect, it } from 'vitest';
import { attemptsOf } from '../src/drills/attempts';
import type { DrillResult } from '../src/drills/types';
import { createScheduler, learnerDay, type Scheduler } from '../src/engine/schedule/scheduler';
import { lookInside, type PassageNote } from '../src/engine/session/inside';
import { Catalog, partOf } from '../src/engine/skills/catalog';
import { Learner, shownBy } from '../src/engine/skills/learner';
import type { AttemptData } from '../src/engine/skills/types';
import { builtInSongs } from '../src/engine/songs/library';
import type { EventRecord } from '../src/store/db';

// Which notes of a passage went wrong, what the record is told about it, and
// what the learner model keeps of that: the ground on which the search for
// the reason behind a mistake stands.

let scheduler: Scheduler;
beforeAll(async () => {
  scheduler = await createScheduler();
});
const catalog = new Catalog(builtInSongs());
const PASSAGE = 'song.five-finger-walk.notes.1-4';
const DAY = 86_400_000;
const T0 = new Date(2026, 11, 1, 10).getTime();

const note = (midi: number, bar = 1): PassageNote => ({ midi, bar, skill: `keys.treble.${midi}` });

let n = 0;
const event = (type: string, t: number, data: object): EventRecord => ({
  id: `e${(n += 1)}`,
  deviceId: 'test',
  t,
  type,
  data: { day: learnerDay(new Date(t)), ...data },
});
const learnerOf = (events: EventRecord[]) =>
  new Learner(scheduler, (id) => catalog.bkt(id)).replay(events);
const attempt = (skill: string, day: number, correct = true, more: Partial<AttemptData> = {}) =>
  event('attempt', T0 + day * DAY + (n += 1), {
    skill,
    correct,
    grade: correct ? 3 : 1,
    drill: catalog.get(skill)?.drill ?? 'x',
    ...more,
  });

describe('looking inside a passage', () => {
  it('sorts what went wrong by note, with every key that was pressed for it', () => {
    const notes = [64, 67, 64, 60, 64, 64].map((midi, i) => note(midi, 1 + Math.floor(i / 2)));
    const { inside, bars } = lookInside(notes, [
      { index: 0, got: 65 },
      { index: 2, got: 62 },
      { index: 4, got: 65 },
      { index: 3, got: 59 },
    ]);
    expect(inside).toEqual([
      { skill: 'keys.treble.64', of: 4, missed: 3, got: [65, 62, 65] },
      { skill: 'keys.treble.67', of: 1, missed: 0 },
      { skill: 'keys.treble.60', of: 1, missed: 1, got: [59] },
    ]);
    // The bar of every note that went wrong, in the order of the notes.
    expect(bars).toEqual([1, 2, 2, 3]);
  });

  it('counts the first key that was pressed for a note, and not the search after it', () => {
    const { inside, bars } = lookInside(
      [note(64), note(65)],
      [
        { index: 1, got: 67 },
        { index: 1, got: 64 },
        { index: 1, got: 64 },
      ],
    );
    expect(inside[1]).toEqual({ skill: 'keys.treble.65', of: 1, missed: 1, got: [67] });
    expect(bars).toEqual([1]);
  });

  it('says nothing about a key when nothing was pressed in time', () => {
    const { inside, moves, bars } = lookInside(
      [note(60), note(62), note(62)],
      [
        { index: 1, got: null },
        { index: 2, got: 64 },
      ],
    );
    // The one that was left out counts neither as right nor as wrong for the note.
    expect(inside).toEqual([
      { skill: 'keys.treble.60', of: 1, missed: 0 },
      { skill: 'keys.treble.62', of: 1, missed: 1, got: [64] },
    ]);
    // For the way to it, and for the bar, it does.
    expect(moves.step).toEqual([1, 1]);
    expect(bars).toEqual([1, 1]);
  });

  it('tells a step from a jump, and leaves out what is neither', () => {
    // Up: 1 and 2 semitones are steps, 3 and 4 lie under the hand, from 5 on it has to move.
    const ways = [1, 2, 3, 4, 5, 12, 0];
    for (const way of ways)
      for (const sign of [1, -1]) {
        const { moves } = lookInside([note(66), note(66 + sign * way)], [{ index: 1, got: 50 }]);
        const is = way === 0 ? 'none' : way <= 2 ? 'step' : way < 5 ? 'none' : 'jump';
        expect(moves, `${sign * way}`).toEqual({
          step: is === 'step' ? [1, 1] : [0, 0],
          jump: is === 'jump' ? [1, 1] : [0, 0],
        });
      }
    // The first note has nothing before it.
    expect(lookInside([note(60)], [{ index: 0, got: 62 }]).moves).toEqual({
      step: [0, 0],
      jump: [0, 0],
    });
  });

  it('has nothing to say about a passage without notes', () => {
    expect(lookInside([], [])).toEqual({
      inside: [],
      moves: { step: [0, 0], jump: [0, 0] },
      bars: [],
    });
  });
});

describe('what the record is told', () => {
  const def = catalog.get(PASSAGE)!;
  const result: DrillResult = { correct: false, grade: 1, ms: 1234.6 };

  it('is the try, and only what there is to say about it', () => {
    expect(attemptsOf(def, result)).toEqual([
      { skill: PASSAGE, correct: false, grade: 1, drill: 'wait-chunk', ms: 1235 },
    ]);
  });

  it('is everything the exercise found out', () => {
    const detail = lookInside([note(60), note(62)], [{ index: 1, got: 64 }]);
    const [first] = attemptsOf(
      def,
      {
        ...result,
        source: 'midi',
        expected: 'D4',
        got: 'E4',
        wrong: 1,
        total: 2,
        level: 80,
        cents: 0,
        item: 0,
        seen: [],
        ...detail,
      },
      { session: 's1', practice: true, part: [3, 3] },
    );
    expect(first).toEqual({
      skill: PASSAGE,
      correct: false,
      grade: 1,
      drill: 'wait-chunk',
      ms: 1235,
      session: 's1',
      source: 'midi',
      expected: 'D4',
      got: 'E4',
      wrong: 1,
      total: 2,
      cents: 0,
      level: 80,
      item: 0,
      practice: true,
      part: [3, 3],
      seen: [],
      ...detail,
    });
  });

  it('holds the skills that showed on the way as tries that do not move the schedule', () => {
    const also: DrillResult['also'] = [
      { skill: 'keys.treble.62', correct: false, expected: 'D4', got: 'E4' },
      { skill: 'rhythm.rest', correct: true },
    ];
    const [, ...others] = attemptsOf(def, { ...result, also }, { session: 's1' });
    expect(others).toEqual([
      {
        skill: 'keys.treble.62',
        correct: false,
        grade: 1,
        drill: 'inside:wait-chunk',
        session: 's1',
        practice: true,
        expected: 'D4',
        got: 'E4',
      },
      {
        skill: 'rhythm.rest',
        correct: true,
        grade: 3,
        drill: 'inside:wait-chunk',
        session: 's1',
        practice: true,
      },
    ]);
  });
});

describe('one bar of a passage by itself', () => {
  it('is the same exercise with fewer bars, and says so', () => {
    for (const id of [PASSAGE, PASSAGE.replace('notes', 'time')]) {
      const whole = catalog.get(id)!;
      const part = partOf(whole, [3, 3]);
      expect(part.params).toMatchObject({ fromBar: 3, toBar: 3, songId: 'five-finger-walk' });
      expect(part.short).toBe('bar 3');
      expect(part.title).toBe(whole.title.replace('bars 1 to 4', 'bar 3'));
      expect(part.title).not.toBe(whole.title);
      expect({ ...part, params: 0, short: 0, title: 0 }).toEqual({
        ...whole,
        params: 0,
        short: 0,
        title: 0,
      });
      expect(whole.params).toMatchObject({ fromBar: 1, toBar: 4 });
    }
  });

  it('is practice like any other, and no proof of the whole', () => {
    const before = learnerOf([attempt(PASSAGE, 0, false)]);
    const inside = [{ skill: 'keys.treble.62', of: 2, missed: 0 }];
    const after = learnerOf([
      attempt(PASSAGE, 0, false),
      attempt(PASSAGE, 0, true, { part: [3, 3], practice: true, inside, seen: [] }),
    ]);
    expect(after.get(PASSAGE)).toMatchObject({ attempts: 1, right: 0, missesInARow: 1 });
    expect(after.pKnow(PASSAGE)).toBe(before.pKnow(PASSAGE));
    expect([...after.days.values()]).toMatchObject([{ tries: 2, right: 1, fresh: 1 }]);
    // What it shows about its notes is kept.
    expect(after.answers).toMatchObject([{ skill: 'keys.treble.62', got: null, times: 2 }]);
    expect(after.passes).toHaveLength(1);
  });
});

describe('what the learner model keeps of single notes', () => {
  it('is what was asked and what was given: letters for reading, keys for finding', () => {
    const { answers } = learnerOf([
      attempt('reading.treble.64', 0, false, { expected: 'E', got: 'G' }),
      attempt('reading.bass.43', 0),
      attempt('keys.treble.62', 0, false, { expected: 'D4', got: 'E♭4' }),
      attempt('keys.treble.70-B', 0, false, { expected: 'B♭4', got: 'B4' }),
      attempt('keys.treble.62', 0),
    ]);
    expect(answers.map(({ skill, want, got }) => [skill, want, got])).toEqual([
      ['reading.treble.64', 2, 4],
      ['reading.bass.43', 4, null],
      ['keys.treble.62', 62, 63],
      ['keys.treble.70-B', 70, 71],
      ['keys.treble.62', 62, null],
    ]);
  });

  it('is nothing where a miss does not say what was given, or gives what was asked for', () => {
    const { answers } = learnerOf([
      attempt('reading.treble.64', 0, false),
      attempt('reading.treble.64', 0, false, { got: '?' }),
      attempt('reading.treble.64', 0, false, { got: 'E5' }),
      attempt('rhythm.pulse', 0, false, { got: 'E4' }),
    ]);
    expect(answers).toEqual([]);
  });

  it('comes from inside a passage as well, once for each note', () => {
    const detail = lookInside(
      [note(60), note(62), note(62), note(62)],
      [
        { index: 1, got: 64 },
        { index: 2, got: 64 },
      ],
    );
    const [itself, ...also] = attemptsOf(catalog.get(PASSAGE)!, {
      correct: false,
      grade: 1,
      ms: 1,
      seen: ['ahead'],
      also: [{ skill: 'keys.treble.62', correct: false, expected: 'D4', got: 'E4' }],
      ...detail,
    });
    const model = learnerOf(
      [itself!, ...also].map((data, i) => event('attempt', T0 + i, { ...data })),
    );
    // Not a third time from the try that goes with it, though that one is a miss of the note.
    expect(model.answers.map(({ skill, got, times }) => [skill, got, times])).toEqual([
      ['keys.treble.60', null, 1],
      ['keys.treble.62', 64, 2],
      ['keys.treble.62', null, 1],
    ]);
    expect(model.get('keys.treble.62')).toMatchObject({ attempts: 1, missesInARow: 1 });
    expect(model.passes).toEqual([
      {
        t: T0,
        skill: PASSAGE,
        drill: 'wait-chunk',
        correct: false,
        missed: ['keys.treble.62'],
        moves: detail.moves,
        bars: [1, 1],
        seen: ['ahead'],
      },
    ]);
  });

  it('tells apart the keys that were pressed for one note, and how often each was', () => {
    const inside = [{ skill: 'keys.treble.62', of: 5, missed: 4, got: [64, 71, 64, 64] }];
    const { answers } = learnerOf([attempt(PASSAGE, 0, false, { inside })]);
    expect(answers.map(({ got, times }) => [got, times])).toEqual([
      [64, 3],
      [71, 1],
      [null, 1],
    ]);
    // An entry that is damaged says nothing, and stops nothing.
    const damaged = [{ skill: 'keys.treble.62', of: 1, missed: 1, got: 64 as unknown as number[] }];
    expect(learnerOf([attempt(PASSAGE, 0, false, { inside: damaged })]).answers).toEqual([]);
  });

  it('comes from tries that say it only beside the passage, as older versions of the app wrote them', () => {
    const { answers } = learnerOf([
      attempt(PASSAGE, 0, false),
      attempt('keys.treble.62', 0, false, {
        drill: 'inside:wait-chunk',
        got: 'E4',
        practice: true,
      }),
    ]);
    expect(answers).toMatchObject([{ skill: 'keys.treble.62', want: 62, got: 64, times: 1 }]);
  });

  it('is limited to the latest, and begins afresh with every replay', () => {
    const many = Array.from({ length: 450 }, (_, i) => attempt('keys.treble.62', i / 100));
    const passes = Array.from({ length: 70 }, (_, i) =>
      attempt(PASSAGE, 5 + i / 100, true, { seen: [], inside: [] }),
    );
    const model = learnerOf([...many, ...passes]);
    expect(model.answers).toHaveLength(400);
    expect(model.answers.at(-1)!.t).toBe(many.at(-1)!.t);
    expect(model.passes).toHaveLength(60);
    expect(model.passes.at(-1)!.t).toBe(passes.at(-1)!.t);
    expect(model.get('keys.treble.62')!.trail).toHaveLength(40);
    model.replay([]);
    expect([model.answers, model.passes, model.gaps]).toEqual([[], [], []]);
  });

  it('is the way the belief has taken, try by try', () => {
    const model = learnerOf([attempt('keys.treble.62', 0), attempt('keys.treble.62', 1, false)]);
    const { trail, pKnow } = model.get('keys.treble.62')!;
    expect(trail.map((x) => x.right)).toEqual([true, false]);
    expect(trail[0]!.belief).toBeGreaterThan(trail[1]!.belief);
    expect(trail[1]!.belief).toBe(pKnow);
  });
});

describe('a gap in the record', () => {
  const D = 'keys.treble.62';
  const gap = (day: number, more: object = {}) =>
    event('gap', T0 + day * DAY + (n += 1), { skill: D, root: D, ...more });
  const later = (day: number) => new Date(T0 + day * DAY);
  const open = (events: EventRecord[], day: number) =>
    learnerOf(events).openGaps(later(day)).length;

  it('is closed after it has held on two later days', () => {
    const start = [attempt(D, 0, false), gap(0)];
    expect(open(start, 0), 'not on its own day').toBe(0);
    expect(open(start, 1)).toBe(1);
    expect(open([...start, attempt(D, 0)], 1), 'its own day does not count').toBe(1);
    expect(open([...start, attempt(D, 1)], 2)).toBe(1);
    expect(open([...start, attempt(D, 1), attempt(D, 1)], 2), 'twice on one day').toBe(1);
    expect(open([...start, attempt(D, 1), attempt(D, 4)], 5)).toBe(0);
    const model = learnerOf([...start, attempt(D, 1), attempt(D, 4)]);
    expect(model.gaps[0]).toMatchObject({ held: ['2026-12-02', '2026-12-05'] });
    expect(model.gaps[0]!.closedAt).toBeGreaterThan(T0 + 4 * DAY);
  });

  it('begins again when it goes wrong once more, and a second try that day does not mend it', () => {
    const start = [attempt(D, 0, false), gap(0), attempt(D, 1)];
    expect(open([...start, attempt(D, 2, false), attempt(D, 3)], 4)).toBe(1);
    expect(open([...start, attempt(D, 2, false), attempt(D, 2), attempt(D, 3)], 4)).toBe(1);
    expect(open([...start, attempt(D, 2, false), attempt(D, 3), attempt(D, 4)], 5)).toBe(0);
    // Once it is closed, a miss is a new matter.
    const closed = [...start, attempt(D, 2), attempt(D, 3, false)];
    expect(open(closed, 4)).toBe(0);
  });

  it('is shown by what it was found on', () => {
    expect(shownBy({ day: '', skill: PASSAGE, root: D })).toEqual([D, PASSAGE]);
    const on = ['reading.bass.43', 'reading.bass.48'];
    const rule = { rule: 'bass-as-treble', root: 'theory.staff', skill: on[0]!, on };
    expect(shownBy({ day: '', ...rule })).toEqual(on);
    const start = [attempt(on[0]!, 0, false), gap(0, rule)];
    // Any of the notes it showed on will do, another one will not.
    expect(open([...start, attempt(on[1]!, 1), attempt(on[0]!, 2)], 3)).toBe(0);
    expect(open([...start, attempt('reading.bass.45', 1), attempt(on[0]!, 2)], 3)).toBe(1);
    // Right after the explanation says nothing, even where it is that note's first try of the day.
    const atOnce = [...start, attempt(on[1]!, 0), attempt(on[0]!, 1)];
    expect(open(atOnce, 2)).toBe(1);
    expect(learnerOf(atOnce).gaps[0]!.held).toEqual(['2026-12-02']);
  });

  it('is left out where the entry is damaged', () => {
    const { gaps } = learnerOf([
      event('gap', T0, { skill: D }),
      event('gap', T0, { root: D }),
      { ...event('gap', T0, {}), data: null as unknown as Record<string, unknown> },
    ]);
    expect(gaps).toEqual([]);
  });
});
