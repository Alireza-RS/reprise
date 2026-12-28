// One question of a lesson, with its answers in an order of their own.

import { asShown, type Lesson } from '../../content/lessons';
import { optionOrder } from '../../content/lessons/ask';
import { Lines, Named } from '../farsi';
import { Fold } from '../Fold';
import { rem } from '../rem';
import { InShort, useOrder } from './Text';
import { both, GO_OVER, joined, RIGHT } from './words';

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
  const { prompt, options, answer } = asShown(lesson).questions[number]!;
  const key = `${lesson.id}:${number}:${props.times}`;
  const order = useOrder(() => optionOrder(lesson.questions[number]!, key), key);
  const over = picked !== null;
  return (
    <>
      <p class="prompt" data-testid="question" data-number={number} style={{ maxWidth: rem(34) }}>
        <Named of={prompt} isSentence />
      </p>
      <div class="stackanswers">
        {order.map((i) => {
          const right = i === answer;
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
                <Named of={options[i]!} isSentence />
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
  const { answer, explain, because } = asShown(lesson).questions[number]!;
  const correct = picked === answer;
  const why = !correct && because?.[picked];
  return (
    <>
      {why && both(why)[1] && (
        <p data-testid="because">
          <Named of={why} isSentence />
        </p>
      )}
      <Lines of={correct ? joined(RIGHT, both(explain)) : explain} />
      {!correct && (
        <Fold name={`go-over/${lesson.id}/${number}`} class="take-apart" data-testid="go-over">
          <summary>
            <Named of={GO_OVER} />
          </summary>
          <InShort lesson={lesson} heading={false} />
        </Fold>
      )}
    </>
  );
}
