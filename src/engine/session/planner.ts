// Builds one practice session.
//
// The rules, from the plan:
//  - Reviews come first: two easy ones to warm up, then whatever is closest
//    to being forgotten, with the kinds of drill mixed.
//  - New material comes in only as the review load allows, and there is a
//    cap on new skills per session and per day. The learner can move the caps.
//  - The session is capped by time (five minutes by default, fifteen at
//    most). A backlog is never counted out loud: after a gap the session
//    simply holds the most urgent few.
//  - The session stays on one song and what it rests on until that song is
//    learned, then widens. Nothing outside the session is locked by this.

import { CHAPTERS } from '../../content/lessons';
import { PART_SECONDS } from '../../content/lessons/parts';
import { ALL_SIGNS } from '../../content/signs';
import { learnerDay } from '../schedule/scheduler';
import { KNOWN_THRESHOLD } from '../skills/bkt';
import type { Catalog, SongPath, SongStep } from '../skills/catalog';
import { shownBy, type Learner } from '../skills/learner';
import type { SkillDef } from '../skills/types';
import type { Song } from '../songs/library';

export interface PlanItem {
  skill: string;
  reason: 'warmup' | 'review' | 'retry' | 'new' | 'why';
  /** True when the try must not move the schedule. */
  practice: boolean;
  /** True the first time a skill is ever shown: the drill then teaches before it tests. */
  fresh: boolean;
  /** For a lesson brought in because something went wrong: its argument in short, not the whole of it. */
  inShort?: boolean;
  /** How long it is expected to take, where the plan has worked that out. */
  seconds?: number;
}

export interface SessionPlan {
  items: PlanItem[];
  /** Estimated length in seconds. */
  seconds: number;
  songId: string | null;
  /** Ids of skills that will be met for the first time. */
  newSkills: string[];
  /** How many reviews are in the plan (never shown as a backlog). */
  reviews: number;
}

export interface PlanInput {
  learner: Learner;
  catalog: Catalog;
  now: Date;
  /** Session length in minutes. Clamped to 1..15. */
  minutes: number;
  /** The song the session is working through, or null. */
  songId: string | null;
  /** Whether a drill can run with the inputs at hand. */
  can: (def: SkillDef) => boolean;
  /** What a session is made of, where the learner wants it otherwise than usual. */
  shape?: Partial<SessionShape>;
}

/** How much of each thing goes into a session. */
export interface SessionShape {
  /** New notes, each one read and then found on the keys. */
  newNotes: number;
  /** New passages of a song. */
  newPassages: number;
  /** New tasks of other kinds: rhythm, listening, singing. */
  newOthers: number;
  /** How many sessions' worth of new things one day may hold. */
  newRounds: number;
  /** How many of the surest reviews come first, to warm up. */
  warmUps: number;
  /** How many times something new may come round again in the same session. */
  secondLooks: number;
  /** Longest part of a lesson, in seconds. 0 leaves lessons out. */
  lessonSeconds: number;
}

export const USUAL_SHAPE: Readonly<SessionShape> = {
  newNotes: 3,
  newPassages: 1,
  newOthers: 2,
  newRounds: 2,
  warmUps: 2,
  secondLooks: 2,
  lessonSeconds: PART_SECONDS,
};

export const MAX_MINUTES = 15;

/**
 * What takes longer than so many seconds, as playing all of a song of six minutes does, is not put
 * into a session. It is offered beside it, with its length, and begun when there is time for it.
 */
export const LONGEST_IN_SESSION = 240;
const isTooLong = (def: SkillDef) => def.seconds > LONGEST_IN_SESSION;

/** What warms up takes no longer than so many seconds, so that room is left for what is warmed up for. */
const WARM_UP_SECONDS = 30;

/** So many open gaps are looked after in one session. */
const MOST_WATCHED = 2;

/** Belief at which the next thing in a path may start. */
const READY = 0.6;

type NewKind = 'note' | 'chunk' | 'extra' | 'why';

function kindOfNew(id: string): NewKind {
  if (id.startsWith('reading.')) return 'note';
  if (id.startsWith('keys.') || id.startsWith('guitar.note.')) return 'note';
  if (/^song\.[^.]+\.notes\./.test(id)) return 'chunk';
  if (id.startsWith('theory.')) return 'why';
  return 'extra';
}

