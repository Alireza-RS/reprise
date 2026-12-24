import { beforeAll, describe, expect, it } from 'vitest';
import {
  areaProgress,
  freshness,
  ladder,
  milestoneOf,
  milestonesDue,
  RUNGS,
  songProgress,
  weeksBack,
} from '../src/engine/progress';
import {
  createScheduler,
  dayAfter,
  daysBetween,
  learnerDay,
  type Scheduler,
} from '../src/engine/schedule/scheduler';
import { Catalog } from '../src/engine/skills/catalog';
import { Learner } from '../src/engine/skills/learner';
import { builtInSongs } from '../src/engine/songs/library';
import type { EventRecord } from '../src/store/db';

// What the pages say about a learner's practice: the week, the points, how a
// song is doing. All of it is worked out from the log, so every test here
// writes a log and reads the numbers off.

const catalog = new Catalog(builtInSongs());
let scheduler: Scheduler;
beforeAll(async () => {
  scheduler = await createScheduler();
});

const DAY = 86_400_000;
/** A Saturday, at ten in the morning. */
const T0 = new Date(2026, 11, 19, 10).getTime();
const at = (days: number, hours = 0) => T0 + days * DAY + hours * 3_600_000;

let id = 0;
function event(type: 'attempt' | 'session', t: number, data: object): EventRecord {
  id += 1;
  const day = learnerDay(new Date(t));
  return { id: `e${id}`, deviceId: 'test', t, type, data: { day, ...data } };
}
const tried = (skill: string, correct: boolean, t: number, more: object = {}) =>
  event('attempt', t, { skill, correct, grade: correct ? 3 : 1, drill: 'x', ...more });
const session = (t: number, attempts = 10) =>
  event('session', t, { id: `s${t}`, seconds: 300, attempts, right: attempts, newSkills: 2 });
const learnerOf = (events: EventRecord[]) =>
  new Learner(scheduler, (skill) => catalog.bkt(skill)).replay(events);

const C = 'reading.treble.60';
const D = 'reading.treble.62';

describe('days remembered', () => {
  it('counts the days since something was last right, once a day, and only on its first try', () => {
    const learner = learnerOf([
      tried(C, true, at(0)), // new: 1
      tried(C, true, at(0, 1)), // the same day again: nothing
      tried(C, true, at(2)), // held for two days: 2
      tried(C, true, at(9)), // held for a week: 7
      tried(C, true, at(9, 2)),
    ]);
    expect([...learner.days].map(([day, d]) => [day, d.held])).toEqual([
      ['2026-12-19', 1],
      ['2026-12-21', 2],
      ['2026-12-28', 7],
    ]);
    expect(learner.heldDays()).toBe(10);
  });

  it('does not reward playing the same thing over and over', () => {
    const drilled = learnerOf(Array.from({ length: 50 }, (_, i) => tried(C, true, at(0, i / 10))));
    expect(drilled.heldDays()).toBe(1);
  });

  it('counts nothing for a first try that went wrong, and one day for what was got back', () => {
    const learner = learnerOf([
      tried(C, true, at(0)), // 1
      tried(C, false, at(5)), // forgotten: 0
      tried(C, true, at(5, 1), { practice: true }), // put right the same day: 0
      tried(C, true, at(6)), // held since yesterday: 1
      tried(D, false, at(6)), // new and wrong: 0
      tried(D, true, at(9)), // it was never right before: 1, not 3
    ]);
    expect([...learner.days.values()].map((d) => d.held)).toEqual([1, 0, 1, 1]);
  });

  it('leaves out what was only touched inside another drill, as the reviews do', () => {
    const learner = learnerOf([tried(C, true, at(0), { practice: true })]);
    expect(learner.heldDays()).toBe(0);
    expect(learner.get(C)!.card).toBeNull();
  });

  it('keeps the tries and the new things of each day', () => {
    const learner = learnerOf([
      tried(C, true, at(0)),
      tried(C, false, at(0, 1)),
      tried(D, true, at(0, 2)),
      tried(C, true, at(1)),
    ]);
    expect([...learner.days.values()]).toEqual([
      { tries: 3, right: 2, fresh: 2, held: 2 },
      { tries: 1, right: 1, fresh: 0, held: 1 },
    ]);
    // A log read a second time gives the same, not twice as much.
    const events = [tried(C, true, at(0)), tried(C, true, at(3))];
    const again = learnerOf(events).replay(events);
    expect(again.heldDays()).toBe(4);
  });
});

