// What the app has found out about how fast things fade for this learner, in words.

import { ENOUGH, KINDS, type Kind } from '../../engine/schedule/pace';
import type { Learner } from '../../engine/skills/learner';

const NAMES: Record<Kind, string> = {
  notes: 'Notes',
  passages: 'Passages',
  others: 'Everything else',
};
const ONE = ['seems', 'it comes back sooner', 'it can wait longer'] as const;
const MANY = ['seem', 'they come back sooner', 'they can wait longer'] as const;

/** To the nearest ten in a hundred: it is not known any better than that. */
const inTens = (speed: number) => Math.round((speed - 1) * 10) * 10;

function saysOf(name: string, off: number, [seem, sooner, longer]: typeof ONE | typeof MANY) {
  if (off === 0) return `${name} ${seem} to fade about as fast as for most people.`;
  return off > 0
    ? `${name} ${seem} to fade about ${off}% faster for you than for most people, so ${sooner}.`
    : `${name} ${seem} to fade about ${-off}% more slowly for you than for most people, so ${longer}.`;
}

/** How the waits between reviews are worked out at the moment. */
export function paceSays(learner: Learner, isOn: boolean): string {
  if (!isOn) return 'The waits go by how fast most people forget.';
  const { paces } = learner;
  if (!paces) {
    const so = learner.recalledLater();
    const times = so === 1 ? 'once' : `${so} times`;
    return `The waits start out from how fast most people forget. Once you have answered ${ENOUGH} times on a later day, they begin to follow how fast you do.${so > 0 ? ` So far you have answered ${times}.` : ''}`;
  }
  const offs = KINDS.map((kind) => inTens(paces[kind].speed));
  const said = offs.every((off) => off === offs[0])
    ? [saysOf('What you learn', offs[0]!, ONE)]
    : KINDS.map((kind, i) => saysOf(NAMES[kind], offs[i]!, kind === 'others' ? ONE : MANY));
  return `The waits follow your own memory, going by ${paces.from} answers on a later day. ${said.join(' ')}`;
}