const nameOfSign = ({ id }: { id: string }) => `signs.${id}`;

/**
 * Areas the session opens up, one skill at a time, once the first song is
 * learned. Where no song can be played this is what there is, so it begins
 * with what a song would have brought along.
 */
const WIDEN = [
  'rhythm.pulse',
  'ear.higher',
  'rhythm.one-two',
  'ear.mode',
  'rhythm.three-four',
  'ear.step-jump',
  'ear.meter',
  'ear.interval.1',
  'ear.tempo',
  'ear.tonic',
  'rhythm.eighths',
  'rhythm.rest',
  'hands.hold',
  'ear.pace',
  'ear.bright',
  'rhythm.dotted',
  'hands.turns',
  'ear.interval.2',
  'ear.busy',
  'ear.lines',
  'rhythm.waltz',
  'hands.eighths',
  'ear.swing',
  'hands.waltz',
  'ear.interval.3',
  'hands.dotted',
  'hands.offbeat',
  'hands.three-two',
];

/** With one of the signs after each of them, from the second one on, as far as there are any. */
const WIDEN_ORDER = [
  ...WIDEN.flatMap((id, i) => [id, ...ALL_SIGNS.slice(Math.max(0, i - 1), i).map(nameOfSign)]),
  ...ALL_SIGNS.slice(WIDEN.length - 1).map(nameOfSign),
];

/** What singing is made of, in the order in which sessions bring it in once a note can be matched. */
const SINGING = [
  'voice.steady',
  'voice.slide',
  'voice.legato',
  'voice.interval',
  'voice.onset',
  'voice.say',
  'voice.breath',
  'voice.band',
  'voice.alone',
  'voice.late',
];

/**
 * The larger things that a part of a song lies in: bars 1 to 2 are inside bars 1 to 4, and those
 * inside bars 1 to 8, and playing in time includes playing the right notes. What is too long to
 * come up in a session holds nothing: its parts still come up.
 */
function largerThan(id: string, catalog: Catalog): Set<string> {
  const out = new Set<string>();
  const open = id.startsWith('song.') ? [id] : [];
  while (open.length > 0)
    for (const larger of catalog.dependents(open.pop()!))
      if (!out.has(larger) && larger.startsWith('song.') && !isTooLong(catalog.get(larger)!)) {
        out.add(larger);
        open.push(larger);
      }
  return out;
}

/**
 * Whether a song skill is covered by a larger one the learner already knows,
 * so reviewing it separately would be repetition.
 */
export const covered = (def: SkillDef, learner: Learner, catalog: Catalog): boolean =>
  [...largerThan(def.id, catalog)].some(
    (id) => learner.known(id) && learner.get(id)?.lastCorrect === true,
  );

/**
 * How sure it is that something can be done, 0 to 1: a part of a song at least as sure as anything
 * larger that it lies in. A part that a larger one covers is not asked for any more, so a slip from
 * before would otherwise stand against it for ever, and its song would never be done.
 */
export const sureOf = (id: string, learner: Learner, catalog: Catalog): number =>
  Math.max(
    ...[id, ...largerThan(id, catalog)].map((one) =>
      learner.introduced(one) ? learner.pKnow(one) : 0,
    ),
  );

/** Whether a part of a song can be played, by itself or within a larger one. */
export const inHand = (id: string, learner: Learner, catalog: Catalog): boolean =>
  sureOf(id, learner, catalog) >= KNOWN_THRESHOLD;

/** Since when it can be, or null as long as it cannot. */
export function inHandSince(id: string, learner: Learner, catalog: Catalog): number | null {
  const days = [id, ...largerThan(id, catalog)].map((one) => learner.get(one)?.knownAt ?? null);
  const since = days.filter((day) => day !== null);
  return since.length > 0 ? Math.min(...since) : null;
}

/** The songs that sessions work through, in order: the learner's own come first. Goals for later are left alone. */
function songsInTurn(catalog: Catalog): Song[] {
  const songs = catalog.allSongs();
  const mine = songs.filter((s) => s.origin === 'mine' && s.instrument !== 'guitar' && !s.waits);
  const builtIn = songs.filter(
    (s) =>
      s.origin === 'built-in' && (s.instrument ?? 'keys') === 'keys' && s.score.voices.length === 1,
  );
  return [...mine, ...builtIn];
}

