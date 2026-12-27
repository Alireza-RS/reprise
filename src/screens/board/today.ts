// What the session that would start now holds, put into words.

import { listed, plural, whenPhrase } from '../../app/format';
import { leftOut, nextReviewHere, sessionCan } from '../../app/plan';
import { catalog, learner, now } from '../../app/state';
import type { PlanItem, SessionPlan } from '../../engine/session/planner';
import type { Area } from '../../engine/skills/types';
import type { Song } from '../../engine/songs/library';

export interface TodayPart {
  id: 'warmup' | 'review' | 'new' | 'why' | 'again';
  name: string;
  /** Why this belongs in a session, and why here. */
  because: string;
  items: PlanItem[];
  seconds: number;
}

const PARTS: Omit<TodayPart, 'items' | 'seconds'>[] = [
  {
    id: 'warmup',
    name: 'Warm up',
    because: 'What you are surest of comes first: starting is the hard part, so it is made easy.',
  },
  {
    id: 'review',
    name: 'Bring back',
    because:
      'These are about to slip. A memory grows most when it is called up just before it goes, and least while it is still fresh, so the ones nearest to going come first.',
  },
  {
    id: 'new',
    name: 'New',
    because:
      'Shown to you first, and asked after that. There are only a few, because everything new today is something to bring back tomorrow.',
  },
  {
    id: 'why',
    name: 'Why it works',
    because: 'The reason behind something you will just have practised, a few minutes of it.',
  },
  {
    id: 'again',
    name: 'Once more',
    because:
      'A second look, mixed up. Finding the answer again after something else has come in between is what makes it stay.',
  },
];

const partOf = (item: PlanItem): TodayPart['id'] =>
  item.reason === 'retry' ? 'again' : item.reason;

/** The session's parts, in the order they come, without those it does not have. */
export function partsOf(plan: SessionPlan): TodayPart[] {
  const parts = PARTS.map((part): TodayPart => {
    const items = plan.items.filter((item) => partOf(item) === part.id);
    return { ...part, items, seconds: items.reduce((sum, i) => sum + (i.seconds ?? 0), 0) };
  });
  const place = (part: TodayPart) => plan.items.indexOf(part.items[0]!);
  return parts.filter((part) => part.items.length > 0).sort((a, b) => place(a) - place(b));
}

/**
 * What a part of the session holds, by name. Notes that will be asked for are counted and not
 * named, for their names are the answers: "Read 3 notes on the treble staff".
 */
export function namesOf({ items }: TodayPart): string[] {
  const asked = new Map<string, Set<string>>();
  for (const { skill } of items) {
    const def = catalog.value.get(skill);
    const name = def?.asks ?? def?.title ?? skill;
    asked.set(name, (asked.get(name) ?? new Set()).add(skill));
  }
  return [...asked].map(([name, { size }]) =>
    size > 1 ? name.replace(' a note ', ` ${size} notes `) : name,
  );
}

/** "40 s", "2 min": for a part of a session, where whole minutes would be too coarse. */
export function shortTime(seconds: number): string {
  if (seconds >= 55) return `${Math.round(seconds / 60)} min`;
  return `${Math.max(5, Math.round(seconds / 5) * 5)} s`;
}

/** The song that sessions work on, or null where songs are not played on this device. */
export function songOf({ songId }: SessionPlan): Song | null {
  const path = songId ? catalog.value.path(songId) : null;
  const isPlayed = path?.steps.some(({ notes }) => {
    const def = catalog.value.get(notes);
    return !!def && sessionCan(def);
  });
  return songId && isPlayed ? catalog.value.song(songId) : null;
}

/** What the very first session brings: "3 notes and the opening of a song", "3 notes, a rhythm and an ear game". */
function firstOnes(plan: SessionPlan): string {
  const of = (area: Area) => plan.newSkills.filter((id) => catalog.value.get(id)?.area === area);
  // A note is read and then found on the keys: one note, two cards.
  const notes = new Set([...of('reading'), ...of('keys')].map((id) => id.replace(/^\w+\./, '')))
    .size;
  const some = (n: number, one: string, many: string) =>
    n === 0 ? [] : [n === 1 ? one : `${n} ${many}`];
  const song = songOf(plan);
  return listed([
    ...some(notes, '1 note', 'notes'),
    ...(song && of('song').length > 0 ? [`the opening of “${song.title}”`] : []),
    ...some(of('rhythm').length, 'a rhythm', 'rhythms'),
    ...some(of('ear').length, 'an ear game', 'ear games'),
  ]);
}

/** The one line that says what would happen now. */
export function todayLine(plan: SessionPlan): string {
  const model = learner();
  const out = leftOut().map(({ what }) => what);
  if (plan.items.length === 0 && out.length > 0)
    return `Without ${listed(out)}, nothing is due right now.`;
  if (model.skills.size === 0) {
    const what = firstOnes(plan);
    return what ? `Your first session: ${what}.` : 'Your first session is ready.';
  }
  if (plan.reviews > 0)
    return `${plural(plan.reviews, 'thing')} to bring back${
      plan.newSkills.length > 0 ? ', then something new' : ''
    }.`;
  if (plan.newSkills.length > 0) return 'Nothing is due. Today brings something new.';
  if (plan.items.length > 0)
    return plan.items.every((item) => item.reason === 'why')
      ? 'Nothing is due, so there is time for a lesson.'
      : 'Nothing is due. What went wrong today comes round once more.';
  const next = nextReviewHere();
  return `Nothing is due right now.${next ? ` The next review falls ${whenPhrase(next, now())}.` : ''}`;
}
