import { recordAttempt } from '../app/state';
import type { SkillDef } from '../engine/skills/types';
import { attemptsOf, type Circumstances } from './attempts';
import type { DrillResult } from './types';

/** Writes a finished drill into the practice log. */
export async function keepResult(
  def: SkillDef,
  result: DrillResult,
  more: Circumstances = {},
): Promise<void> {
  for (const attempt of attemptsOf(def, result, more)) await recordAttempt(attempt);
}