describe('the weeks', () => {
  it('counts days over the ends of months and years', () => {
    expect(dayAfter('2026-12-31', 1)).toBe('2027-01-01');
    expect(dayAfter('2027-03-01', -1)).toBe('2027-02-28');
    expect(dayAfter('2028-02-28', 1)).toBe('2028-02-29');
  });

  it('shows this week alone to somebody new, with the days that are still ahead', () => {
    const weeks = weeksBack(learnerOf([]), '2026-12-23', 8);
    expect(weeks).toHaveLength(1);
    expect(weeks[0]).toMatchObject({ monday: '2026-12-21', sessions: 0, full: false });
    expect(weeks[0]!.days.map((d) => d.when)).toEqual([
      'past',
      'past',
      'today',
      'ahead',
      'ahead',
      'ahead',
      'ahead',
    ]);
    expect(weeks[0]!.days.at(-1)!.day).toBe('2026-12-27');
  });

  it('goes back to the first week of practice, newest first, and no further than asked', () => {
    const learner = learnerOf([
      tried(C, true, at(0)),
      session(at(0)),
      session(at(3)), // Tuesday
      session(at(3, 5)), // the same day once more
      tried(C, true, at(5)), // Thursday: practised, no session
      session(at(8)), // Sunday
      session(at(9)), // two in the week after: one short of a full week
      session(at(10)),
      session(at(10), 0), // opened and left: not a session
    ]);
    const today = learnerDay(new Date(at(10)));
    const weeks = weeksBack(learner, today, 8);
    expect(weeks.map((w) => [w.monday, w.sessions, w.full])).toEqual([
      ['2026-12-28', 2, false],
      ['2026-12-21', 3, true],
      ['2026-12-14', 1, false],
    ]);
    expect(weeks[1]!.days.map((d) => d.sessions)).toEqual([0, 2, 0, 0, 0, 0, 1]);
    expect(weeks[1]!.days.map((d) => d.practised)).toEqual([
      false,
      false,
      false,
      true,
      false,
      false,
      false,
    ]);
    expect(weeksBack(learner, today, 2)).toHaveLength(2);
    expect(learner.weeksWithThreeSessions()).toBe(1);
    expect(learner.sessionsInWeek('2026-12-21')).toBe(3);
  });
});

describe('how fresh something is', () => {
  it('is full when it has just gone right, half when its review is due, and empty at twice the wait', () => {
    const learner = learnerOf([
      tried(C, true, at(0)),
      tried(C, true, at(1)),
      tried(C, true, at(3)),
    ]);
    // Due on day 7, at any hour of it: the wait is four whole days.
    const wait = 4 * DAY;
    expect(learner.dueDay(C)).toBe(learnerDay(new Date(at(3) + wait)));
    const after = (ms: number) => freshness(learner, C, new Date(at(3) + ms));
    expect(after(0)).toBe(1);
    expect(after(wait / 2)).toBeCloseTo(0.75, 6);
    expect(after(wait)).toBeCloseTo(0.5, 6);
    expect(after(wait * 2)).toBeCloseTo(0, 6);
    expect(after(wait * 5)).toBe(0);
  });

  it('gives something new its first night: it is not half gone within the hour', () => {
    const learner = learnerOf([tried(C, true, at(0))]);
    expect(freshness(learner, C, new Date(at(0, 1)))).toBeGreaterThan(0.97);
    expect(freshness(learner, C, new Date(at(1)))).toBeCloseTo(0.5, 1);
  });

  it('is empty after a miss, and full again when it is played right later the same day', () => {
    const missed = [tried(C, true, at(0)), tried(C, false, at(1))];
    expect(freshness(learnerOf(missed), C, new Date(at(1)))).toBe(0);
    const right = learnerOf([...missed, tried(C, true, at(1, 2), { practice: true })]);
    expect(freshness(right, C, new Date(at(1, 2)))).toBe(1);
  });
});

