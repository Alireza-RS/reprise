// The shape of a lesson.
//
// A lesson is an argument, not a list of facts. It opens with something that
// needs explaining, takes it apart in small steps, each resting on the one
// before, and lets the learner hear or move the thing at the step where it
// matters. Then the whole chain is shown on one screen, the learner explains
// it in their own words, and questions test whether it can be used, not only
// repeated.
//
// Text is plain, with *stars* around a word that carries the stress. A lesson
// that is read in Farsi first has every text in both languages.

import type { Both, Verse } from '../../app/farsi';

/** A question to think about before a step is shown. It is never marked. */
export interface Guess<Text = string> {
  prompt: Text;
  options: Text[];
  /** Index of the option that turns out to be right. The step itself says why. */
  answer: number;
  /** See LessonQuestion. */
  inOrder?: boolean;
}

export interface LessonStep<Text = string> {
  /** What this step settles, as a statement. */
  title: Text;
  guess?: Guess<Text>;
  text: Text[];
  /** The demonstration drawn here, and what to try in it. */
  demo?: string;
  hint?: Text;
  /** What the demonstration showed. */
  after?: Text[];
  /**
   * The part of the app this step is about, by its place on the Roadmap. While
   * that part is not built yet, the screen says so here, and then it leads there.
   */
  describes?: string;
}

export interface LessonQuestion<Text = string> {
  prompt: Text;
  options: Text[];
  /** Index of the right option. */
  answer: number;
  /**
   * Answers are shown shuffled, except numbers that go up. Set this where an
   * order in words has to be kept as well ("once", "twice", "three times").
   */
  inOrder?: boolean;
  /** Why that is right. Shown after answering, right or wrong. */
  explain: Text;
  /**
   * For each option, the thought that leads there and where it goes wrong.
   * Empty for the right one, and wherever there is nothing useful to say.
   */
  because?: Text[];
}

export interface Source {
  text: string;
  /** The same in Farsi, where it is a Farsi one. */
  farsi?: string;
  /** Where to find it: a DOI, without the address in front, or the address of a page. */
  doi?: string;
  url?: string;
}

interface Told<Text> {
  id: string;
  title: Text;
  /** A word for maps. */
  short: Text;
  /** One line for lists and for the "why" link under a drill. */
  gist: Text;
  /** The puzzle the lesson sets out to solve. */
  opening: Text;
  steps: LessonStep<Text>[];
  /** The whole argument in a few lines, each following from the one before. */
  chain: Text[];
  /** Saying it back in one's own words, and what a full explanation has in it. */
  say: { prompt: Text; points: Text[] };
  /** At least three. One is asked after reading, and later reviews go round them. */
  questions: LessonQuestion<Text>[];
  /** Where the story above stops being exact, or is still argued about. */
  limits?: Text;
  sources?: Source[];
  /** Lessons this one builds on. */
  builds: string[];
}

/** A lesson that is read in Farsi, with the English under it, and the line of a poet over it. */
export interface LessonInFarsi extends Told<Both> {
  beyt: Verse;
}

export interface Lesson extends Told<string> {
  /** This lesson as it is shown, if it is one of those that are read in Farsi. */
  farsi?: LessonInFarsi;
}

/** Any lesson as it is shown: a text of it is in English, or in both languages. */
export type LessonShown = Told<Both | string>;
/** What is shown of a lesson. */
export const asShown = (lesson: Lesson): LessonShown => lesson.farsi ?? lesson;
