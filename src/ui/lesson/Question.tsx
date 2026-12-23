// One question of a lesson, with its answers in an order of their own.

import type { Lesson } from '../../content/lessons';
import { optionOrder } from '../../content/lessons/ask';
import { rem } from '../rem';
import { InShort, Rich, useOrder } from './Text';

export function Question(props: {
  lesson: Lesson;
  /** Which of its questions. */
  number: number;
  /** How often it has been asked before: the answers change places each time. */
  times: number;
  picked: number | null;
  onPick: (option: number) => void;
}) {
  const { lesson, number, picked } = props;
  const question = lesson.questions[number]!;
  const key = `${lesson.id}:${number}:${props.times}`;
  const order = useOrder(() => optionOrder(question, key), key);
  const over = picked !== null;
  return (
    <>
      <p class="prompt" data-testid="question" data-number={number} style={{ maxWidth: rem(34) }}>
        <Rich text={question.prompt} />
      </p>
      <div class="stackanswers">
        {order.map((i) => {
          const right = i === question.answer;
          return (
            <button
              type="button"
              class={`choice wide${over && right ? ' right' : ''}${picked === i && !right ? ' wrong' : ''}`}
              data-testid={`option-${i}`}
              data-right={right ? 'yes' : 'no'}
              disabled={over}
              onClick={() => props.onPick(i)}
            >
              <span>
                <Rich text={question.options[i]!} />
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

/** What is said after an answer: the thought behind a wrong one, why the right one is right, and the lesson. */
export function Explanation(props: { lesson: Lesson; number: number; picked: number }) {
  const { lesson, number, picked } = props;
  const question = lesson.questions[number]!;
  const correct = picked === question.answer;
  const because = correct ? undefined : question.because?.[picked];
  return (
    <>
      {because && (
        <p data-testid="because">
          <Rich text={because} />
        </p>
      )}
      <p>
        {correct ? 'Right. ' : ''}
        <Rich text={question.explain} />
      </p>
      {!correct && (
        <details class="take-apart" data-testid="go-over">
          <summary>Go over the argument</summary>
          <InShort lesson={lesson} heading={false} />
        </details>
      )}
    </>
  );
}