describe('how a song is doing', () => {
  const song = 'stepping-stones';
  const path = catalog.path(song)!;
  const part = (chunk: string) => path.steps.find((s) => s.chunk.id === chunk)!;
  /** Tries that make something known: three right ones on three days. */
  const learn = (skill: string, from: number) =>
    [0, 1, 2].map((day) => tried(skill, true, at(from + day)));

  it('starts with nothing learned and the first part next', () => {
    expect(songProgress(learnerOf([]), catalog, song, new Date(T0))).toEqual({
      parts: path.steps.length,
      notes: 0,
      time: 0,
      fresh: null,
      next: 'bars 1 to 2',
    });
    expect(songProgress(learnerOf([]), catalog, 'no-such-song', new Date(T0))).toBeNull();
  });

  it('counts a part that comes back in the tune once', () => {
    // Its bars 5 to 6 are its bars 1 to 2 again, and its bars 13 to 14 are its bars 9 to 10.
    const walk = songProgress(learnerOf([]), catalog, 'five-finger-walk', new Date(T0))!;
    expect(walk.parts).toBe(11);
  });

  it('counts the parts that are known, and names the next', () => {
    const learner = learnerOf([
      ...learn(part('1-2').notes, 0),
      ...learn(part('1-2').time, 0),
      tried(part('3-4').notes, false, at(2)),
    ]);
    const now = new Date(at(2));
    const got = songProgress(learner, catalog, song, now)!;
    expect(got).toMatchObject({ notes: 1, time: 1, next: 'bars 3 to 4' });
    // Bars 1 to 2 are as fresh as can be; playing them in time takes playing the right notes, so
    // the two count as one. Bars 3 to 4 went wrong.
    expect(got.fresh).toBeCloseTo(1 / 2, 6);
    // It fades while it is left alone.
    expect(songProgress(learner, catalog, song, new Date(at(6)))!.fresh!).toBeLessThan(got.fresh!);
  });

  it('does not count a small part against the song once a larger one holds it', () => {
    const small = learn(part('1-2').notes, 0);
    const large = learn(part('1-4').notes, 60);
    const late = new Date(at(62));
    const alone = songProgress(learnerOf(small), catalog, song, late)!;
    expect(alone.fresh).toBe(0);
    const held = songProgress(learnerOf([...small, ...large]), catalog, song, late)!;
    expect(held.fresh).toBe(1);
    expect(held.notes).toBe(2);
  });
});

