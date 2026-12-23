import { recordAttempt } from '../app/state';
import type { SkillDef } from '../engine/skills/types';
import type { DrillResult } from './types';

/** Writes a finished drill into the practice log: the try itself, then what it showed about other skills. */
export async function keepResult(
  def: SkillDef,
  result: DrillResult,
  more: { session?: string; practice?: boolean } = {},
): Promise<void> {
  const session = more.session ? { session: more.session } : {};
  await recordAttempt({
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
    ...(more.practice ? { practice: true } : {}),
  });
  for (const extra of result.also ?? []) {
    await recordAttempt({
      skill: extra.skill,
      correct: extra.correct,
      grade: extra.correct ? 3 : 1,
      drill: `inside:${def.drill}`,
      ...session,
      practice: true,
      ...(extra.expected !== undefined ? { expected: extra.expected } : {}),
      ...(extra.got !== undefined ? { got: extra.got } : {}),
    });
  }
}
