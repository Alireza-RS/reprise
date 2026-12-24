import type { Grade } from '../schedule/scheduler';

export type Area = 'theory' | 'reading' | 'keys' | 'rhythm' | 'song' | 'voice' | 'ear' | 'guitar';

export const AREAS: readonly Area[] = [
  'song',
  'reading',
  'keys',
  'rhythm',
  'voice',
  'ear',
  'guitar',
  'theory',
];

export const AREA_LABEL: Readonly<Record<Area, string>> = {
  song: 'Songs',
  reading: 'Reading notes',
  keys: 'Finding keys',
  rhythm: 'Rhythm',
  voice: 'Voice',
  ear: 'Ear',
  guitar: 'Guitar',
  theory: 'Why it works',
};

/**
 * What a drill needs in order to run:
 *  - none: buttons only
 *  - note: any way of playing a note (cable, microphone or the on-screen keys)
 *  - tap: any way of marking a moment (a key, a tap, a note)
 *  - mic: the microphone (singing, guitar)
 *  - cable: the MIDI cable (two hands, chords with a melody)
 */
export type InputNeed = 'none' | 'note' | 'tap' | 'mic' | 'cable';

export interface SkillDef {
  id: string;
  area: Area;
  /** Full sentence fragment: "Read E on the treble staff". */
  title: string;
  /** A few characters for maps and lists: "E4". */
  short: string;
  /** Which drill practises it. */
  drill: string;
  params: Record<string, unknown>;
  /** Skills this one rests on. Used to order new material and to look for gaps; nothing is locked by them. */
  prereqs: string[];
  /** Lesson that explains it from first principles. */
  why: string;
  /** Number of equally likely answers, for the guess rate. 0 when guessing is not possible. */
  options: number;
  /** Rough time one attempt takes, for filling a session. */
  seconds: number;
  needs: InputNeed;
}

/** Whether a skill is practised by singing, which not everybody can do wherever they are. */
export const isSung = (def: SkillDef): boolean =>
  def.area === 'voice' || def.drill === 'sing-chunk';

/** What is stored for each try at a skill. */
export interface AttemptData {
  skill: string;
  correct: boolean;
  grade: Grade;
  /** The learner's day, "YYYY-MM-DD" with the day starting at four in the morning. */
  day: string;
  drill: string;
  /** Time taken to answer, in milliseconds. */
  ms?: number;
  session?: string;
  /** midi, mic, screen or keys. */
  source?: string;
  expected?: string | number;
  got?: string | number;
  /** Wrong notes or taps inside a longer drill, and how many there were in all. */
  wrong?: number;
  total?: number;
  cents?: number;
  /**
   * The level the try was made at, where a drill has one: beats per minute,
   * changes per minute. It counts as reached only when the try was right.
   */
  level?: number;
  /** Which question was asked, where a skill has several: its place in the lesson's list. */
  item?: number;
  /** True for extra tries inside a session after a miss. They never move the schedule. */
  practice?: boolean;
}

/** Written each time a step of a lesson has been read. */
export interface LessonData {
  lesson: string;
  /** How many of its steps have been read. Older entries lack it: they come from lessons that had none. */
  step?: number;
}

/** Written when the learner has explained a lesson in their own words. */
export interface ExplainData {
  lesson: string;
  /** What they wrote, if they wrote it down. */
  text?: string;
  /** How many of the points of a full explanation they found in their own. */
  points: number;
  of: number;
}

/**
 * Written when the notes of a song have been changed. Parts are named without
 * the song ("notes.1-2"), each with a sign made from its notes.
 */
export interface SongChange {
  song: string;
  /** The parts that are gone or have other notes now, with the sign of the notes they had. */
  was: Record<string, string>;
  /** The parts that are new or have other notes than before, with the sign of those. */
  is: Record<string, string>;
}

export interface SessionData {
  id: string;
  day: string;
  seconds: number;
  attempts: number;
  right: number;
  newSkills: number;
}
