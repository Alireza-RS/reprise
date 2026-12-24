// What the session that would start now holds, put into words.

import { plural, whenPhrase } from '../../app/format';
import { catalog, learner, now } from '../../app/state';
import type { PlanItem, SessionPlan } from '../../engine/session/planner';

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

/** "40 s", "2 min": for a part of a session, where whole minutes would be too coarse. */
export function shortTime(seconds: number): string {
  if (seconds >= 55) return `${Math.round(seconds / 60)} min`;
  return `${Math.max(5, Math.round(seconds / 5) * 5)} s`;
}

/** The one line that says what would happen now. */
export function todayLine(plan: SessionPlan): string {
  const model = learner();
  const song = plan.songId ? catalog.value.song(plan.songId) : null;
  if (model.skills.size === 0) {
    const notes = plan.newSkills.filter((id) => id.startsWith('reading.')).length;
    return song
      ? `Your first session: ${plural(notes, 'note')} and the opening of “${song.title}”.`
      : 'Your first session is ready.';
  }
  if (plan.reviews > 0)
    return `${plural(plan.reviews, 'thing')} to bring back${
      plan.newSkills.length > 0 ? ', then something new' : ''
    }.`;
  if (plan.newSkills.length > 0) return 'Nothing is due. Today brings something new.';
  const next = model.nextReviewAt(now());
  return `Nothing is due right now.${next ? ` The next review falls ${whenPhrase(next, now())}.` : ''}`;
}
