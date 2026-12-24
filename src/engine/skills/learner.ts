// The learner model: everything the app believes about the learner, rebuilt
// from the practice log.
//
// The log is the only thing stored. Replaying it in time order gives, for
// each skill, a belief that it is known (knowledge tracing) and a review
// card (the scheduler). Because the state is always rebuilt, two devices'
// logs can be merged and replayed with no special cases.

import type { EventRecord } from '../../store/db';
import { rules } from '../rules';
import {
  dayAfter,
  daysBetween,
  learnerDay,
  startOfDay,
  waitOf,
  type CardState,
  type Scheduler,
} from '../schedule/scheduler';
import { BKT_DEFAULT, BKT_PRIOR, KNOWN_THRESHOLD, bktUpdate, type BktParams } from './bkt';
import type { AttemptData, ExplainData, LessonData, SessionData, SongChange } from './types';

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

/** What one day of practice came to. */
export interface DayRecord {
  tries: number;
  right: number;
  /** Things met for the first time. */
  fresh: number;
  /**
   * The points of the day. Everything that is right on the day's first try
   * counts the days it had been held in memory: those since it was last
   * right, and one for something new or got back. Playing the same thing
   * twenty times over in a day adds nothing.
   */
  held: number;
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
  /** Every day with practice on it, in the order they came, whether there was a session or not. */
  readonly days = new Map<string, DayRecord>();
  private readonly answerTimes = new Map<string, number[]>();
  /** What was known of notes that a song no longer has, by song and the sign of the notes. */
  private readonly aside = new Map<string, SkillState>();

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
    this.days.clear();
    this.answerTimes.clear();
    this.aside.clear();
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
    } else if (event.type === 'song-changed') this.applyChange(event.data as Partial<SongChange>);
  }

  /** The notes of a song have changed: what is known of its parts goes with the notes, not with the bar numbers. */
  private applyChange({ song, was = {}, is = {} }: Partial<SongChange>): void {
    if (typeof song !== 'string') return;
    for (const [part, sign] of Object.entries(was)) {
      const id = `song.${song}.${part}`;
      const state = this.skills.get(id);
      if (!state) continue;
      this.aside.set(`${song} ${sign}`, state);
      this.skills.delete(id);
    }
    for (const [part, sign] of Object.entries(is)) {
      const id = `song.${song}.${part}`;
      const state = this.aside.get(`${song} ${sign}`);
      if (state) this.skills.set(id, { ...state, id });
    }
  }

  private applyAttempt(data: AttemptData, t: number): void {
    if (typeof data?.skill !== 'string') return;
    const day = typeof data.day === 'string' ? data.day : learnerDay(new Date(t));
    const today = this.days.get(day) ?? { tries: 0, right: 0, fresh: 0, held: 0 };
    this.days.set(day, today);
    let state = this.skills.get(data.skill);
    if (!state) {
      today.fresh += 1;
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
    const heldFor = state.lastCorrect ? Math.max(1, daysBetween(state.lastDay, day)) : 1;
    today.tries += 1;
    if (correct) today.right += 1;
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
      if (correct) today.held += heldFor;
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

  /** The learner day on which a skill comes back for review, or null for one without a review. */
  dueDay(id: string): string | null {
    const state = this.skills.get(id);
    if (!state?.card || !state.reviewDay) return null;
    return dayAfter(state.reviewDay, waitOf(state.card));
  }

  /** Whether a skill should be reviewed now: its day has come. Never on the day it was last reviewed. */
  isDue(id: string, now: Date): boolean {
    const day = this.dueDay(id);
    return day !== null && day <= learnerDay(now);
  }

  due(now: Date): SkillState[] {
    return [...this.skills.values()].filter((s) => this.isDue(s.id, now));
  }

  /** Skills missed on their latest try today: worth one more go before the day ends. */
  missedToday(now: Date): SkillState[] {
    const today = learnerDay(now);
    return [...this.skills.values()].filter((s) => s.lastDay === today && !s.lastCorrect);
  }

  /** When the next review falls: the start of its day, or `now` when that day has come. Null without any. */
  nextReviewAt(now: Date): Date | null {
    let first: string | null = null;
    for (const id of this.skills.keys()) {
      const day = this.dueDay(id);
      if (day !== null && (first === null || day < first)) first = day;
    }
    if (first === null) return null;
    return first <= learnerDay(now) ? now : startOfDay(first);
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

  /** Days remembered in all: the points. */
  heldDays(): number {
    let sum = 0;
    for (const day of this.days.values()) sum += day.held;
    return sum;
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
