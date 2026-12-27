// The learner model: everything the app believes about the learner, rebuilt
// from the practice log.
//
// The log is the only thing stored. Replaying it in time order gives, for
// each skill, a belief that it is known (knowledge tracing) and a review
// card (the scheduler). Because the state is always rebuilt, two devices'
// logs can be merged and replayed with no special cases.

import type { EventRecord } from '../../store/db';
import type { OwnAnswer } from '../ear/own';
import { LETTERS, parseNoteName, spelledToMidi, type SpelledNote } from '../music/notes';
import { readNoteSkill } from './noteskill';

import { kindOf, pacesOf, type Paces, type Recalled } from '../schedule/pace';
import {
  dayAfter,
  daysBetween,
  learnerDay,
  startOfDay,
  waitOf,
  type CardState,
  type Scheduler,
} from '../schedule/scheduler';
import {
  BKT_DEFAULT,
  BKT_PRIOR,
  GAP_THRESHOLD,
  KNOWN_THRESHOLD,
  bktUpdate,
  type BktParams,
} from './bkt';
import type {
  AttemptData,
  ByMove,
  ExplainData,
  GapData,
  LessonData,
  SessionData,
  SongChange,
} from './types';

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
  /** For one that is practised on many things: those on which it has gone right. */
  on?: Set<string>;
  /** The latest tries, oldest first, and what was believed after each. */
  trail: Tried[];
}

/** One try, and how sure the app was after it. */
export interface Tried {
  t: number;
  right: boolean;
  belief: number;
}

/** How one question of a lesson has gone. */
export interface Asked {
  times: number;
  lastAt: number;
  lastCorrect: boolean;
}

/** One answer to "which note is this?" or "play this note", given by itself or inside a passage. */
export interface NoteAnswer {
  t: number;
  /** "reading.treble.64" or "keys.treble.64". */
  skill: string;
  /** What was asked for and what was given: keys, or for reading letters, from 0 for C to 6 for B. Null when it was right. */
  want: number;
  got: number | null;
  /** How often in a row, for a note that comes several times in one passage. */
  times: number;
}

/** One time through a passage, as far as it says something beyond its mark. */
export interface Pass {
  t: number;
  skill: string;
  drill: string;
  correct: boolean;
  /** The skills of the notes that went wrong in it, the most frequent first. */
  missed: readonly string[];
  moves: ByMove | null;
  /** The bar of every note that went wrong. */
  bars: readonly number[];
  /** The names of what stood out, or null when nobody looked. */
  seen: readonly string[] | null;
}

/** Something that was found to be missing, and how it has gone since. */
export interface Gap extends GapData {
  t: number;
  /** Later days on which everything about it was right at the first try, since the last time it was not. */
  held: string[];
  /** When it had held often enough to count as closed, or null. */
  closedAt: number | null;
}

/** On this many later days a gap has to stay closed. */
export const GAP_DAYS = 2;

/** The skills that show whether a gap is still there. */
export const shownBy = ({ on, root, skill }: GapData): readonly string[] =>
  on && on.length > 0 ? on : [root, skill];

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