/** The song to work on: the first that has not been learned yet. */
export function currentSong(
  learner: Learner,
  catalog: Catalog,
  preferred: string | null,
): string | null {
  if (preferred && catalog.song(preferred)) return preferred;
  const songs = songsInTurn(catalog);
  return (songs.find(({ id }) => !songLearned(learner, catalog, id)) ?? songs[0])?.id ?? null;
}

type Here = Pick<PlanInput, 'catalog' | 'can'>;

/** Whether a skill exists and can be practised here. */
function isHere(id: string | undefined, { catalog, can }: Here): boolean {
  const def = id ? catalog.get(id) : null;
  return !!def && can(def);
}

/**
 * The songs whose notes are taught: the one that is worked on. Where it cannot
 * be played, on a phone without keys perhaps, the few notes in it are soon
 * known, and those of the songs after it follow.
 */
function pathsTaught(input: Here & Pick<PlanInput, 'songId'>): SongPath[] {
  const { catalog, songId } = input;
  const path = songId ? catalog.path(songId) : null;
  if (!path || isPlayed(path, input)) return path ? [path] : [];
  const others = songsInTurn(catalog).filter(({ id }) => id !== songId);
  return [path, ...others.flatMap(({ id }) => catalog.path(id) ?? [])];
}

const isPlayed = (path: SongPath, here: Here): boolean =>
  path.steps.some((step) => isHere(step.notes, here));

/** Whether a skill has been taken in far enough for the next one to rest on it. */
const isReady = (learner: Learner, catalog: Catalog, id: string) =>
  sureOf(id, learner, catalog) >= READY;

/** Whether nothing stands before a skill. What cannot be practised here, for whatever reason, does not. */
export function isOpen(
  id: string,
  { learner, catalog, can }: Pick<PlanInput, 'learner' | 'catalog' | 'can'>,
): boolean {
  return (catalog.get(id)?.prereqs ?? []).every((under) => {
    const def = catalog.get(under);
    return !def || !can(def) || isReady(learner, catalog, under);
  });
}

/** Whether every part of a song can be played note by note, up to the largest ones. */
export function songLearned(learner: Learner, catalog: Catalog, songId: string): boolean {
  const all = catalog.path(songId)?.all ?? [];
  return all.length > 0 && all.every((step) => inHand(step.notes, learner, catalog));
}

/** Whether all of a song can be tried in one go: every part of it can be played in time. */
const isReadyForAll = (learner: Learner, catalog: Catalog, path: SongPath): boolean =>
  path.steps.every((step) => isReady(learner, catalog, step.time));

/**
 * What is too long for a session and has its time now: all of a long song in one go, once every part
 * of it can be played in time, and again when it is due. What is most likely to have been forgotten
 * comes first.
 */
export function longOnes(
  input: Pick<PlanInput, 'learner' | 'catalog' | 'now' | 'can'>,
): SkillDef[] {
  const { learner, catalog, now, can } = input;
  const isHeld = (def: SkillDef | null): def is SkillDef => !!def && isTooLong(def) && can(def);
  const due = learner
    .due(now)
    .sort((a, b) => learner.recall(a.id, now) - learner.recall(b.id, now))
    .map((state) => catalog.get(state.id));
  const first = songsInTurn(catalog)
    .map(({ id }) => catalog.path(id)!)
    .filter((path) => !learner.introduced(path.through) && isReadyForAll(learner, catalog, path))
    .map((path) => catalog.get(path.through));
  return [...due, ...first].filter(isHeld);
}

/**
 * The next new skills along a song's path, in teaching order, with no caps
 * applied: notes first met in a chunk, then the chunk, and beside it the
 * same chunk in time, sung, and with chords once the notes are known.
 *
 * A chunk that is new, or not yet taken in, closes the way to the ones after
 * it. A learner who wants several new passages in one session is let past it,
 * to the next that does not rest on it.
 */
