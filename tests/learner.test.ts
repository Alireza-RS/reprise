import { beforeAll, describe, expect, it } from 'vitest';
import { createScheduler, dayAfter, type Scheduler } from '../src/engine/schedule/scheduler';
import { Learner, shownBy } from '../src/engine/skills/learner';
import type { AttemptData } from '../src/engine/skills/types';
import type { EventRecord } from '../src/store/db';

// What the learner model makes of one try at a time: which of them count for
// what, and what it does with an entry that says less than it should.

let scheduler: Scheduler;
beforeAll(async () => {
  scheduler = await createScheduler();
});

const KEY = 'keys.treble.60';
const DAY = 86_400_000;
const FIRST = '2026-12-01';
const T0 = new Date(2026, 11, 1, 10).getTime();

let n = 0;
const attempt = (day: number, data: Partial<AttemptData>): EventRecord => ({
  id: `e${(n += 1)}`,
  deviceId: 'test',
  t: T0 + day * DAY + (n += 1),
  type: 'attempt',
  data: { skill: KEY, day: dayAfter(FIRST, day), drill: 'find-note', correct: true, ...data },
});
const learnerOf = (...events: EventRecord[]) => new Learner(scheduler).replay(events);

describe('the mark of a try', () => {
  /** The wait of something that was right four times, each time on its day, and then got this mark. */
  const waitAfter = (mark: Partial<AttemptData>) => {
    const learner = learnerOf(...[0, 1, 3, 7].map((day) => attempt(day, { grade: 3 })));
    learner.apply(attempt(14, mark));
    return learner.wait(KEY)!;
  };

  it('decides how long something may wait: longest after a good one', () => {
    const [bad, slow, good] = [
      waitAfter({ correct: false, grade: 1 }),
      waitAfter({ grade: 2 }),
      waitAfter({ grade: 3 }),
    ];
    expect(bad).toBeLessThan(slow);
    expect(slow).toBeLessThan(good);
  });

  it('follows from right and wrong where an entry has none, or one that does not exist', () => {
    for (const grade of [undefined, null, 0, 4, '3']) {
      const odd = grade as AttemptData['grade'];
      expect(waitAfter({ grade: odd }), `${grade}`).toBe(waitAfter({ grade: 3 }));
      expect(waitAfter({ grade: odd, correct: false }), `${grade}`).toBe(
        waitAfter({ grade: 1, correct: false }),
      );
    }
  });
});

describe('the day of a try', () => {
  it('is the one it was written down with, wherever the record is read', () => {
    // Played late in the evening somewhere, and read where it is already the next afternoon.
    const learner = learnerOf(attempt(0, { day: '2026-11-30' }));
    expect(learner.get(KEY)!.firstDay).toBe('2026-11-30');
    expect([...learner.days.keys()]).toEqual(['2026-11-30']);
  });

  it('is worked out from the time where none was written down', () => {
    const learner = learnerOf(attempt(0, { day: undefined }));
    expect([...learner.days.keys()]).toEqual([FIRST]);
  });
});

describe('the level somebody has reached', () => {
  const levelAfter = (...tries: Partial<AttemptData>[]) =>
    learnerOf(...tries.map((data, i) => attempt(i, data))).get(KEY)!.level;

  it('goes up with a right answer at a higher one, and never down', () => {
    expect(levelAfter({ level: 2 })).toBe(2);
    expect(levelAfter({ level: 2 }, { level: 1 })).toBe(2);
    expect(levelAfter({ level: 1 }, { level: 3 })).toBe(3);
    expect(levelAfter({ level: 1 }, { level: 2, correct: false })).toBe(1);
    expect(levelAfter({ level: 1 }, {})).toBe(1);
  });
});

describe('the usual time for an answer', () => {
  const answered = (...tries: Partial<AttemptData>[]) =>
    learnerOf(...tries.map((data) => attempt(0, data)));

  it('is the middle one, or halfway between the two in the middle', () => {
    const times = [900, 5000, 1000, 800, 1400];
    expect(answered(...times.map((ms) => ({ ms }))).medianMs('find-note')).toBe(1000);
    expect(answered(...[...times, 700].map((ms) => ({ ms }))).medianMs('find-note')).toBe(950);
  });

  it('goes by right answers with a time only, each exercise by itself', () => {
    const five = (more: Partial<AttemptData>) => Array.from({ length: 5 }, () => more);
    const besides: Partial<AttemptData>[] = [
      { ms: 9000, correct: false },
      { ms: 0 },
      {},
      { ms: 3000, drill: 'name-note' },
      { ms: 8000, drill: undefined },
    ];
    for (const other of besides) {
      const learner = answered(...five({ ms: 1000 }), ...five(other));
      expect(learner.medianMs('find-note'), JSON.stringify(other)).toBe(1000);
      expect(learner.medianMs('name-note')).toBe(other.drill === 'name-note' ? 3000 : null);
    }
  });
});

