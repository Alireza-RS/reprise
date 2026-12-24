import { beforeAll, describe, expect, it } from 'vitest';
import {
  createScheduler,
  dayAfter,
  waitOf,
  waitsAhead,
  type Scheduler,
} from '../src/engine/schedule/scheduler';
import { ENOUGH, ENOUGH_OF_ONE, kindOf, pacesOf, type Recalled } from '../src/engine/schedule/pace';
import { Learner } from '../src/engine/skills/learner';
import { paceSays } from '../src/screens/board/pace';
import type { EventRecord } from '../src/store/db';
import { dice } from './helpers/learners';

// How fast this learner forgets. The learners here are made up, so that it is
// known what should come out.

let scheduler: Scheduler;
beforeAll(async () => {
  scheduler = await createScheduler();
});

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 0, 1, 12);
const at = (day: number) => new Date(T0 + day * DAY);

interface Memory {
  /** How many times as fast as the model expects they forget. */
  speed: number;
  /** How often they get wrong what they know. */
  slips: number;
}

/**
 * Answers of somebody with such a memory, each asked for some time after it
 * falls due. Things right on a day are asked again the same day now and then.
 */
function answersOf({ speed, slips }: Memory, count: number, seed: number, late = 1): Recalled[] {
  const random = dice(seed);
  const out: Recalled[] = [];
  const cards: { card: ReturnType<Scheduler['newCard']>; last: number }[] = [];
  let later = 0;
  for (let day = 0; later < count; day += 1) {
    if (cards.length < 100)
      cards.push({ card: scheduler.review(scheduler.newCard(at(day)), 3, at(day)), last: day });
    for (const one of cards) {
      const { card, last } = one;
      if (day === last || day < last + waitOf(card) * late) continue;
      const chance = (v: number) => scheduler.recall(card, at(day), v);
      const isRight = random() < chance(speed) * (1 - slips);
      const about = { kind: 'notes', day: dayAfter('2026-01-01', day), guess: 0 } as const;
      out.push({ ...about, isRight, chance });
      later += 1;
      one.card = scheduler.review(card, isRight ? 3 : 1, at(day));
      one.last = day;
      if (isRight && random() < 0.4)
        out.push({ ...about, isRight: random() >= slips, chance: null });
    }
  }
  return out;
}

/** The middle one of what several learners with the same memory come to. */
function middle(memory: Memory, late = 1) {
  const all = Array.from(
    { length: 9 },
    (_, i) => pacesOf(answersOf(memory, 1200, 31 * i + 7, late))!.all,
  );
  const mid = (of: number[]) => of.sort((a, b) => a - b)[4]!;
  return { speed: mid(all.map((p) => p.speed)), slips: mid(all.map((p) => p.slips)) };
}