export function nextNew(input: Omit<PlanInput, 'minutes' | 'now'>): string[] {
  const { learner, catalog, songId, can } = input;
  const out: string[] = [];
  const push = (id: string | null) => {
    if (id && !out.includes(id) && !learner.introduced(id) && isHere(id, input)) out.push(id);
  };
  const ready = (id: string) => isReady(learner, catalog, id);
  const [path, ...others] = pathsTaught(input);

  if (path) {
    // What all of it is for comes before anything else: the whole song, once every part of it can be played in time.
    if (isReadyForAll(learner, catalog, path) && !isTooLong(catalog.get(path.through)!))
      push(path.through);
    const allowed = Math.max(1, input.shape?.newPassages ?? USUAL_SHAPE.newPassages);
    let open = allowed;
    const restsOn = (step: SongStep) =>
      (catalog.get(step.notes)?.prereqs ?? []).filter((p) => p.startsWith('song.'));
    for (const step of path.steps) {
      if (open === allowed || (open > 0 && restsOn(step).every(ready))) {
        for (const n of step.newNotes) {
          push(n.read);
          push(n.find);
        }
        push(step.notes);
        // Later chunks wait until this one has been taken in. Where it cannot be played, nothing waits for it.
        if (!ready(step.notes) && isHere(step.notes, input)) open -= 1;
      }
      if (ready(step.notes)) {
        // Somebody who can find the notes sees the signs around them, and may wonder.
        for (const id of step.signs) if (isOpen(id, input)) push(id);
        // In time: the rhythm skills the chunk leans on come first.
        const timeDef = catalog.get(step.time);
        if (timeDef && can(timeDef) && !learner.introduced(step.time)) {
          const rhythm = timeDef.prereqs.filter((p) => p.startsWith('rhythm.') && isHere(p, input));
          const missing = rhythm.filter((p) => !learner.introduced(p));
          if (missing.length > 0) missing.forEach(push);
          else if (timeDef.prereqs.filter((p) => p.includes('.time.')).every(ready))
            push(step.time);
        }
        const singDef = step.sing ? catalog.get(step.sing) : null;
        if (step.sing && singDef && !learner.introduced(step.sing)) {
          if (!learner.introduced('voice.match')) push('voice.match');
          else if (singDef.prereqs.filter((p) => p.includes('.sing.')).every(ready))
            push(step.sing);
        }
        if (step.chords && ready(step.time)) push(step.chords);
        const handsDef = step.hands ? catalog.get(step.hands) : null;
        if (step.hands && handsDef && can(handsDef) && !learner.introduced(step.hands)) {
          // As above: whose turn it is comes first, with one finger of each hand.
          const missing = handsDef.prereqs.filter(
            (p) => p.startsWith('hands.') && isHere(p, input) && !learner.introduced(p),
          );
          if (missing.length > 0) missing.forEach(push);
          else if (handsDef.prereqs.filter((p) => p.includes('.hands.')).every(ready))
            push(step.hands);
        }
      }
    }
  }

  for (const step of others.flatMap(({ steps }) => steps))
    for (const n of step.newNotes) {
      push(n.read);
      push(n.find);
    }

  // Beside the singing of songs, what singing is made of: one thing at a time.
  if (ready('voice.match')) {
    const next = SINGING.find((id) => {
      const def = catalog.get(id);
      return !!def && can(def) && !learner.introduced(id) && isOpen(id, input);
    });
    push(next ?? null);
  }

  // Once the song is learned, or where it cannot be played, widen: one skill at a time from other areas.
  if (!songId || !path || !isPlayed(path, input) || songLearned(learner, catalog, songId)) {
    for (const id of WIDEN_ORDER) if (!learner.introduced(id) && isOpen(id, input)) push(id);
  }
  return out;
}

/** The lessons on how the app works. The first of them says what a session is. */
const [WHAT_A_SESSION_IS, ...ON_THE_APP] = CHAPTERS[0]!.lessons.map(({ id }) => id);

/**
 * Picks the lesson a session goes on with. A lesson that has been begun is
 * finished first: it is one argument, and it is best followed without another
 * one in between. Then comes what a session is, for whoever has not read that,
 * and after it the "why" of something practised in this session. Where nothing
 * is practised, it is the next one of the course.
 */
