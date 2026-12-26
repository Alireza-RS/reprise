import type { Grade } from '../engine/schedule/scheduler';
import type { PassageDetail, SkillDef } from '../engine/skills/types';

/** What a drill reports when it is finished. */
export interface DrillResult extends PassageDetail {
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
  /** Which question was asked, for a lesson that has several. */
  item?: number;
  /** On what it was tried, for a skill that is practised on many things: a line of a song. */
  on?: string;
  /** Tried at a level beyond what the skill asks for. */
  beyond?: boolean;
  /** What was taken for what in a round of questions: the right answer, then the one given. */
  mixed?: readonly (readonly [string, string])[];
  /** How far a lesson was read, in steps: from how many to how many, of how many. */
  read?: { from: number; to: number; of: number };
  /** Nothing was asked, so there is nothing to log as a try: part of a lesson, read. */
  unmarked?: boolean;
  /** Evidence about other skills that came out of this drill, such as a note missed inside a passage. */
  also?: { skill: string; correct: boolean; expected?: string | number; got?: string | number }[];
}

export interface DrillProps {
  def: SkillDef;
  /** True the first time the skill is shown: teach before testing. */
  fresh: boolean;
  /** For a lesson brought in because something went wrong: its argument in short, then a question. */
  inShort?: boolean;
  /** Take on only as much of a lesson as a session has room for. */
  inParts?: boolean;
  onDone: (result: DrillResult) => void;
}
