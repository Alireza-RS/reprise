// Reading a lesson for the first time: one step on the screen after another,
// a guess before the steps that are worth guessing at, and at the end the
// learner's own explanation before the app's.
//
// How far it has been read is written into the record at every step, so a
// lesson can be left at any point and goes on from there.

import { useEffect, useRef, useState } from 'preact/hooks';
import { bringToTop } from '../../app/scroll';
import { record } from '../../app/state';
import { lessonMinutes, type LessonPart } from '../../content/lessons/parts';
import { optionOrder } from '../../content/lessons/ask';
import { asShown, type Lesson, type LessonStep } from '../../content/lessons';
import type { Both } from '../../app/farsi';
import { Lines, Named, spoken, useFarsi } from '../farsi';
import {
  ChainOfThought,
  FoldedSteps,
  Footing,
  InYourWords,
  StepDots,
  StepFrame,
  StepText,
  useOrder,
} from './Text';
import {
  ASK_ME,
  both,
  COMPARE,
  ENOUGH,
  GUESS,
  guessedRight,
  guessedWrong,
  HAS_THESE,
  HAVE_READ,
  IN_SHORT,
  inAll,
  JUST_SHOW,
  LAST,
  NOW_YOU,
  ONWARD,
  READ_ON,
  SAY_HOW,
  SKIP,
  SO_FAR,
  stepOf,
  THE_END,
  TICK,
  TO_PRACTICE,
  YOUR_EXPLANATION,
  YOUR_WORDS,
} from './words';

/** A step that opens with a question to think about. Nothing here is marked or written down. */
function GuessFirst(props: { lesson: Lesson; number: number; onPick: (option: number) => void }) {
  const { prompt, options } = asShown(props.lesson).steps[props.number - 1]!.guess!;
  const key = `${props.lesson.id}:guess:${props.number}`;
  const order = useOrder(() => optionOrder(props.lesson.steps[props.number - 1]!.guess!, key), key);
  return (
    <div class="guess" data-testid="guess">
      <p class="label">
        <Named of={GUESS} />
      </p>
      <Lines class="guess-prompt" of={prompt} />
      <div class="stack">
        {order.map((i) => (
          <button
            type="button"
            class="choice wide"
            data-testid={`guess-${i}`}
            onClick={() => props.onPick(i)}
          >
            <Named of={options[i]!} isSentence />
          </button>
        ))}
      </div>
      <button
        type="button"
        class="quiet"
        data-testid="guess-skip"
        onClick={() => props.onPick(NOT_GUESSED)}
      >
        <Named of={JUST_SHOW} />
      </button>
    </div>
  );
}

const NOT_GUESSED = -1;

function GuessResult(props: { step: LessonStep<Both | string>; picked: number }) {
  const { prompt, options, answer } = props.step.guess!;
  const [right, picked] = [both(options[answer]!), both(options[props.picked] ?? '')];
  return (
    <div class="guess-result" data-testid="guess-result">
      <Lines class="guess-prompt" of={prompt} />
      <Lines
        of={
          props.picked === NOT_GUESSED
            ? [`${right[0]}.`, `${right[1]}.`]
            : props.picked === answer
              ? guessedRight(right)
              : guessedWrong(picked, right)
        }
      />
    </div>
  );
}