describe('a month after a song was learned', () => {
  const song = 'stepping-stones';
  const path = catalog.path(song)!;
  const whole = path.steps.find((s) => s.chunk.id === catalog.song(song)!.plan.rootId)!;
  /** Right on three days: from the second on it counts as known. */
  const learned = [0, 1, 2].map((day) => tried(whole.notes, true, at(day)));
  const cold = (day: number, correct = true) => tried(path.whole, correct, at(day));
  const sung = (day: number, correct = true) => tried(whole.sing!, correct, at(day));
  const due = (events: EventRecord[], day: number) =>
    milestonesDue(learnerOf(events), catalog, new Date(at(day))).map((m) => m.songId);

  it('has no day while the song is not learned', () => {
    expect(milestoneOf(learnerOf([]), catalog, song)).toBeNull();
    expect(milestoneOf(learnerOf(learned), catalog, 'no-such-song')).toBeNull();
    // A part of it is not the song.
    const part = learnerOf([0, 1, 2].map((day) => tried(path.steps[0]!.notes, true, at(day))));
    expect(milestoneOf(part, catalog, song)).toBeNull();
  });

  it('falls thirty days after the whole of it could first be played', () => {
    const {
      learnedAt,
      dueAt,
      played,
      sung: sang,
    } = milestoneOf(learnerOf(learned), catalog, song)!;
    expect(learnedAt).toBe(learnerOf(learned).get(whole.notes)!.knownAt);
    expect(learnedAt).toBeGreaterThanOrEqual(at(0));
    expect(learnedAt).toBeLessThanOrEqual(at(2));
    expect(dueAt - learnedAt).toBe(30 * DAY);
    expect([played, sang]).toEqual([null, null]);
    const wait = (dueAt - T0) / DAY;
    expect(due(learned, wait - 0.01)).toEqual([]);
    expect(due(learned, wait)).toEqual([song]);
    // It waits as long as it takes.
    expect(due(learned, 300)).toEqual([song]);
  });

  it('is two halves: played, and for a week longer to be sung', () => {
    // Playing it through before the day is practice, and settles nothing.
    expect(due([...learned, cold(20)], 40)).toEqual([song]);
    const played = [...learned, cold(40)];
    expect(milestoneOf(learnerOf(played), catalog, song)).toMatchObject({
      played: { at: at(40), right: true },
      sung: null,
    });
    expect(due(played, 41)).toEqual([song]);
    expect(due(played, 46.9)).toEqual([song]);
    expect(due(played, 47)).toEqual([]);
    expect(due([...played, sung(42)], 43)).toEqual([]);
    // Sung first, the playing is still to come.
    expect(due([...learned, sung(41)], 42)).toEqual([song]);
    // How it went is kept, and going wrong counts as having tried.
    const missed = milestoneOf(learnerOf([...learned, cold(40, false)]), catalog, song)!;
    expect(missed.played).toEqual({ at: at(40), right: false });
  });

  it('does not ask anybody to sing what is written for the guitar', () => {
    const guitar = catalog.path('open-strings')!;
    const root = guitar.steps.find(
      (s) => s.chunk.id === catalog.song('open-strings')!.plan.rootId,
    )!;
    const events = [0, 1, 2].map((day) => tried(root.notes, true, at(day)));
    expect(milestoneOf(learnerOf(events), catalog, 'open-strings')!.sing).toBeNull();
    events.push(tried(guitar.whole, true, at(40)));
    expect(due(events, 40.1)).toEqual([]);
  });
});

describe('what has stuck', () => {
  it('counts what was met and what is known, area by area, in the app’s own order', () => {
    const learner = learnerOf([
      ...[0, 1, 2].map((day) => tried(C, true, at(day))),
      tried(D, false, at(2)),
      tried('keys.treble.60', true, at(2)),
      tried('song.stepping-stones.notes.1-2', false, at(2)),
      tried('gone.from.the.app', true, at(2)),
    ]);
    expect(areaProgress(learner, catalog)).toEqual([
      { area: 'song', met: 1, known: 0 },
      { area: 'reading', met: 2, known: 1 },
      { area: 'keys', met: 1, known: learner.known('keys.treble.60') ? 1 : 0 },
    ]);
  });

  it('puts everything on the rung of the wait it has reached', () => {
    const events: EventRecord[] = [];
    let day = 0;
    const waits: number[] = [];
    // One thing, right every time it comes due.
    for (let i = 0; i < 6; i += 1) {
      events.push(tried(C, true, at(day)));
      const learner = learnerOf(events);
      const wait = daysBetween(learnerDay(new Date(at(day))), learner.dueDay(C)!);
      waits.push(wait);
      const counts = ladder(learner);
      expect(counts.reduce((a, b) => a + b, 0)).toBe(1);
      expect(counts.indexOf(1)).toBe(RUNGS.findIndex(({ most }) => wait <= most));
      day += wait;
    }
    // The waits grow, which is what the ladder is there to show.
    expect(waits).toEqual([1, 2, 4, 7, 13, 22]);
    // And each rung is called what its waits are.
    const called = (wait: number) => RUNGS.find(({ most }) => wait <= most)!.words;
    const says: [from: number, to: number, words: string][] = [
      [1, 1, 'the next day'],
      [2, 3, '2 or 3 days'],
      [4, 7, 'up to a week'],
      [8, 14, 'up to two weeks'],
      [15, 31, 'up to a month'],
      [32, 92, 'up to three months'],
      [93, 400, 'longer still'],
    ];
    for (const [from, to, words] of says) {
      expect(called(from)).toBe(words);
      expect(called(to)).toBe(words);
    }
    // Something only touched inside another drill has no review yet, so it stands on no rung.
    expect(ladder(learnerOf([tried(D, true, at(0), { practice: true })]))).toEqual(
      RUNGS.map(() => 0),
    );
  });
});
