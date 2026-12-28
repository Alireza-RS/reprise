// A lesson that is read in Farsi as all others are kept: in English, with the Farsi in it.

import type { Both } from '../../app/farsi';
import type { Lesson, LessonInFarsi } from './types';

const english = ([, en]: Both): string => en;

/** The English of a lesson, for whatever reads its texts and shows none of them in Farsi. */
export function inEnglish(farsi: LessonInFarsi): Lesson {
  const { id, steps, say, questions, limits, sources, builds } = farsi;
  const all = (texts: readonly Both[]) => texts.map(english);
  return {
    id,
    title: english(farsi.title),
    short: english(farsi.short),
    gist: english(farsi.gist),
    opening: english(farsi.opening),
    steps: steps.map(({ title, guess, text, demo, hint, after }) => ({
      title: english(title),
      ...(guess && {
        guess: { ...guess, prompt: english(guess.prompt), options: all(guess.options) },
      }),
      text: all(text),
      ...(demo && { demo }),
      ...(hint && { hint: english(hint) }),
      ...(after && { after: all(after) }),
    })),
    chain: all(farsi.chain),
    say: { prompt: english(say.prompt), points: all(say.points) },
    questions: questions.map(({ prompt, options, answer, explain, because }) => ({
      prompt: english(prompt),
      options: all(options),
      answer,
      explain: english(explain),
      ...(because && { because: all(because) }),
    })),
    ...(limits && { limits: english(limits) }),
    ...(sources && { sources }),
    builds,
    farsi,
  };
}
