// The learner model: everything the app believes about the learner, rebuilt
// from the practice log.
//
// The log is the only thing stored. Replaying it in time order gives, for
// each skill, a belief that it is known (knowledge tracing) and a review
// card (the scheduler). Because the state is always rebuilt, two devices'
// logs can be merged and replayed with no special cases.

import type { EventRecord } from '../../store/db';
import { rules } from '../rules';
import { learnerDay, type CardState, type Scheduler } from '../schedule/scheduler';
import { BKT_DEFAULT, BKT_PRIOR, KNOWN_THRESHOLD, bktUpdate, type BktParams } from './bkt';
import type { AttemptData, ExplainData, LessonData, SessionData } from './types';

export interface SkillState {
  id: string;
  /** Belief that the skill is known, 0..1. */
  pKnow: number;
  attempts: number;
  right: number;
  missesInARow: number;
  firstAt: number;
  firstDay: string;
  lastAt: number;
  lastDay: string;
  lastCorrect: boolean;
  /** The learner day of the last attempt that counted as a review. */
  reviewDay: string | null;
  card: CardState | null;
  /** Best level reached on a successful attempt (beats per minute, changes per minute), or 0. */
  level: number;
  /** When the belief first reached "known", or null. The month-later milestone is dated from this. */
  knownAt: number | null;
  lastGot?: string | number;
  lastExpected?: string | number;
  /** For a skill with several questions: how each has gone so far, by its number. */
  asked?: Map<number, Asked>;
}

/** How one question of a lesson has gone. */
export interface Asked {
  times: number;
  lastAt: number;
  lastCorrect: boolean;
}

/** The learner's latest explanation of a lesson. */
export interface Explained extends ExplainData {
  t: number;
}

export interface SessionRecord extends SessionData {
  t: number;
}

const DAY_MS = 86_400_000;