describe('how fast things fade for one learner', () => {
  it('is not guessed at before there is enough to go by', () => {
    const answers = answersOf({ speed: 1, slips: 0.02 }, ENOUGH + 1, 1);
    const later = answers.filter((r) => r.chance);
    expect(pacesOf(later.slice(0, ENOUGH - 1))).toBeNull();
    expect(pacesOf(later.slice(0, ENOUGH))!.from).toBe(ENOUGH);
    // What was asked again on the same day says something about slips, and nothing about days.
    const sameDay = answers.filter((r) => !r.chance);
    expect(pacesOf([...later.slice(0, ENOUGH - 1), ...sameDay, ...sameDay])).toBeNull();
  });

  it('comes out near what it is, where answers came long after they were due', () => {
    const usual = middle({ speed: 1, slips: 0.03 }, 6);
    const quick = middle({ speed: 1.9, slips: 0.03 }, 6);
    const slow = middle({ speed: 0.5, slips: 0.03 }, 6);
    expect(usual.speed).toBeGreaterThan(0.85);
    expect(usual.speed).toBeLessThan(1.15);
    expect(quick.speed).toBeGreaterThan(1.25);
    expect(slow.speed).toBeLessThan(0.8);
    // Never further out than it is: it starts from the model and is pulled away from it.
    expect(quick.speed).toBeLessThan(1.9);
    expect(slow.speed).toBeGreaterThan(0.5);
  });

  it('is careful where they came on their day, since hardly anything is forgotten by then', () => {
    const [slow, usual, quick] = [0.5, 1, 1.9].map((speed) => middle({ speed, slips: 0.03 }).speed);
    expect(slow).toBeLessThan(usual! - 0.05);
    expect(quick).toBeGreaterThan(usual! + 0.05);
    for (const speed of [slow!, usual!, quick!]) {
      expect(speed).toBeGreaterThan(0.7);
      expect(speed).toBeLessThan(1.4);
    }
  });

  it('is hardly moved by the first hundred answers, whatever they were', () => {
    const once = [1, 6].flatMap((late) =>
      Array.from({ length: 21 }, (_, i) =>
        pacesOf(answersOf({ speed: 1, slips: 0.03 }, ENOUGH, 31 * i + 7, late)),
      ),
    );
    for (const paces of once) {
      expect(paces!.all.speed).toBeGreaterThan(0.84);
      expect(paces!.all.speed).toBeLessThan(1.16);
    }
  });

  it('is as hard to see as the lesson on spacing says', () => {
    // At the end of its wait, something is still there with nearly the same chance.
    let card = scheduler.newCard(at(0));
    let day = 0;
    for (let i = 0; i < 6; i += 1) {
      card = scheduler.review(card, 3, at(day));
      day += waitOf(card);
      const fewer = scheduler.recall(card, at(day)) - scheduler.recall(card, at(day), 2);
      expect(fewer).toBeGreaterThan(0.005);
      expect(fewer).toBeLessThan(0.025);
    }
  });

  it('does not take slips for forgetting', () => {
    const { speed, slips } = middle({ speed: 1, slips: 0.12 });
    expect(speed).toBeLessThan(1.15);
    expect(slips).toBeGreaterThan(0.1);
    expect(slips).toBeLessThan(0.14);
    // The same later answers mean something else when nothing ever goes wrong on the same day.
    const answers = answersOf({ speed: 1, slips: 0.12 }, 700, 5);
    const careful = answers.map((r) => (r.chance ? r : { ...r, isRight: true }));
    expect(pacesOf(careful)!.all.speed).toBeGreaterThan(pacesOf(answers)!.all.speed);
    expect(pacesOf(careful)!.all.slips).toBeLessThan(pacesOf(answers)!.all.slips);
  });

  it('counts with luck, where an answer can be guessed', () => {
    const answers = answersOf({ speed: 1, slips: 0.02 }, 400, 3);
    const guessed = answers.map((r) => ({ ...r, guess: 0.5 }));
    // As many right answers although half of what is forgotten comes out right by luck: more is forgotten.
    expect(pacesOf(guessed)!.all.speed).toBeGreaterThan(pacesOf(answers)!.all.speed);
  });

  it('tells notes, passages and everything else apart, each once there is enough of it', () => {
    expect(kindOf('reading.treble.60')).toBe('notes');
    expect(kindOf('keys.bass.48')).toBe('notes');
    expect(kindOf('guitar.note.40')).toBe('notes');
    expect(kindOf('song.small-waltz.notes.1-4')).toBe('passages');
    expect(kindOf('rhythm.pulse')).toBe('others');
    expect(kindOf('theory.keyboard')).toBe('others');
    const notes = answersOf({ speed: 1.9, slips: 0.02 }, 500, 11, 6);
    const passages = answersOf({ speed: 0.5, slips: 0.02 }, 500, 12, 6).map((r): Recalled => ({
      ...r,
      kind: 'passages',
    }));
    const paces = pacesOf([...notes, ...passages])!;
    expect(paces.notes.speed).toBeGreaterThan(paces.all.speed);
    expect(paces.passages.speed).toBeLessThan(paces.all.speed);
    expect(paces.notes.speed / paces.passages.speed).toBeGreaterThan(1.2);
    // Of the third kind there is nothing, so it goes by the rest.
    expect(paces.others).toEqual(paces.all);
    const later = passages.filter((r) => r.chance);
    const few = pacesOf([...notes, ...later.slice(0, ENOUGH_OF_ONE - 1)])!;
    expect(few.passages).toEqual(few.all);
    const enough = pacesOf([...notes, ...later.slice(0, ENOUGH_OF_ONE)])!;
    expect(enough.passages.speed).toBeLessThan(enough.all.speed);
    // What was asked again on the same day is not enough, however much of it there is.
    const again = passages.map((r): Recalled => ({ ...r, chance: null }));
    const today = pacesOf([...notes, ...later.slice(0, ENOUGH_OF_ONE - 1), ...again])!;
    expect(again.length).toBeGreaterThan(ENOUGH_OF_ONE);
    expect(today.passages).toEqual(today.all);
  });

  it('goes by the latest answers, since a memory changes', () => {
    const once = answersOf({ speed: 1.9, slips: 0.02 }, 1300, 21);
    const now = answersOf({ speed: 0.5, slips: 0.02 }, 1300, 22);
    expect(pacesOf([...once, ...now])).toEqual(pacesOf(now));
  });
});

