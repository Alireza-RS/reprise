import type { Grade } from '../schedule/scheduler';

export type Area =
  'theory' | 'reading' | 'keys' | 'signs' | 'rhythm' | 'song' | 'voice' | 'ear' | 'guitar';

export const AREAS: readonly Area[] = [
  'song',
  'reading',
  'keys',
  'signs',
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
  signs: 'Signs',
  rhythm: 'Rhythm',
  voice: 'Voice',
  ear: 'Ear',
  guitar: 'Guitar',
  theory: 'Lessons',
};

/**
 * What a drill needs in order to run:
 *  - none: buttons only
 *  - note: any way of playing a note (cable, microphone or the on-screen keys)
 *  - tap: any way of marking a moment (a key, a tap, a note)
 *  - mic: the microphone (singing, guitar)
 *  - several: more than one key at once (the cable, or the microphone where the learner lets it)
 *  - cable: the MIDI cable (chords with a melody)
 */
export type InputNeed = 'none' | 'note' | 'tap' | 'mic' | 'several' | 'cable';

export interface SkillDef {
  id: string;
  area: Area;
  /**
   * What it is called while it asks, where its title would be the answer: "Read a note on the
   * treble staff".
   */
  asks?: string;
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

/** Whether a skill lives in the ear alone. Without sound there is nothing left of it. */
export const isHeard = (def: SkillDef): boolean => def.area === 'ear';

/** Whether a skill is practised by singing, which not everybody can do wherever they are. */
export const isSung = (def: SkillDef): boolean =>
  def.area === 'voice' || def.drill === 'sing-chunk';

/** Whether a skill needs the guitar itself in the hands, which is not always there. Finding a note can be tapped. */
export const isStrummed = (def: SkillDef): boolean => def.area === 'guitar' && def.needs === 'mic';

/** One note of a passage: how often it was asked for, and how often another key was pressed for it. */
export interface NoteInside {
  /** The skill of finding it, such as "keys.treble.67". */
  skill: string;
  of: number;
  missed: number;
  /** The keys that were pressed instead, one for each miss, in the order they came. */
  got?: readonly number[];
}

/** How many notes there were of a kind, and how many of them went wrong. */
export type Share = readonly [of: number, missed: number];

/** The notes of a passage by the way the hand reaches them: from the key beside, or over a distance. */
export interface ByMove {
  step: Share;
  jump: Share;
}

/** What a time through a passage shows beyond its mark. */
export interface PassageDetail {
  /** Its notes one by one. */
  inside?: readonly NoteInside[];
  /** How the hand came to them. */
  moves?: ByMove;
  /** The bar of every note that went wrong: a bar with three of them is named three times. */
  bars?: readonly number[];
  /** What the slips had in common, by name, such as "long-cut-short" or "sags". Empty when nothing stood out. */
  seen?: readonly string[];
}

/** What is stored for each try at a skill. */
export interface AttemptData extends PassageDetail {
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
  /** On what it was tried, where one skill is practised on many things: a line, by the name of its song and the tick it begins on. */
  on?: string;
  /** True for extra tries inside a session after a miss. They never move the schedule. */
  practice?: boolean;
  /** The answer did not stand above the question, as it did up to 1.22.0 where a note was asked for. */
  unaided?: boolean;
  /** Only these bars of the passage were played, first and last. It says nothing about the whole. */
  part?: readonly [number, number];
  /**
   * A try at a level beyond what the skill asks for, made by choice. It
   * counts when it was right. When it went wrong, it says nothing against the skill.
   */
  beyond?: boolean;
  /** What was taken for what in a round of questions: pairs of the right answer and the one given. */
  mixed?: readonly (readonly [string, string])[];
}

/**
 * Written when the app has found what lies behind a skill that went wrong,
 * so that it can look on the next days whether it holds.
 */
export interface GapData {
  day: string;
  /** What went wrong. */
  skill: string;
  /** What was missing underneath it. The same skill when everything underneath held. */
  root: string;
  /** What the wrong answers had in common, by the name of the pattern. */
  rule?: string;
  /** The skills it showed on, where that is not the two above. */
  on?: readonly string[];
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