/** Monday of the week a learner day falls in, as "YYYY-MM-DD". */
export function weekOf(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
  const weekday = (date.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(date.getTime() - weekday * DAY_MS).toISOString().slice(0, 10);
}

export class Learner {
  readonly skills = new Map<string, SkillState>();
  readonly sessions: SessionRecord[] = [];
  /** Lesson id to how far it has been read, and when. */
  readonly lessons = new Map<string, { steps: number; at: number }>();
  /** Lesson id to what the learner last said about it in their own words. */
  readonly explained = new Map<string, Explained>();
  private readonly answerTimes = new Map<string, number[]>();

  constructor(
    readonly scheduler: Scheduler,
    private readonly paramsFor: (skillId: string) => BktParams = () => BKT_DEFAULT,
  ) {}

  /** Rebuilds the model from a log. Events must be in time order. */
  replay(events: readonly EventRecord[]): this {
    this.skills.clear();
    this.sessions.length = 0;
    this.lessons.clear();
    this.explained.clear();
    this.answerTimes.clear();
    for (const event of events) this.apply(event);
    return this;
  }

  apply(event: EventRecord): void {
    if (event.type === 'attempt') this.applyAttempt(event.data as unknown as AttemptData, event.t);
    else if (event.type === 'session')
      this.sessions.push({ ...(event.data as unknown as SessionData), t: event.t });
    else if (event.type === 'lesson') {
      const { lesson, step } = event.data as Partial<LessonData>;
      if (typeof lesson !== 'string') return;
      const before = this.lessons.get(lesson)?.steps ?? 0;
      // Reading a lesson again from the start does not make it unread.
      const steps = typeof step === 'number' ? Math.max(before, step) : before;
      this.lessons.set(lesson, { steps, at: event.t });
    } else if (event.type === 'explain') {
      const data = event.data as unknown as ExplainData;
      if (typeof data.lesson === 'string') this.explained.set(data.lesson, { ...data, t: event.t });
    }
  }

  private applyAttempt(data: AttemptData, t: number): void {
    if (typeof data?.skill !== 'string') return;
    const day = typeof data.day === 'string' ? data.day : learnerDay(new Date(t));
    let state = this.skills.get(data.skill);
    if (!state) {
      state = {
        id: data.skill,
        pKnow: BKT_PRIOR,
        attempts: 0,
        right: 0,
        missesInARow: 0,
        firstAt: t,
        firstDay: day,
        lastAt: t,
        lastDay: day,
        lastCorrect: false,
        reviewDay: null,
        card: null,
        level: 0,
        knownAt: null,
      };
      this.skills.set(data.skill, state);
    }
    const correct = data.correct === true;
    state.pKnow = bktUpdate(state.pKnow, correct, this.paramsFor(data.skill));
    state.attempts += 1;
    if (correct) state.right += 1;
    state.missesInARow = correct ? 0 : state.missesInARow + 1;
    state.lastAt = t;
    state.lastDay = day;
    state.lastCorrect = correct;
    if (data.got !== undefined) state.lastGot = data.got;
    if (data.expected !== undefined) state.lastExpected = data.expected;
    if (typeof data.item === 'number') {
      state.asked ??= new Map();
      const times = (state.asked.get(data.item)?.times ?? 0) + 1;
      state.asked.set(data.item, { times, lastAt: t, lastCorrect: correct });
    }
    if (correct && typeof data.level === 'number' && data.level > state.level)
      state.level = data.level;
    if (state.knownAt === null && state.pKnow >= KNOWN_THRESHOLD) state.knownAt = t;

    // Only the first try of the day moves the schedule.
    if (!data.practice && state.reviewDay !== day) {
      const now = new Date(t);
      const grade =
        data.grade === 1 || data.grade === 2 || data.grade === 3 ? data.grade : correct ? 3 : 1;
      state.card = this.scheduler.review(state.card ?? this.scheduler.newCard(now), grade, now);
      state.reviewDay = day;
    }

    if (correct && typeof data.ms === 'number' && data.ms > 0 && typeof data.drill === 'string') {
      const list = this.answerTimes.get(data.drill) ?? [];
      list.push(data.ms);
      if (list.length > 30) list.shift();
      this.answerTimes.set(data.drill, list);
    }
  }

  get(id: string): SkillState | null {
    return this.skills.get(id) ?? null;
  }

  introduced(id: string): boolean {
    return this.skills.has(id);
  }

  /** How many steps of a lesson have been read. */
  stepsRead(lesson: string): number {
    return this.lessons.get(lesson)?.steps ?? 0;
  }

  /** Belief that a skill is known. A skill never tried has the starting belief. */
  pKnow(id: string): number {
    return this.skills.get(id)?.pKnow ?? BKT_PRIOR;
  }

  known(id: string): boolean {
    return this.pKnow(id) >= KNOWN_THRESHOLD;
  }

  /** Predicted chance of recalling a skill now, from its review card. 0 when it has none. */
  recall(id: string, now: Date): number {
    const card = this.skills.get(id)?.card;
    return card ? this.scheduler.recall(card, now) : 0;
  }

  /** Whether a skill should be reviewed now: its time has come and it has not been reviewed today. */
  isDue(id: string, now: Date): boolean {
    const state = this.skills.get(id);
    if (!state?.card) return false;
    return this.scheduler.isDue(state.card, now) && state.reviewDay !== learnerDay(now);
  }

  due(now: Date): SkillState[] {
    return [...this.skills.values()].filter((s) => this.isDue(s.id, now));
  }

  /** Skills missed on their latest try today: worth one more go before the day ends. */
  missedToday(now: Date): SkillState[] {
    const today = learnerDay(now);
    return [...this.skills.values()].filter((s) => s.lastDay === today && !s.lastCorrect);
  }

  /**
   * When the next review falls. A card that asks to come back within
   * minutes still waits for the next learner day, because only one review a
   * day counts. Null when there are no cards.
   */
  nextReviewAt(now: Date): Date | null {
    const today = learnerDay(now);
    // Four in the morning after `now`, or the hour the learner has set: the start of the next learner day.
    const nextDay = new Date(now.getTime());
    nextDay.setHours(rules().dayStartsAt, 0, 0, 0);
    while (nextDay.getTime() <= now.getTime()) nextDay.setDate(nextDay.getDate() + 1);
    let best: number | null = null;
    for (const s of this.skills.values()) {
      if (!s.card) continue;
      const due = new Date(s.card.dueAt).getTime();
      const at =
        s.reviewDay === today ? Math.max(due, nextDay.getTime()) : Math.max(due, now.getTime());
      if (best === null || at < best) best = at;
    }
    return best === null ? null : new Date(best);
  }

  /** The learner's own usual time for a right answer in a drill, or null before five answers exist. */
  medianMs(drill: string): number | null {
    const list = this.answerTimes.get(drill);
    if (!list || list.length < 5) return null;
    const sorted = [...list].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  }

  /** How many skills were tried for the first time on a given learner day, optionally filtered by id prefix. */
  newOn(day: string, prefix = ''): number {
    let count = 0;
    for (const s of this.skills.values())
      if (s.firstDay === day && s.id.startsWith(prefix)) count += 1;
    return count;
  }

  sessionsInWeek(week: string): number {
    return this.sessions.filter((s) => s.attempts > 0 && weekOf(s.day) === week).length;
  }

  /** Number of weeks that held at least three sessions. This replaces a daily streak. */
  weeksWithThreeSessions(): number {
    const perWeek = new Map<string, number>();
    for (const s of this.sessions) {
      if (s.attempts === 0) continue;
      const week = weekOf(s.day);
      perWeek.set(week, (perWeek.get(week) ?? 0) + 1);
    }
    return [...perWeek.values()].filter((n) => n >= 3).length;
  }
}
