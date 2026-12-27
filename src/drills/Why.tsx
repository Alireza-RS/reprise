import { useRef, useState } from 'preact/hooks';
import { feedbackSound } from '../audio/engine';
import { learner, prefs } from '../app/state';
import { lessonById, type Lesson } from '../content/lessons';
import { nextQuestion } from '../content/lessons/ask';
import { PART_SECONDS, nextPart } from '../content/lessons/parts';
import { gradeAnswer } from '../engine/session/grade';
import { Named } from '../ui/farsi';
import { Explanation, Question } from '../ui/lesson/Question';
import { Reader } from '../ui/lesson/Reader';
import { InItsOwn, InShort } from '../ui/lesson/Text';
import { ASK_ME, GO_OVER_FIRST } from '../ui/lesson/words';
import { Outcome } from './common';
import type { DrillProps, DrillResult } from './types';

/** One question about a lesson, and what is said after the answer. Never the question asked last. */
export function AskAbout(props: {
  lesson: Lesson;
  /** Offer the argument in short beside the question. Not to somebody who has just had it on the screen. */
  help: boolean;
  onDone: (result: DrillResult) => void;
}) {
  const { lesson } = props;
  const [ask] = useState(() => {
    const asked = learner().get(`theory.${lesson.id}`)?.asked;
    const number = nextQuestion(lesson.questions.length, asked);
    return { number, times: asked?.get(number)?.times ?? 0, at: performance.now() };
  });
  const [help, setHelp] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const result = useRef<DrillResult | null>(null);
  const question = lesson.questions[ask.number]!;

  const answer = (index: number) => {
    if (picked !== null) return;
    const correct = index === question.answer;
    result.current = {
      correct,
      // Reading a question takes longer than naming a note; speed is not judged here.
      grade: gradeAnswer(correct, 0, learner().medianMs('why')),
      ms: performance.now() - ask.at,
      expected: question.options[question.answer]!,
      got: question.options[index]!,
      item: ask.number,
      source: 'screen',
    };
    setPicked(index);
    feedbackSound(correct);
  };

  return (
    <>
      {help && <InShort lesson={lesson} />}
      <Question
        lesson={lesson}
        number={ask.number}
        times={ask.times}
        picked={picked}
        onPick={answer}
      />
      {props.help && !help && picked === null && (
        <button type="button" class="quiet" data-testid="read-again" onClick={() => setHelp(true)}>
          <Named of={GO_OVER_FIRST} />
        </button>
      )}
      {picked !== null && result.current && (
        <Outcome result={result.current} auto={false} onNext={() => props.onDone(result.current!)}>
          <Explanation lesson={lesson} number={ask.number} picked={picked} />
        </Outcome>
      )}
    </>
  );
}

/**
 * A "why". The first time, the lesson is read from where it was left, and its
 * end asks for the learner's own explanation before a question. After that, a
 * review is one question.
 */
export function Why({ def, fresh, inShort, inParts, onDone }: DrillProps) {
  const lesson = lessonById(def.params.lesson as string);
  const [start] = useState(() => {
    const from = lesson ? Math.min(learner().stepsRead(lesson.id), lesson.steps.length) : 0;
    // The same length as the session was planned with.
    const room = prefs.value.lessonSeconds || PART_SECONDS;
    return {
      from,
      part: lesson && inParts ? nextPart(lesson, from, room) : null,
      at: performance.now(),
    };
  });
  const [reading, setReading] = useState(fresh || !!inShort);
  if (!lesson) return <p>This lesson does not exist.</p>;
  const of = lesson.steps.length;

  /** Left before its end: there is nothing to mark, only how far the reading came. */
  const leave = (to: number) =>
    onDone({
      correct: true,
      grade: 3,
      ms: performance.now() - start.at,
      unmarked: true,
      read: { from: start.from, to, of },
    });

  return (
    <InItsOwn lesson={lesson}>
      <div class="drill" data-testid="drill-why" data-phase={reading ? 'read' : 'ask'}>
        {!reading ? (
          <AskAbout
            lesson={lesson}
            help={!fresh && !inShort}
            onDone={(result) =>
              onDone(fresh ? { ...result, read: { from: start.from, to: of, of } } : result)
            }
          />
        ) : fresh ? (
          <Reader
            lesson={lesson}
            from={start.from}
            part={start.part}
            {...(inParts ? { onLeave: leave } : {})}
            onEnd={() => setReading(false)}
          />
        ) : (
          <>
            <InShort lesson={lesson} />
            <button
              type="button"
              class="primary"
              data-testid="try-it"
              onClick={() => setReading(false)}
            >
              <Named of={ASK_ME} />
            </button>
          </>
        )}
      </div>
    </InItsOwn>
  );
}