function pickLesson(
  items: readonly PlanItem[],
  { learner, catalog, can }: Pick<PlanInput, 'learner' | 'catalog' | 'can'>,
): string | null {
  const wanted = (lesson: string) => {
    const def = catalog.get(`theory.${lesson}`);
    return !!def && can(def);
  };
  // A lesson is finished when it has been read to the end and its question has been asked.
  const unfinished = (lesson: string) =>
    catalog.lessonOpen(lesson, learner.stepsRead(lesson)) ||
    !learner.introduced(`theory.${lesson}`);
  let begun: { lesson: string; at: number } | null = null;
  for (const [lesson, { steps, at }] of learner.lessons) {
    if (steps > 0 && unfinished(lesson) && wanted(lesson))
      if (!begun || at > begun.at) begun = { lesson, at };
  }
  if (begun) return `theory.${begun.lesson}`;
  const isNext = (lesson: string) => unfinished(lesson) && wanted(lesson);
  if (isNext(WHAT_A_SESSION_IS!)) return `theory.${WHAT_A_SESSION_IS}`;
  const ordered = [
    ...items.filter((i) => i.reason === 'new'),
    ...items.filter((i) => i.reason !== 'new'),
  ];
  for (const item of ordered) {
    const def = catalog.get(item.skill);
    if (def && def.area !== 'theory' && isNext(def.why)) return `theory.${def.why}`;
  }
  // Everything practised has been explained: how the app works comes next, and then what those lessons build on.
  const onTheApp = items.length > 0 && ON_THE_APP.find(isNext);
  if (onTheApp) return `theory.${onTheApp}`;
  for (const item of ordered) {
    const def = catalog.get(item.skill);
    const why = def && catalog.get(`theory.${def.why}`);
    const deeper = why?.prereqs.map((p) => p.replace(/^theory\./, '')).find(isNext);
    if (deeper) return `theory.${deeper}`;
  }
  if (items.length > 0) return null;
  const course = catalog.fixedSkills().filter(({ area }) => area === 'theory');
  return course.find(({ id }) => isNext(id.replace(/^theory\./, '')))?.id ?? null;
}

/** For each gap that is still open, one skill that shows whether it holds, unless one has been tried today. */
function watchedNow({ learner, catalog, now, can }: PlanInput): SkillDef[] {
  const today = learnerDay(now);
  const out = new Set<SkillDef>();
  // The latest are the freshest. More than two would crowd out what is due.
  for (const gap of learner.openGaps(now).reverse()) {
    if (out.size === MOST_WATCHED) break;
    const states = shownBy(gap)
      .map((id) => learner.get(id))
      .filter((state) => state !== null);
    if (states.some((state) => state.lastDay === today)) continue;
    const defs = states
      .sort((a, b) => a.lastAt - b.lastAt)
      .map((state) => catalog.get(state.id))
      .filter((def) => def !== null && can(def) && def.area !== 'theory');
    if (defs[0]) out.add(defs[0]);
  }
  return [...out];
}

function interleave(defs: SkillDef[]): SkillDef[] {
  const pool = [...defs];
  const out: SkillDef[] = [];
  while (pool.length > 0) {
    const last = out[out.length - 1]?.drill;
    const index = pool.findIndex((d) => d.drill !== last);
    out.push(pool.splice(index < 0 ? 0 : index, 1)[0]!);
  }
  return out;
}