describe('waits that follow the learner’s own memory', () => {
  /** A learner who gets everything right except what has faded, so many times as fast as expected, and a log of it. */
  function practised(speed: number, days: number) {
    const learner = new Learner(scheduler, () => ({ guess: 0.05, slip: 0.1, learn: 0.1 }));
    const random = dice(4);
    const log: EventRecord[] = [];
    for (let day = 0; day < days; day += 1) {
      const name = dayAfter('2026-01-01', day);
      const now = at(day);
      const due = [...learner.skills.keys()].filter((id) => learner.dueDay(id)! <= name);
      const asked = [...due, ...(day < 60 ? [`keys.treble.${day}`] : [])];
      for (const skill of asked) {
        const card = learner.get(skill)?.card;
        const recall = card ? scheduler.recall(card, now, speed) : 1;
        const data = { skill, correct: random() < recall, day: name, drill: 'x' };
        const event = {
          id: `${log.length}`,
          deviceId: 'x',
          t: now.getTime(),
          type: 'attempt',
          data,
        };
        log.push(event);
        learner.apply(event);
      }
    }
    return { learner, log, today: dayAfter('2026-01-01', days) };
  }

  it('are those of the model until they are fitted', () => {
    const { learner } = practised(2.5, 90);
    expect(learner.paces).toBeNull();
    for (const [id, { card, reviewDay }] of learner.skills) {
      expect(learner.wait(id)).toBe(waitOf(card!));
      expect(learner.dueDay(id)).toBe(dayAfter(reviewDay!, waitOf(card!)));
    }
    expect(learner.wait('never.met')).toBeNull();
    expect(learner.dueDay('never.met')).toBeNull();
  });

  it('are shorter for somebody who forgets fast, and a thing is then judged to have faded more', () => {
    const { learner, today } = practised(2.5, 90);
    const now = at(90);
    const before = [...learner.skills.keys()].map((id) => ({
      id,
      wait: learner.wait(id)!,
      recall: learner.recall(id, now),
    }));
    learner.fitTo(today);
    expect(learner.paces!.notes.speed).toBeGreaterThan(1.1);
    let shorter = 0;
    for (const { id, wait, recall } of before) {
      expect(learner.wait(id)!).toBeLessThanOrEqual(wait);
      if (learner.wait(id)! < wait) shorter += 1;
      expect(learner.wait(id)!).toBeGreaterThanOrEqual(1);
      expect(learner.recall(id, now)).toBeLessThanOrEqual(recall);
    }
    expect(shorter).toBeGreaterThan(before.length / 3);
  });

  it('are longer for somebody who hardly forgets anything', () => {
    const { learner, today } = practised(0.1, 90);
    const before = [...learner.skills.keys()].map((id) => [id, learner.wait(id)!] as const);
    learner.fitTo(today);
    expect(learner.paces!.notes.speed).toBeLessThan(0.95);
    for (const [id, wait] of before) expect(learner.wait(id)!).toBeGreaterThanOrEqual(wait);
    expect(before.some(([id, wait]) => learner.wait(id)! > wait)).toBe(true);
  });

  it('take in the answers up to yesterday, so that what is due does not change during the day', () => {
    const { learner, log, today } = practised(2.5, 90);
    const last = dayAfter(today, -1);
    learner.fitTo(last);
    const paces = learner.paces!;
    const early = new Learner(scheduler, () => ({ guess: 0.05, slip: 0.1, learn: 0.1 }));
    early.replay(log.filter((e) => (e.data as { day: string }).day < last));
    early.fitTo(last);
    expect(paces).toEqual(early.paces);
    learner.fitTo(today);
    expect(learner.paces!.from).toBeGreaterThan(paces.from);
  });

  it('come out the same however the record was read', () => {
    const { learner, log, today } = practised(2.5, 90);
    learner.fitTo(today);
    const again = new Learner(scheduler, () => ({ guess: 0.05, slip: 0.1, learn: 0.1 }));
    again.replay(log).fitTo(today);
    expect(again.paces).toEqual(learner.paces);
    // Reading a record anew forgets what was found in the one before.
    expect(again.replay([]).paces).toBeNull();
    expect(again.recalledLater()).toBe(0);
  });

  it('are never longer than the longest wait, and never less than a day', async () => {
    const short = await createScheduler({ longestWait: 14 });
    const learner = new Learner(short);
    let day = 0;
    for (let i = 0; i < 8; i += 1) {
      const data = { skill: 'keys.treble.60', correct: true, day: dayAfter('2026-01-01', day) };
      learner.apply({ id: `${i}`, deviceId: 'x', t: at(day).getTime(), type: 'attempt', data });
      day += learner.wait('keys.treble.60')!;
    }
    expect(learner.wait('keys.treble.60')).toBe(14);
    const slow = { speed: 0.5, slips: 0.02 };
    learner.paces = { all: slow, notes: slow, passages: slow, others: slow, from: 200 };
    expect(learner.wait('keys.treble.60')).toBe(14);
    expect(waitsAhead(short, 8, 0.5).at(-1)).toBe(14);
    expect(waitsAhead(scheduler, 6)).toEqual([1, 2, 4, 7, 13, 22]);
    const quick = waitsAhead(scheduler, 6, 2);
    expect(quick[0]).toBe(1);
    expect(quick.at(-1)).toBeLessThan(22);
    expect(waitsAhead(scheduler, 6, 0.5).at(-1)).toBeGreaterThan(22);
  });
});