/** How many answers and passes are looked back on. */
const MOST_ANSWERS = 400;
const MOST_PASSES = 60;
const MOST_TRIED = 40;
/** The waits are fitted to somewhat fewer: those of today do not count yet. */
const MOST_RECALLED = 1500;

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
  /** The latest answers about single notes, oldest first, and the latest times through a passage. */
  readonly answers: NoteAnswer[] = [];
  readonly passes: Pass[] = [];
  /** The gaps that were found, oldest first. */
  readonly gaps: Gap[] = [];
  /** What was heard in records of one's own, oldest first, beside what the app measured. */
  readonly ownEar: OwnAnswer[] = [];
  /** How fast things fade for this learner, once there is enough to go by and it has been asked for. */
  paces: Paces | null = null;
  /** The latest answers about things that had been right before. */
  private readonly recalled: Recalled[] = [];
  private readonly answerTimes = new Map<string, number[]>();
  /** Whether the last passage said how each of its notes went, so that they are not counted twice. */
  private hasInside = false;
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
    this.answers.length = 0;
    this.passes.length = 0;
    this.gaps.length = 0;
    this.ownEar.length = 0;
    this.paces = null;
    this.recalled.length = 0;
    this.hasInside = false;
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
    else if (event.type === 'gap') {
      const data = event.data as unknown as GapData;
      if (typeof data?.skill !== 'string' || typeof data.root !== 'string') return;
      this.gaps.push({ ...data, t: event.t, held: [], closedAt: null });
    } else if (event.type === 'own-ear') {
      const data = event.data as Partial<OwnAnswer>;
      if (typeof data?.said === 'string' && typeof data.beside === 'string')
        this.ownEar.push(data as OwnAnswer);
    }
  }

  /** Keeps what a try says about single notes and about the way a passage went. */
  private look(data: AttemptData, t: number): void {
    const drill = typeof data.drill === 'string' ? data.drill : '';
    const isInside = drill.startsWith('inside:');
    const add = (answer: Omit<NoteAnswer, 't'>) => {
      this.answers.push({ t, ...answer });
      if (this.answers.length > MOST_ANSWERS) this.answers.shift();
    };
    if (!isInside) {
      this.hasInside = Array.isArray(data.inside);
      for (const { skill, of, missed, got } of data.inside ?? []) {
        const want = readNoteSkill(skill)?.midi;
        if (want === undefined) continue;
        const keys = Array.isArray(got) ? (got as number[]) : [];
        for (const key of new Set(keys))
          add({ skill, want, got: key, times: keys.filter((k) => k === key).length });
        // Where among the misses the right ones came is not kept. They are put last, so that they count against any rule.
        if (of > missed) add({ skill, want, got: null, times: of - missed });
      }
      if (data.inside || data.seen) {
        const { skill, moves = null, bars = [], seen = null } = data;
        const missed = (data.inside ?? [])
          .filter((note) => note.missed > 0)
          .sort((a, b) => b.missed - a.missed)
          .map((note) => note.skill);
        const correct = data.correct === true;
        this.passes.push({ t, skill, drill, correct, missed, moves, bars, seen });
        if (this.passes.length > MOST_PASSES) this.passes.shift();
      }
    }
    const asked = readNoteSkill(data.skill);
    if (!asked || (isInside && this.hasInside)) return;
    const [want, read] =
      asked.kind === 'reading'
        ? [LETTERS.indexOf(asked.note.letter), (n: SpelledNote) => LETTERS.indexOf(n.letter)]
        : [asked.midi, spelledToMidi];
    if (data.correct === true) add({ skill: data.skill, want, got: null, times: 1 });
    else {
      const got = typeof data.got === 'string' ? parseNoteName(data.got) : null;
      if (got && read(got) !== want) add({ skill: data.skill, want, got: read(got), times: 1 });
    }
  }

  /** Keeps what a try says about forgetting. It has not been counted yet. */
  private lookBack(state: SkillState, data: AttemptData, day: string, t: number): void {
    const { id, card, reviewDay } = state;
    const isReview = !data.practice && reviewDay !== day;
    const wasRightToday = state.lastDay === day && state.lastCorrect;
    if (isReview ? !card : !wasRightToday) return;
    this.recalled.push({
      kind: kindOf(id),
      day,
      isRight: data.correct === true,
      guess: this.paramsFor(id).guess,
      chance: isReview ? (speed) => this.scheduler.recall(card!, new Date(t), speed) : null,
    });
    if (this.recalled.length > MOST_RECALLED) this.recalled.shift();
  }

  /**
   * Fits the waits to the learner's own memory, by the answers of the days
   * before this one: what is due today does not change while today goes on.
   */
  fitTo(day: string): void {
    this.paces = pacesOf(this.recalled.filter((r) => r.day < day));
  }

  /** How many answers there are that say how fast things fade: those on a later day. */
  recalledLater(): number {
    return this.recalled.filter((r) => r.chance).length;
  }

  /** The first try of a later day says whether a gap that was found has stayed closed. */
  private checkGaps(skill: string, correct: boolean, day: string, isFirst: boolean, t: number) {
    for (const gap of this.gaps) {
      if (gap.closedAt !== null || day <= gap.day || !shownBy(gap).includes(skill)) continue;
      if (!correct) gap.held = [];
      else if (isFirst && !gap.held.includes(day)) gap.held.push(day);
      if (gap.held.length >= GAP_DAYS) gap.closedAt = t;
    }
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
    if (data.part || (data.beyond && data.correct !== true)) {
      // One bar of a passage is practice like any other, and no proof of the whole. And who
      // fails at more than a skill asks for has not lost the skill.
      today.tries += 1;
      if (data.correct === true) today.right += 1;
      this.look(data, t);
      return;
    }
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
        trail: [],
      };
      this.skills.set(data.skill, state);
    }
    const correct = data.correct === true;
    // Up to 1.22.0 the name of the note stood above the question "Which note is this?". Who was
    // right then has practised it. It is no proof, and the note is asked for again soon.
    const isGiven = correct && data.drill === 'name-note' && !data.unaided;
    if (!isGiven) {
      this.look(data, t);
      this.checkGaps(data.skill, correct, day, state.lastDay !== day || state.attempts === 0, t);
      this.lookBack(state, data, day, t);
    }
    const heldFor = state.lastCorrect ? Math.max(1, daysBetween(state.lastDay, day)) : 1;
    today.tries += 1;
    if (correct) today.right += 1;
    const params = this.paramsFor(data.skill);
    const { learn } = params;
    state.pKnow = isGiven
      ? Math.max(state.pKnow, Math.min(GAP_THRESHOLD, state.pKnow + (1 - state.pKnow) * learn))
      : bktUpdate(state.pKnow, correct, params);
    state.trail.push({ t, right: correct, belief: state.pKnow });
    if (state.trail.length > MOST_TRIED) state.trail.shift();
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
    if (correct && typeof data.on === 'string') (state.on ??= new Set()).add(data.on);
    if (correct && typeof data.level === 'number' && data.level > state.level)
      state.level = data.level;
    if (state.knownAt === null && state.pKnow >= KNOWN_THRESHOLD) state.knownAt = t;

    // Only the first try of the day moves the schedule.
    if (!data.practice && state.reviewDay !== day) {
      const now = new Date(t);
      const grade =
        data.grade === 1 || data.grade === 2 || data.grade === 3 ? data.grade : correct ? 3 : 1;
      const card = isGiven ? null : state.card;
      state.card = this.scheduler.review(card ?? this.scheduler.newCard(now), grade, now);
      state.reviewDay = day;
      if (correct) today.held += heldFor;
    }

    if (correct && !isGiven && data.ms && data.ms > 0 && typeof data.drill === 'string') {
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
    return card ? this.scheduler.recall(card, now, this.speed(id)) : 0;
  }

  /** How many times as fast as the model expects a skill fades for this learner. */
  private speed(id: string): number {
    return this.paces?.[kindOf(id)].speed ?? 1;
  }

  /** How many days a skill waits from its last review to the next, or null for one without a review. */
  wait(id: string): number | null {
    const card = this.skills.get(id)?.card;
    return card ? Math.min(waitOf(card, this.speed(id)), this.scheduler.longestWait) : null;
  }

  /** The learner day on which a skill comes back for review, or null for one without a review. */
  dueDay(id: string): string | null {
    const reviewDay = this.skills.get(id)?.reviewDay;
    const wait = this.wait(id);
    return reviewDay && wait ? dayAfter(reviewDay, wait) : null;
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

  /** Gaps that were found on an earlier day and have not held long enough since. */
  openGaps(now: Date): Gap[] {
    const today = learnerDay(now);
    return this.gaps.filter((gap) => gap.closedAt === null && gap.day < today);
  }

  /**
   * When the next review falls: the start of its day, or `now` when that day
   * has come. Null without any. Only the skills in question count.
   */
  nextReviewAt(now: Date, counts: (id: string) => boolean = () => true): Date | null {
    let first: string | null = null;
    for (const id of this.skills.keys()) {
      const day = counts(id) ? this.dueDay(id) : null;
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
