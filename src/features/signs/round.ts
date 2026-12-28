// A round of signs for whoever wants to practise nothing else just now: what is
// about to fade first, then what does not sit yet, then a few new ones, each of
// which comes round once more, and at the end what has rested longest.

import { ALL_SIGNS } from '../../content/signs';
import { isOpen, type PlanInput } from '../../engine/session/planner';

export interface Turn {
  skill: string;
  fresh: boolean;
  /** An extra look on the same day, which does not move the schedule. */
  practice: boolean;
}

const ROUND = 10;
const NEW = 3;

export function roundOf(input: Pick<PlanInput, 'learner' | 'catalog' | 'now' | 'can'>): Turn[] {
  const { learner, now } = input;
  const all = ALL_SIGNS.map(({ id }) => `signs.${id}`);
  const met = all
    .filter((id) => learner.introduced(id))
    .sort((a, b) => learner.get(a)!.lastAt - learner.get(b)!.lastAt);
  const due = met
    .filter((id) => learner.isDue(id, now))
    .sort((a, b) => learner.recall(a, now) - learner.recall(b, now));
  const shaky = met.filter((id) => !due.includes(id) && !learner.known(id));
  const fresh = all.filter((id) => !learner.introduced(id) && isOpen(id, input)).slice(0, NEW);
  const first = [...due, ...shaky].slice(0, ROUND - 2 * fresh.length);
  const rested = met
    .filter((id) => !due.includes(id) && !shaky.includes(id))
    .slice(0, ROUND - 2 * fresh.length - first.length);
  return [
    ...first.map((skill) => ({ skill, fresh: false, practice: false })),
    ...fresh.map((skill) => ({ skill, fresh: true, practice: false })),
    ...rested.map((skill) => ({ skill, fresh: false, practice: false })),
    ...fresh.map((skill) => ({ skill, fresh: false, practice: true })),
  ];
}
