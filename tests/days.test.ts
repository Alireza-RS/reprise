import { beforeAll, describe, expect, it } from 'vitest';
import { setRules, STANDARD_RULES } from '../src/engine/rules';
import {
  createScheduler,
  dayAfter,
  daysBetween,
  learnerDay,
  startOfDay,
  waitOf,
  waitsAhead,
  type Scheduler,
} from '../src/engine/schedule/scheduler';
import { Learner } from '../src/engine/skills/learner';
import type { EventRecord } from '../src/store/db';

// A learner's day, and when a review comes back, by the clock on the wall:
// at any hour of the day, over the nights in which the clocks change, and
// wherever in the world the device is. scripts/test-zones.mjs also runs every
// other test in each of several places.

/** Places whose clocks change on different nights, by an hour, at different hours; and two where they never do. */
const ZONES = [
  'UTC',
  'Europe/London',
  'America/New_York',
  'Pacific/Auckland',
  'Africa/Cairo',
  'Asia/Tehran',
];

function inZone<T>(zone: string, run: () => T): T {
  const before = process.env.TZ;
  process.env.TZ = zone;
  try {
    return run();
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
}

const NOTE = 'reading.treble.62';
let scheduler: Scheduler;
beforeAll(async () => {
  scheduler = await createScheduler();
});

let counter = 0;
function rightAt(date: Date): EventRecord {
  counter += 1;
  return {
    id: `d${counter}`,
    t: date.getTime(),
    deviceId: 'test',
    type: 'attempt',
    data: { skill: NOTE, correct: true, drill: 'name-note', unaided: true, day: learnerDay(date) },
  };
}

/**
 * Somebody who looks in every day, each day at the hour `hourOf` gives, and is
 * always right: the days on which the note was asked for.
 */
function askedOn(from: string, days: number, hourOf: (day: number) => number): number[] {
  const learner = new Learner(scheduler);
  const out: number[] = [];
  for (let day = 0; day < days; day += 1) {
    const [y, m, d] = dayAfter(from, day).split('-').map(Number) as [number, number, number];
    const hour = hourOf(day);
    const now = new Date(y, m - 1, d, Math.floor(hour), Math.round((hour % 1) * 60));
    if (day === 0 || learner.isDue(NOTE, now)) {
      learner.apply(rightAt(now));
      out.push(day);
    }
  }
  return out;
}

describe('the clocks these tests set', () => {
  it('are really the ones of those places', () => {
    const summer = (zone: string) =>
      inZone(zone, () => new Date(2026, 6, 1, 12).getTimezoneOffset());
    expect(ZONES.map(summer)).toEqual([0, -60, 240, -720, -180, -210]);
  });
});

describe('a learner day', () => {
  it('starts at the chosen hour by the clock on the wall, on every day of the year', () => {
    for (const zone of ZONES)
      inZone(zone, () => {
        for (const dayStarts of [0, 1, 2, 3, 4, 6]) {
          setRules({ ...STANDARD_RULES, dayStartsAt: dayStarts });
          for (let day = '2026-01-01'; day <= '2026-12-31'; day = dayAfter(day, 1)) {
            const start = startOfDay(day);
            const seen = [learnerDay(new Date(start.getTime() - 1)), learnerDay(start)];
            if (seen[0] !== dayAfter(day, -1) || seen[1] !== day)
              expect({ zone, dayStarts, day, seen }).toEqual('the day before, and then the day');
          }
        }
        setRules(STANDARD_RULES);
      });
  });

  it('has the right hours on the two nights that are longer or shorter', () => {
    inZone('Europe/London', () => {
      // One o'clock on 29 March is followed at once by two o'clock; on 25 October it comes round twice.
      expect(learnerDay(new Date(2026, 2, 29, 3, 59))).toBe('2026-03-28');
      expect(learnerDay(new Date(2026, 2, 29, 4, 0))).toBe('2026-03-29');
      expect(learnerDay(new Date(2026, 9, 25, 3, 59))).toBe('2026-10-24');
      expect(learnerDay(new Date(2026, 9, 25, 4, 0))).toBe('2026-10-25');
    });
  });
});

describe('when a review comes back', () => {
  it('is a whole day: from its first minute to its last', () => {
    for (const zone of ZONES)
      inZone(zone, () => {
        const learner = new Learner(scheduler);
        // Learned late in the evening, gone over late the next evening: due two days after that.
        learner.apply(rightAt(new Date(2026, 2, 25, 22, 30)));
        learner.apply(rightAt(new Date(2026, 2, 26, 22, 30)));
        expect([zone, learner.dueDay(NOTE)]).toEqual([zone, '2026-03-28']);
        const start = startOfDay('2026-03-28').getTime();
        const end = startOfDay('2026-03-29').getTime();
        const due = (t: number) => learner.isDue(NOTE, new Date(t));
        expect([due(start - 1), due(start), due(end - 1), due(end)]).toEqual([
          false,
          true,
          true,
          true,
        ]);
        // What is said about the next review: the start of that day, and once the day has come, now.
        const said = (t: number) => learner.nextReviewAt(new Date(t))!.getTime();
        expect(said(start - 1)).toBe(start);
        expect(said(start + 1)).toBe(start + 1);
      });
  });

  it('does not wait a day longer for somebody who practises earlier than the day before', () => {
    const usual = [0, 1, 3, 7, 14, 27, 49, 86];
    expect(askedOn('2026-06-01', 90, () => 18)).toEqual(usual);
    // An hour or two earlier or later each time.
    const uneven = [18, 16.5, 17, 19, 16, 18.25, 17.75];
    expect(askedOn('2026-06-01', 90, (day) => uneven[day % 7]!)).toEqual(usual);
    // Anywhere between seven in the morning and ten at night. How long ago the last review really was
    // still counts for the memory itself, so the later waits move, by a tenth at most.
    let roll = 1;
    const anywhere = Array.from({ length: 100 }, () => {
      roll = (roll * 48271) % 2147483647;
      return 7 + (roll / 2147483647) * 15;
    });
    const irregular = askedOn('2026-06-01', 100, (day) => anywhere[day]!);
    expect(irregular.length).toBe(usual.length);
    expect(irregular.slice(0, 4)).toEqual([0, 1, 3, 7]);
    irregular.slice(4).forEach((day, i) => {
      const planned = usual[i + 4]!;
      expect(Math.abs(day - planned) / planned).toBeLessThan(0.1);
    });
  });

  it('is the same day wherever the clocks change on the way', () => {
    for (const zone of ZONES)
      for (const from of ['2026-03-01', '2026-03-20', '2026-09-20', '2026-10-15'])
        expect([zone, from, ...inZone(zone, () => askedOn(from, 50, () => 7.5))]).toEqual([
          zone,
          from,
          ...[0, 1, 3, 7, 14, 27, 49],
        ]);
  });

  it('counts in days what a setting gives in days', async () => {
    const capped = await createScheduler({ retention: 0.9, longestWait: 21 });
    for (const zone of ZONES)
      expect([zone, ...inZone(zone, () => waitsAhead(capped, 6))]).toEqual([
        zone,
        ...[5, 21, 21, 21, 21, 21],
      ]);
    const now = new Date(2026, 2, 20, 10);
    let card = capped.review(capped.newCard(now), 3, now);
    card = capped.review(card, 3, new Date(now.getTime() + 5 * 86_400_000));
    expect(waitOf(card)).toBe(21);
  });

  it('is never the same day, however soon the card itself would come round', () => {
    const now = new Date(2026, 5, 1, 10);
    const missed = scheduler.review(scheduler.newCard(now), 1, now);
    expect(new Date(missed.dueAt).getTime() - now.getTime()).toBeLessThan(86_400_000);
    expect(waitOf(missed)).toBe(1);
  });
});

describe('days counted on the calendar', () => {
  it('go up by one from each day to the next, all year, everywhere', () => {
    for (const zone of ZONES)
      inZone(zone, () => {
        for (let day = '2026-01-01', n = 0; n < 366; day = dayAfter(day, 1), n += 1)
          if (daysBetween('2026-01-01', day) !== n)
            expect({ zone, day, n }).toEqual('a day more than the one before');
      });
  });
});