export function planSession(input: PlanInput): SessionPlan {
  const { learner, catalog, now, can } = input;
  const shape: SessionShape = { ...USUAL_SHAPE, ...input.shape };
  const perSession = {
    note: shape.newNotes,
    chunk: shape.newPassages,
    extra: shape.newOthers,
  } as const;
  const budget = Math.min(MAX_MINUTES, Math.max(1, input.minutes)) * 60;
  const today = learnerDay(now);
  const items: PlanItem[] = [];
  let seconds = 0;
  const add = (def: SkillDef, reason: PlanItem['reason'], practice: boolean, fresh: boolean) => {
    items.push({ skill: def.id, reason, practice, fresh, seconds: def.seconds });
    seconds += def.seconds;
  };

  // Reviews: what is due, least likely to be remembered first.
  const due = learner
    .due(now)
    .map((s) => catalog.get(s.id))
    .filter((d): d is SkillDef => !!d && can(d) && !isTooLong(d) && !covered(d, learner, catalog))
    .sort((a, b) => learner.recall(a.id, now) - learner.recall(b.id, now));
  // A gap that was found lately is asked about on the next days as well, due or not.
  const watched = watchedNow(input).filter((def) => !due.includes(def));
  due.unshift(...watched);
  // Warming up needs something left to warm up for, and room for it.
  const warmups: SkillDef[] = [];
  const roomToWarmUp = budget - (due[0]?.seconds ?? 0);
  if (due.length >= shape.warmUps + 2)
    for (let i = due.length - 1; i > 0 && warmups.length < shape.warmUps; i -= 1)
      if (due[i]!.seconds <= Math.min(WARM_UP_SECONDS, roomToWarmUp / shape.warmUps))
        warmups.push(...due.splice(i, 1));
  /** Whether something that is due has found no room. Then nothing new is begun. */
  let overflow = false;
  for (const def of warmups) add(def, 'warmup', false, false);
  for (const def of interleave(due)) {
    // What does not fit any more is left for the next session. Something shorter still may.
    if (seconds + def.seconds > budget && items.length > 0) overflow = true;
    else add(def, 'review', false, false);
  }
  const reviews = items.length;

  // One more go at anything missed earlier today. It does not move the schedule.
  if (!overflow) {
    const planned = new Set(items.map((i) => i.skill));
    for (const state of learner.missedToday(now)) {
      const def = catalog.get(state.id);
      if (!def || !can(def) || planned.has(def.id)) continue;
      if (seconds + def.seconds > budget && items.length > 0) break;
      add(def, 'retry', true, false);
    }
  }

  // New material, if there is room and the caps allow.
  const newSkills: string[] = [];
  if (!overflow) {
    const used = { note: 0, chunk: 0, extra: 0, why: 0 };
    const usedToday = { note: 0, chunk: 0, extra: 0, why: 0 };
    const isFind = (id: string) => id.startsWith('keys.') || id.startsWith('guitar.note.');
    // Which reading card each finding card follows, along the songs whose notes are taught.
    const readFor = new Map<string, string>();
    for (const { find, read } of pathsTaught(input).flatMap(({ steps }) =>
      steps.flatMap((step) => step.newNotes),
    ))
      if (!readFor.has(find)) readFor.set(find, read);
    /** Where reading is not practised, a finding card comes by itself. */
    const isAlone = (id: string) => readFor.has(id) && !isHere(readFor.get(id), input);
    for (const s of learner.skills.values()) {
      // A note is taught as a pair (read it, then find it): the pair counts once, by its reading card.
      if (s.firstDay === today && (!isFind(s.id) || isAlone(s.id))) usedToday[kindOfNew(s.id)] += 1;
    }
    for (const id of nextNew(input)) {
      const def = catalog.get(id)!;
      const kind = kindOfNew(id);
      if (kind === 'why') continue;
      const partner = isFind(id) && !isAlone(id) ? readFor.get(id) : undefined;
      if (partner) {
        // The second half of a pair comes only with, or after, its first half.
        if (perSession.note === 0) continue;
        if (!learner.introduced(partner) && !newSkills.includes(partner)) continue;
      } else {
        if (used[kind] >= perSession[kind]) continue;
        if (usedToday[kind] + used[kind] >= perSession[kind] * shape.newRounds) continue;
      }
      // A chunk is only worth starting when its notes have been met: found, or at least read.
      if (kind === 'chunk') {
        const missing = def.prereqs
          .filter((p) => !p.startsWith('song.'))
          .map((p) => [p, readFor.get(p)].find((id) => isHere(id, input)))
          .filter((p) => p && !learner.introduced(p) && !newSkills.includes(p));
        if (missing.length > 0) continue;
      }
      if (seconds + def.seconds > budget && items.length > 0) continue;
      add(def, 'new', false, true);
      newSkills.push(id);
      if (!partner) used[kind] += 1;
    }
  }

  // One "why" per session, or as much of one as fits: a lesson is longer than a session has room
  // for, and is read in parts. Its time is set aside here, before the extra tries fill what is left.
  // On a day that has nothing else in it, it is the session.
  const isDayBegun = [...learner.skills.values()].some((s) => s.lastDay === today);
  const hasRoom = items.length > 0 ? !overflow : !isDayBegun;
  const lessonSkill = hasRoom && shape.lessonSeconds > 0 ? pickLesson(items, input) : null;
  const lesson = lessonSkill?.replace(/^theory\./, '') ?? '';
  const part = lessonSkill
    ? catalog.lessonPart(lesson, learner.stepsRead(lesson), shape.lessonSeconds)
    : null;
  let lessonAt = -1;
  if (part && seconds + part.seconds <= budget + 60) {
    seconds += part.seconds;
    // Right after the first drill it explains, but the reviews are never interrupted: a lesson
    // about one of them waits until they are done. So does one that explains nothing practised today.
    const explains = items.findIndex((i) => catalog.get(i.skill)?.why === lesson);
    lessonAt = Math.min(items.length, Math.max(explains + 1, reviews, 1));
  }

  // A second and third look at what is new, mixed up, while there is time.
  // These are practice: only the first try of the day moves the schedule.
  const again = newSkills.map((id) => catalog.get(id)!).filter((d) => d.seconds <= 30);
  for (let round = 0; round < shape.secondLooks && again.length > 0; round += 1) {
    const order = round === 0 ? [...again].reverse() : interleave([...again]);
    // Never the same thing twice running: what has just been asked goes to the end of its round.
    if (order.length > 1 && order[0]!.id === items[items.length - 1]?.skill)
      order.push(order.shift()!);
    for (const def of order) {
      if (seconds + def.seconds > budget) break;
      if (round >= 1 && kindOfNew(def.id) !== 'note') continue;
      if (items[items.length - 1]?.skill === def.id) continue;
      add(def, 'retry', true, false);
    }
  }

  if (lessonSkill && part && lessonAt >= 0) {
    items.splice(lessonAt, 0, {
      skill: lessonSkill,
      reason: 'why',
      practice: false,
      fresh: true,
      seconds: part.seconds,
    });
    if (part.ends && !learner.introduced(lessonSkill)) newSkills.push(lessonSkill);
  }

  return { items, seconds, songId: input.songId, newSkills, reviews };
}