describe('what is said about it', () => {
  const said = (speeds: [number, number, number] | null, isOn = true, so = 0) => {
    const pace = (speed: number) => ({ speed, slips: 0.03 });
    const paces = speeds && {
      all: pace(1),
      notes: pace(speeds[0]),
      passages: pace(speeds[1]),
      others: pace(speeds[2]),
      from: 212,
    };
    return paceSays({ paces, recalledLater: () => so } as unknown as Learner, isOn);
  };

  it('says how many answers it still takes, and what the waits go by until then', () => {
    expect(said(null)).toMatch(/Once you have answered 100 times on a later day, .* you do\.$/);
    expect(said(null, true, 1)).toMatch(/So far you have answered once\.$/);
    expect(said(null, true, 37)).toMatch(/So far you have answered 37 times\.$/);
    expect(said([2, 2, 2], false)).toBe('The waits go by how fast most people forget.');
  });

  it('says in tens of a hundred how much faster or slower, and what follows from it', () => {
    expect(said([1.04, 0.97, 1])).toBe(
      'The waits follow your own memory, going by 212 answers on a later day. What you learn seems to fade about as fast as for most people.',
    );
    expect(said([1.32, 1.28, 1.3])).toContain(
      'What you learn seems to fade about 30% faster for you than for most people, so it comes back sooner.',
    );
    const three = said([1.3, 0.8, 1]);
    expect(three).toContain(
      'Notes seem to fade about 30% faster for you than for most people, so they come back sooner.',
    );
    expect(three).toContain(
      'Passages seem to fade about 20% more slowly for you than for most people, so they can wait longer.',
    );
    expect(three).toContain('Everything else seems to fade about as fast as for most people.');
  });
});
