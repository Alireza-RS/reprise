// What the practice has come to, for the pages that show it: the week, what
// has stuck, how a song is doing. Everything here is worked out from the
// learner model each time it is shown. Nothing of it is stored.

import { dayAfter } from './schedule/scheduler';
import { covered, inHand, inHandSince } from './session/planner';
import { chunkLabel, type ChunkPlan } from './score/chunks';
import type { Catalog, SongPath, SongStep } from './skills/catalog';
import { weekOf, type Learner } from './skills/learner';
import { AREAS, type Area } from './skills/types';

/** Sessions that make a full week. */
export const FULL_WEEK = 3;

const DAY_MS = 86_400_000;
/** How long after a song was learned it is played cold, to see what stayed. */
const MONTH_MS = 30 * DAY_MS;
/** For so long after that play-through, the song is still offered to be sung as well. */
const SINGING_WAITS_MS = 7 * DAY_MS;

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
export function freshness(learner: Learner, id: string, now: Date): number {
  const state = learner.get(id);
  const wait = learner.wait(id);
  if (!wait || !state?.lastCorrect) return 0;
  // Played once more later the same day it is fresh again, though its next review stays where it was.
  return Math.min(1, Math.max(0, 1 - (now.getTime() - state.lastAt) / (wait * DAY_MS) / 2));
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
}

export function songProgress(
  learner: Learner,
  catalog: Catalog,
  songId: string,
  now: Date,
): SongProgress | null {
  const path = catalog.path(songId);
  if (!path) return null;
  const { steps } = path;
  const count = (key: 'notes' | 'time') =>
    steps.filter((step) => inHand(step[key], learner, catalog)).length;
  const met = steps.flatMap((step) => partsOf(step)).filter((id) => learner.introduced(id));
  // A part inside a larger one that is known is played along with it, and has no review of its own.
  const own = met.filter((id) => !covered(catalog.get(id)!, learner, catalog));
  const next = steps.find((step) => !inHand(step.notes, learner, catalog));
  return {
    parts: steps.length,
    notes: count('notes'),
    time: count('time'),
    fresh:
      own.length === 0
        ? null
        : own.reduce((sum, id) => sum + freshness(learner, id, now), 0) / own.length,
    next: next ? chunkLabel(next.chunk) : null,
  };
}

/** One half of the test a month after a song was learned: when it was tried since it fell due, and how that went. */
export interface MilestoneTry {
  at: number;
  right: boolean;
}

/** The day, a month after a song was learned, on which it is played cold, and sung. */
export interface Milestone {
  songId: string;
  title: string;
  /** When every part of the song could first be played. */
  learnedAt: number;
  dueAt: number;
  /** The skills that are the two halves of it. What is written for a guitar is not there to be sung. */
  play: string;
  sing: string | null;
  played: MilestoneTry | null;
  sung: MilestoneTry | null;
}

/** That day for one song, or null while the song has not been learned. */
export function milestoneOf(learner: Learner, catalog: Catalog, songId: string): Milestone | null {
  const song = catalog.song(songId);
  const path = catalog.path(songId);
  if (!song || !path || path.all.length === 0) return null;
  // The day on which the last of what makes up the whole could be played.
  const days = path.all.map((step) => inHandSince(step.notes, learner, catalog));
  if (days.includes(null)) return null;
  const learnedAt = Math.max(...days.map(Number));
  const dueAt = learnedAt + MONTH_MS;
  const since = (id: string | null): MilestoneTry | null => {
    const state = id ? learner.get(id) : null;
    return state && state.lastAt >= dueAt ? { at: state.lastAt, right: state.lastCorrect } : null;
  };
  const sing = song.instrument === 'guitar' ? null : partToSing(song.plan, path);
  return {
    songId,
    title: song.title,
    learnedAt,
    dueAt,
    play: path.whole,
    sing,
    played: since(path.whole),
    sung: since(sing),
  };
}

/** What is sung on that day: all of it, or of a long song the section that comes back most often. */
function partToSing(plan: ChunkPlan, { all }: SongPath): string | null {
  const names = plan.tops.map((id) => plan.chunks.find((c) => c.id === id)!.duplicateOf ?? id);
  const often = (step: SongStep) => names.filter((id) => id === step.chunk.id).length;
  const sung = all.filter((step) => step.sing);
  return sung.reduce((a, b) => (often(b) > often(a) ? b : a), sung[0]!)?.sing ?? null;
}

/**
 * The songs whose day has come and that have not been played since. Singing is
 * the other half of it, and is offered for a week longer.
 */
export function milestonesDue(learner: Learner, catalog: Catalog, now: Date): Milestone[] {
  return catalog
    .allSongs()
    .map((song) => milestoneOf(learner, catalog, song.id))
    .filter((m) => m !== null)
    .filter(({ dueAt, played, sing, sung }) => {
      if (now.getTime() < dueAt) return false;
      return !played || (!!sing && !sung && now.getTime() < played.at + SINGING_WAITS_MS);
    });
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
  for (const id of learner.skills.keys()) {
    const wait = learner.wait(id);
    if (!wait) continue;
    const rung = RUNGS.findIndex(({ most }) => wait <= most);
    out[rung]! += 1;
  }
  return out;
}