/** When the next review falls that a session would hold: not of what is left out here, nor of what a larger part covers. */
export function nextReview(
  input: Pick<PlanInput, 'learner' | 'catalog' | 'now' | 'can'>,
): Date | null {
  const { learner, catalog, now, can } = input;
  return learner.nextReviewAt(now, (id) => {
    const def = catalog.get(id);
    return !!def && can(def) && !isTooLong(def) && !covered(def, learner, catalog);
  });
}

/**
 * Whether today already holds more review than a long session can carry.
 * Used for the one-line note when the learner starts something new anyway.
 */
export function heavyDay(input: Omit<PlanInput, 'minutes' | 'songId'>): boolean {
  const { learner, catalog, now, can } = input;
  let seconds = 0;
  for (const state of learner.due(now)) {
    const def = catalog.get(state.id);
    if (def && can(def) && !isTooLong(def) && !covered(def, learner, catalog))
      seconds += def.seconds;
  }
  return seconds > MAX_MINUTES * 60;
}

/** The easiest thing the learner knows that can run now: used to end a session on a success. */
export function easyWin(
  input: Omit<PlanInput, 'minutes' | 'songId'>,
  exclude: readonly string[] = [],
): string | null {
  const { learner, catalog, can } = input;
  let best: { id: string; p: number } | null = null;
  for (const state of learner.skills.values()) {
    if (exclude.includes(state.id) || !state.lastCorrect) continue;
    const def = catalog.get(state.id);
    if (!def || !can(def) || def.seconds > 12 || def.drill === 'why') continue;
    if (!best || state.pKnow > best.p) best = { id: state.id, p: state.pKnow };
  }
  return best?.id ?? null;
}

/**
 * What to play next for somebody who has come for the ear alone: what is about
 * to be forgotten first, then what does not sit yet, then the next new thing,
 * then what has rested longest. Not the game that was played last, as long as
 * there is another.
 */
export function nextForEar(
  input: Pick<PlanInput, 'learner' | 'catalog' | 'now' | 'can'>,
): string | null {
  const { learner, catalog, now, can } = input;
  const all = WIDEN_ORDER.filter((id) => {
    const def = catalog.get(id);
    return def?.area === 'ear' && can(def);
  });
  const met = all
    .map((id) => learner.get(id))
    .filter((state) => state !== null)
    .sort((a, b) => a.lastAt - b.lastAt)
    .map((state) => state.id);
  const others = met.slice(0, -1);
  return (
    others
      .filter((id) => learner.isDue(id, now))
      .sort((a, b) => learner.recall(a, now) - learner.recall(b, now))[0] ??
    others.find((id) => !isReady(learner, catalog, id)) ??
    all.find((id) => !learner.introduced(id) && isOpen(id, input)) ??
    met[0] ??
    null
  );
}
