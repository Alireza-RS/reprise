// What the practice has come to, for the pages that show it: the week, what
// has stuck, how a song is doing. Everything here is worked out from the
// learner model each time it is shown. Nothing of it is stored.

import { dayAfter, waitOf } from './schedule/scheduler';
import { covered } from './session/planner';
import { chunkLabel } from './score/chunks';
import type { Catalog, SongStep } from './skills/catalog';
import { weekOf, type Learner, type SkillState } from './skills/learner';
import { AREAS, type Area } from './skills/types';

/** Sessions that make a full week. */
export const FULL_WEEK = 3;

const DAY_MS = 86_400_000;

export interface WeekDay {
  day: string;
  /** Sessions held on it. */
  sessions: number;
  /** Whether anything at all was tried on it. */
  practised: boolean;
  when: 'past' | 'today' | 'ahead';
}

export interface Week {
  /** Its Monday. */
  monday: string;
  days: WeekDay[];
  sessions: number;
  full: boolean;
}

/** The weeks from the first one with practice in it to this one, newest first, and at most `most` of them. */
export function weeksBack(learner: Learner, today: string, most: number): Week[] {
  const perDay = new Map<string, number>();
  for (const s of learner.sessions)
    if (s.attempts > 0) perDay.set(s.day, (perDay.get(s.day) ?? 0) + 1);
  const first = [...perDay.keys(), ...learner.days.keys(), today].reduce((a, b) => (b < a ? b : a));
  const out: Week[] = [];
  for (let monday = weekOf(today); out.length < most; monday = dayAfter(monday, -7)) {
    if (monday < weekOf(first)) break;
    const days = Array.from({ length: 7 }, (_, i): WeekDay => {
      const day = dayAfter(monday, i);
      return {
        day,
        sessions: perDay.get(day) ?? 0,
        practised: learner.days.has(day),
        when: day < today ? 'past' : day === today ? 'today' : 'ahead',
      };
    });
    const sessions = days.reduce((sum, d) => sum + d.sessions, 0);
    out.push({ monday, days, sessions, full: sessions >= FULL_WEEK });
  }
  return out;
}

/**
 * How fresh something is in memory, 0 to 1: 1 just after it went right, a
 * half when it is time to bring it back, 0 when it has waited twice as long
 * as it should have, or went wrong the last time.
 */
export function freshness(state: SkillState, now: Date): number {
  if (!state.card || !state.lastCorrect) return 0;
  const wait = waitOf(state.card) * DAY_MS;
  // Played once more later the same day it is fresh again, though its next review stays where it was.
  return Math.min(1, Math.max(0, 1 - (now.getTime() - state.lastAt) / wait / 2));
}

export interface SongProgress {
  /** Its parts, without those that only repeat an earlier one. */
  parts: number;
  /** Parts that can be played note by note, and in time. */
  notes: number;
  time: number;
  /** How fresh what has been learned of it is, 0 to 1, or null while nothing has. */
  fresh: number | null;
  /** The next part to learn, in words, or null when every part can be played. */
  next: string | null;
  /** When every part could first be played, or null. */
  learnedAt: number | null;
}

export function songProgress(
  learner: Learner,
  catalog: Catalog,
  songId: string,
  now: Date,
): SongProgress | null {
  const song = catalog.song(songId);
  const path = catalog.path(songId);
  if (!song || !path) return null;
  const { steps } = path;
  const count = (key: 'notes' | 'time') => steps.filter((step) => learner.known(step[key])).length;
  const met = steps.flatMap((step) => partsOf(step)).filter((id) => learner.introduced(id));
  // A part inside a larger one that is known is played along with it, and has no review of its own.
  const own = met.filter((id) => !covered(catalog.get(id)!, learner, catalog));
  const next = steps.find((step) => !learner.known(step.notes));
  return {
    parts: steps.length,
    notes: count('notes'),
    time: count('time'),
    fresh:
      own.length === 0
        ? null
        : own.reduce((sum, id) => sum + freshness(learner.get(id)!, now), 0) / own.length,
    next: next ? chunkLabel(next.chunk) : null,
    learnedAt: learner.get(`song.${songId}.notes.${song.plan.rootId}`)?.knownAt ?? null,
  };
}

function partsOf(step: SongStep): string[] {
  return [step.notes, step.time, step.sing, step.chords, step.hands].filter((id) => id !== null);
}

export interface AreaProgress {
  area: Area;
  /** Things met so far, and those of them that count as known. */
  met: number;
  known: number;
}

/** What has been met and what has stuck, area by area. Areas with nothing met are left out. */
export function areaProgress(learner: Learner, catalog: Catalog): AreaProgress[] {
  const out = new Map<Area, AreaProgress>(AREAS.map((area) => [area, { area, met: 0, known: 0 }]));
  for (const id of learner.skills.keys()) {
    const def = catalog.get(id);
    if (!def) continue;
    const row = out.get(def.area)!;
    row.met += 1;
    if (learner.known(id)) row.known += 1;
  }
  return [...out.values()].filter((row) => row.met > 0);
}

/** The steps of the ladder of reviews: how long something waits until it is asked for again. */
export const RUNGS = [
  { most: 1, words: 'the next day' },
  { most: 3, words: '2 or 3 days' },
  { most: 7, words: 'up to a week' },
  { most: 14, words: 'up to two weeks' },
  { most: 31, words: 'up to a month' },
  { most: 92, words: 'up to three months' },
  { most: Infinity, words: 'longer still' },
] as const;

/** How many things stand on each rung, by the wait from their last review to the next. */
export function ladder(learner: Learner): number[] {
  const out = RUNGS.map(() => 0);
  for (const { card } of learner.skills.values()) {
    if (!card) continue;
    const wait = waitOf(card);
    const rung = RUNGS.findIndex(({ most }) => wait <= most);
    out[rung]! += 1;
  }
  return out;
}
