// What the map says about a skill in words.

import { whenPhrase } from '../../app/format';
import { today } from '../../app/state';
import type { Field, Island } from '../../engine/map';
import { startOfDay } from '../../engine/schedule/scheduler';
import { isOpen } from '../../engine/session/planner';
import type { Catalog } from '../../engine/skills/catalog';
import type { Learner } from '../../engine/skills/learner';
import type { Area, SkillDef } from '../../engine/skills/types';
import type { Tone } from '../../ui/PageTop';

/** The colour of an island: that of the part of the app its skills are practised in. */
export const TONE: Readonly<Record<Area, Tone>> = {
  song: 'rust',
  reading: 'main',
  keys: 'main',
  rhythm: 'slate',
  ear: 'slate',
  voice: 'sage',
  guitar: 'rust',
  theory: 'gilt',
};

const STATE = { ahead: 'not met yet', met: 'on the way', known: 'known' } as const;
const MARK = { gap: 'found to be missing', due: 'due again' } as const;

/** How sure the app is. It is never quite sure, whatever rounding would make of it. */
export const percent = (share: number) =>
  `${share <= 0 || share >= 1 ? share * 100 : Math.min(99, Math.max(1, Math.round(share * 100)))}%`;

/** "Known, 96%, due again". */
export function fieldSays({ state, share, mark, isNext }: Field): string {
  return [
    STATE[state],
    state !== 'ahead' && percent(share),
    mark && MARK[mark],
    isNext && 'you are here',
  ]
    .filter(Boolean)
    .join(', ');
}

/** "5 of 8 known". */
export const islandSays = ({ fields }: Island) =>
  `${fields.filter((f) => f.state === 'known').length} of ${fields.length} known`;

/** Why a skill is where it is, and when it comes back. */
export function skillSays(
  id: string,
  input: { learner: Learner; catalog: Catalog; now: Date; can: (def: SkillDef) => boolean },
): string {
  const { learner, now } = input;
  const state = learner.get(id);
  if (!state)
    return isOpen(id, input)
      ? 'Not met yet. Nothing stands in its way.'
      : 'Not met yet. In sessions it waits until what it rests on is there. You can try it now all the same.';
  const known = learner.known(id);
  const due = learner.dueDay(id);
  const comes =
    due === null
      ? ''
      : due <= today()
        ? ' It is due again now.'
        : ` It comes back ${whenPhrase(startOfDay(due), now)}.`;
  const missed = state.missesInARow;
  if (known)
    return `Known.${missed > 0 ? ' It went wrong the last time, but one slip does not undo it.' : ''}${comes}`;
  const why =
    missed >= 2
      ? 'It went wrong the last times.'
      : missed === 1
        ? 'It went wrong the last time.'
        : 'It has gone right, but not often enough yet to be more than luck.';
  return `On the way. ${why}${comes}`;
}