/** The learner explains the lesson, then holds their explanation against a full one. */
function SayItBack(props: { lesson: Lesson; onEnd: () => void }) {
  const { lesson } = props;
  const { say } = asShown(lesson);
  const isFarsi = useFarsi();
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<'say' | 'compare' | 'skipped'>('say');
  const [found, setFound] = useState<ReadonlySet<number>>(new Set());
  const top = useRef<HTMLElement>(null);
  const said = text.trim();

  const keep = (points: number) =>
    record('explain', {
      lesson: lesson.id,
      ...(said ? { text: said } : {}),
      points,
      of: say.points.length,
    });

  const show = (next: 'compare' | 'skipped') => {
    // Kept at once, so that closing the app here does not lose what was written.
    if (next === 'compare' && said) void keep(0);
    setPhase(next);
  };
  useEffect(() => {
    if (phase !== 'say' && top.current) bringToTop(top.current);
  }, [phase]);

  if (phase === 'say') {
    return (
      <section class="lesson-end" data-testid="say-it-back">
        <p class="label">
          <Named of={NOW_YOU} />
        </p>
        <h3>
          <Named of={say.prompt} isSentence />
        </h3>
        <Lines of={SAY_HOW} />
        <textarea
          class="say-text"
          rows={5}
          dir="auto"
          data-testid="say-text"
          aria-label={isFarsi ? spoken(YOUR_EXPLANATION) : YOUR_EXPLANATION[1]}
          value={text}
          onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
        />
        <div class="row">
          <button
            type="button"
            class="primary"
            data-testid="say-done"
            onClick={() => show('compare')}
          >
            <Named of={COMPARE} />
          </button>
          <button
            type="button"
            class="quiet"
            data-testid="say-skip"
            onClick={() => show('skipped')}
          >
            <Named of={SKIP} />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section class="lesson-end" data-testid="lesson-end" ref={top}>
      {phase === 'compare' && (
        <>
          {said && <InYourWords heading={YOUR_WORDS} text={said} />}
          <h3>
            <Named of={HAS_THESE} />
          </h3>
          <Lines of={TICK} />
          <ul class="say-points">
            {say.points.map((point, i) => (
              <li>
                <label>
                  <input
                    type="checkbox"
                    data-testid={`point-${i}`}
                    checked={found.has(i)}
                    onChange={() => {
                      const next = new Set(found);
                      if (!next.delete(i)) next.add(i);
                      setFound(next);
                    }}
                  />
                  <span>
                    <Named of={point} isSentence />
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3>
        <Named of={IN_SHORT} />
      </h3>
      <ChainOfThought lesson={lesson} />
      <Footing lesson={lesson} />
      <button
        type="button"
        class="primary"
        data-testid="try-it"
        onClick={() => {
          if (phase === 'compare' && (said || found.size > 0)) void keep(found.size);
          props.onEnd();
        }}
      >
        <Named of={ASK_ME} />
      </button>
    </section>
  );
}

export function Reader(props: {
  lesson: Lesson;
  /** How many of its steps had been read when it was opened. */
  from: number;
  /** How far to go in this sitting. Null to go on to the end. */
  part: LessonPart | null;
  /** Leaves the lesson for today, with this many steps read. Left out where the page has its own way back. */
  onLeave?: (read: number) => void;
  /** Read to the end. */
  onEnd: () => void;
  /** The title stands at the top of the page already. */
  isTitled?: boolean;
}) {
  const { lesson } = props;
  const { title, opening, steps: all } = asShown(lesson);
  const count = all.length;
  // Steps read in this sitting stay open above the current one, so where it began must not move.
  const [from] = useState(props.from);
  const [read, setRead] = useState(from);
  const [part, setPart] = useState(props.part);
  const [guessed, setGuessed] = useState<ReadonlyMap<number, number>>(new Map());
  const steps = useRef<HTMLDivElement>(null);
  /** The step on show, counted from 1. One more than there are steps means the end. */
  const current = read + 1;
  const guess = all[read]?.guess;
  const guessing = !!guess && !guessed.has(read);
  const pauseHere = !!part && !part.ends && current === part.to;

  const stepRead = (): number => {
    void record('lesson', { lesson: lesson.id, step: current });
    return current;
  };

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    // The next step begins where the button was, at the foot of the screen. It is moved up to
    // the top, and takes the focus, so that a screen reader and the Tab key go on from there.
    const next = steps.current?.lastElementChild as HTMLElement | null;
    if (!next) return;
    bringToTop(next);
    next.focus({ preventScroll: true });
  }, [read]);

  return (
    <article class="lesson" data-testid="lesson" data-lesson={lesson.id} data-view="reader">
      <header class="lesson-head">
        {!props.isTitled && (
          <h2>
            <Named of={title} />
          </h2>
        )}
        <p class="label">
          <StepDots of={count} read={read} />
          <span data-testid="lesson-place">
            <Named of={read < count ? stepOf(current, count) : THE_END} />
          </span>
          {from === 0 && (
            <span>
              <Named of={inAll(lessonMinutes(lesson))} />
            </span>
          )}
        </p>
        <Lines class="lesson-opening" of={opening} />
      </header>
      {from > 0 && (
        <section class="so-far" data-testid="so-far">
          <h4 class="label">
            <Named of={from < count ? SO_FAR : HAVE_READ} />
          </h4>
          <FoldedSteps lesson={lesson} upTo={from} />
        </section>
      )}
      <div ref={steps}>
        {all.slice(from, current).map((step, i) => {
          const index = from + i;
          const picked = guessed.get(index);
          return (
            <StepFrame key={index} number={index + 1}>
              {step.guess && picked === undefined ? (
                <GuessFirst
                  lesson={lesson}
                  number={index + 1}
                  onPick={(option) => setGuessed(new Map(guessed).set(index, option))}
                />
              ) : (
                <StepText
                  step={step}
                  number={index + 1}
                  note={
                    step.guess &&
                    picked !== undefined && <GuessResult step={step} picked={picked} />
                  }
                />
              )}
            </StepFrame>
          );
        })}
        {read === count && <SayItBack lesson={lesson} onEnd={props.onEnd} />}
      </div>
      {read < count && (
        <footer class="row lesson-go">
          {!guessing &&
            (pauseHere && props.onLeave ? (
              <>
                <button
                  type="button"
                  class="primary"
                  data-testid="part-done"
                  onClick={() => props.onLeave!(stepRead())}
                >
                  <Named of={TO_PRACTICE} />
                </button>
                <button
                  type="button"
                  class="quiet"
                  data-testid="read-on"
                  onClick={() => {
                    setPart(null);
                    setRead(stepRead());
                  }}
                >
                  <Named of={READ_ON} />
                </button>
              </>
            ) : (
              <button
                type="button"
                class="primary"
                data-testid="go-on"
                onClick={() => setRead(stepRead())}
              >
                <Named of={current < count ? ONWARD : LAST} />
              </button>
            ))}
          {props.onLeave && !pauseHere && (
            <button
              type="button"
              class="quiet"
              data-testid="enough"
              onClick={() => props.onLeave!(read)}
            >
              <Named of={ENOUGH} />
            </button>
          )}
        </footer>
      )}
    </article>
  );
}
