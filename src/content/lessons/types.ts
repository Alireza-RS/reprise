// The shape of a lesson.
//
// A lesson is an argument, not a list of facts. It opens with something that
// needs explaining, takes it apart in small steps, each resting on the one
// before, and lets the learner hear or move the thing at the step where it
// matters. Then the whole chain is shown on one screen, the learner explains
// it in their own words, and questions test whether it can be used, not only
// repeated.
//
// Text is plain, with *stars* around a word that carries the stress.

/** A question to think about before a step is shown. It is never marked. */
export interface Guess {
  prompt: string;
  options: string[];
  /** Index of the option that turns out to be right. The step itself says why. */
  answer: number;
  /** See LessonQuestion. */
  inOrder?: boolean;
}

export interface LessonStep {
  /** What this step settles, as a statement. */
  title: string;
  guess?: Guess;
  text: string[];
  /** The demonstration drawn here, and what to try in it. */
  demo?: string;
  hint?: string;
  /** What the demonstration showed. */
  after?: string[];
  /**
   * The part of the app this step is about, by its place on the Roadmap. While
   * that part is not built yet, the screen says so here, and then it leads there.
   */
  describes?: string;
}

export interface LessonQuestion {
  prompt: string;
  options: string[];
  /** Index of the right option. */
  answer: number;
  /**
   * Answers are shown shuffled, except numbers that go up. Set this where an
   * order in words has to be kept as well ("once", "twice", "three times").
   */
  inOrder?: boolean;
  /** Why that is right. Shown after answering, right or wrong. */
  explain: string;
  /**
   * For each option, the thought that leads there and where it goes wrong.
   * Empty for the right one, and wherever there is nothing useful to say.
   */
  because?: string[];
}

export interface Source {
  text: string;
  /** Where to find it: a DOI, without the address in front. */
  doi?: string;
}

export interface Lesson {
  id: string;
  title: string;
  /** A word for maps. */
  short: string;
  /** One line for lists and for the "why" link under a drill. */
  gist: string;
  /** The puzzle the lesson sets out to solve. */
  opening: string;
  steps: LessonStep[];
  /** The whole argument in a few lines, each following from the one before. */
  chain: string[];
  /** Saying it back in one's own words, and what a full explanation has in it. */
  say: { prompt: string; points: string[] };
  /** At least three. One is asked after reading, and later reviews go round them. */
  questions: LessonQuestion[];
  /** Where the story above stops being exact, or is still argued about. */
  limits?: string;
  sources?: Source[];
  /** Lessons this one builds on. */
  builds: string[];
}
