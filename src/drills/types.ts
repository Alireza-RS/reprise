import type { Grade } from '../engine/schedule/scheduler';
import type { SkillDef } from '../engine/skills/types';

/** What a drill reports when it is finished. */
export interface DrillResult {
  correct: boolean;
  grade: Grade;
  /** Time taken, in milliseconds. */
  ms: number;
  source?: string;
  expected?: string | number;
  got?: string | number;
  wrong?: number;
  total?: number;
  cents?: number;
  level?: number;
  /** Evidence about other skills that came out of this drill, such as a note missed inside a passage. */
  also?: { skill: string; correct: boolean; expected?: string | number; got?: string | number }[];
}

export interface DrillProps {
  def: SkillDef;
  /** True the first time the skill is shown: teach before testing. */
  fresh: boolean;
  onDone: (result: DrillResult) => void;
}
