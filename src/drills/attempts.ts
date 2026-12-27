import type { AttemptData, SkillDef } from '../engine/skills/types';
import type { DrillResult } from './types';

/** What the record is told besides the result itself. */
export interface Circumstances {
  session?: string;
  /** An extra try, that must not move the schedule. */
  practice?: boolean;
  /** Only these bars of a passage were played. */
  part?: readonly [number, number];
}

/** What a finished drill comes to in the practice log: the try itself, then what it showed about other skills. */
export function attemptsOf(
  def: SkillDef,
  result: DrillResult,
  more: Circumstances = {},
): Omit<AttemptData, 'day'>[] {
  const session = more.session ? { session: more.session } : {};
  const { inside, moves, bars, seen } = result;
  const itself: Omit<AttemptData, 'day'> = {
    skill: def.id,
    correct: result.correct,
    grade: result.grade,
    drill: def.drill,
    ms: Math.round(result.ms),
    ...session,
    ...(result.source ? { source: result.source } : {}),
    ...(result.expected !== undefined ? { expected: result.expected } : {}),
    ...(result.got !== undefined ? { got: result.got } : {}),
    ...(result.wrong !== undefined ? { wrong: result.wrong, total: result.total ?? 0 } : {}),
    ...(result.cents !== undefined ? { cents: result.cents } : {}),
    ...(result.level !== undefined ? { level: result.level } : {}),
    ...(result.item !== undefined ? { item: result.item } : {}),
    ...(result.on ? { on: result.on } : {}),
    ...(result.beyond ? { beyond: true } : {}),
    ...(result.mixed && result.mixed.length > 0 ? { mixed: result.mixed } : {}),
    ...(more.practice ? { practice: true } : {}),
    ...(def.asks ? { unaided: true } : {}),
    ...(more.part ? { part: more.part } : {}),
    ...(inside ? { inside } : {}),
    ...(moves ? { moves } : {}),
    ...(bars ? { bars } : {}),
    ...(seen ? { seen } : {}),
  };
  const others = (result.also ?? []).map((extra): Omit<AttemptData, 'day'> => ({
    skill: extra.skill,
    correct: extra.correct,
    grade: extra.correct ? 3 : 1,
    drill: `inside:${def.drill}`,
    ...session,
    practice: true,
    ...(extra.expected !== undefined ? { expected: extra.expected } : {}),
    ...(extra.got !== undefined ? { got: extra.got } : {}),
  }));
  return [itself, ...others];
}