describe('what is worth one more go before the day ends', () => {
  it('is what went wrong today and has not been right since', () => {
    const learner = learnerOf(
      attempt(0, { skill: 'keys.treble.60', correct: false }),
      attempt(1, { skill: 'keys.treble.62', correct: false }),
      attempt(1, { skill: 'keys.treble.64', correct: false }),
      attempt(1, { skill: 'keys.treble.64' }),
      attempt(1, { skill: 'keys.treble.65' }),
    );
    const missed = (day: number) =>
      learner.missedToday(new Date(T0 + day * DAY + 3_600_000)).map((s) => s.id);
    expect(missed(1)).toEqual(['keys.treble.62']);
    expect(missed(2)).toEqual([]);
  });
});

describe('answers that say how fast things fade', () => {
  it('are the first of each later day, and no practice', () => {
    const later = (...events: EventRecord[]) => learnerOf(...events).recalledLater();
    // The very first try says nothing about forgetting, and neither does another on the same day.
    expect(later(attempt(0, {}))).toBe(0);
    expect(later(attempt(0, {}), attempt(0, {}))).toBe(0);
    expect(later(attempt(0, {}), attempt(2, {}))).toBe(1);
    expect(later(attempt(0, {}), attempt(2, {}), attempt(2, {}), attempt(3, {}))).toBe(2);
    expect(later(attempt(0, {}), attempt(2, { practice: true }))).toBe(0);
    expect(later(attempt(0, {}), attempt(2, { practice: true }), attempt(2, {}))).toBe(1);
    // Something practised and never yet asked for has no wait that could have run out.
    expect(later(attempt(0, { practice: true }), attempt(2, {}))).toBe(0);
  });
});

describe('what is kept of a passage', () => {
  it('names the notes that went wrong, the most often missed first', () => {
    const inside = [
      { skill: 'keys.treble.60', of: 4, missed: 1, got: [62] },
      { skill: 'keys.treble.62', of: 2, missed: 0 },
      { skill: 'keys.treble.64', of: 4, missed: 3, got: [65, 65, 62] },
      { skill: 'keys.treble.65', of: 4, missed: 2 },
    ];
    const learner = learnerOf(
      attempt(0, { skill: 'song.x.notes.1-2', drill: 'wait-chunk', correct: false, inside }),
    );
    expect(learner.passes).toHaveLength(1);
    expect(learner.passes[0]!.missed).toEqual([
      'keys.treble.64',
      'keys.treble.65',
      'keys.treble.60',
    ]);
  });
});

describe('what shows whether a gap is still there', () => {
  it('is what it was found on, or else the skill and its root', () => {
    const gap = { skill: 'song.x.notes.1-2', root: KEY, day: FIRST };
    expect(shownBy({ ...gap, on: ['keys.treble.62', 'keys.treble.71'] })).toEqual([
      'keys.treble.62',
      'keys.treble.71',
    ]);
    expect(shownBy(gap)).toEqual([KEY, 'song.x.notes.1-2']);
    // An empty list would mean that nothing could ever close it.
    expect(shownBy({ ...gap, on: [] })).toEqual([KEY, 'song.x.notes.1-2']);
  });
});

describe('an entry that is damaged', () => {
  it('is passed over, and those around it still count', () => {
    const odd = (type: string, data: unknown): EventRecord =>
      ({ id: `e${(n += 1)}`, deviceId: 'test', t: T0 + (n += 1), type, data }) as EventRecord;
    const learner = learnerOf(
      attempt(0, {}),
      odd('attempt', {}),
      odd('lesson', {}),
      odd('explain', {}),
      odd('gap', { skill: KEY }),
      odd('song-changed', { was: { 'notes.1-2': 'a' }, is: { 'notes.1-2': 'b' } }),
      odd('something-new', { a: 1 }),
      attempt(1, {}),
    );
    expect(learner.get(KEY)).toMatchObject({ attempts: 2, right: 2 });
    expect([...learner.skills.keys()]).toEqual([KEY]);
    expect(learner.lessons.size + learner.explained.size + learner.gaps.length).toBe(0);
  });
});
