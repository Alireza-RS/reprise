// Reading a lesson for the first time: one step on the screen after another,
// a guess before the steps that are worth guessing at, and at the end the
// learner's own explanation before the app's.
//
// How far it has been read is written into the record at every step, so a
// lesson can be left at any point and goes on from there.

import { useEffect, useRef, useState } from 'preact/hooks';
import { bringToTop } from '../../app/host';
import { record } from '../../app/state';
import { lessonMinutes, type LessonPart } from '../../content/lessons/parts';
import { optionOrder } from '../../content/lessons/ask';
import type { Lesson, LessonStep } from '../../content/lessons';
import {
  ChainOfThought,
  FoldedSteps,
  Footing,
  Rich,
  StepDots,
  StepFrame,
  StepText,
  useOrder,
} from './Text';

/** A step that opens with a question to think about. Nothing here is marked or written down. */
function GuessFirst(props: { lesson: Lesson; number: number; onPick: (option: number) => void }) {
  const guess = props.lesson.steps[props.number - 1]!.guess!;
  const key = `${props.lesson.id}:guess:${props.number}`;
  const order = useOrder(() => optionOrder(guess, key), key);
  return (
    <div class="guess" data-testid="guess">
      <p class="label">What would you guess?</p>
      <p class="guess-prompt">{guess.prompt}</p>
      <div class="stack">
        {order.map((i) => (
          <button
            type="button"
            class="choice wide"
            data-testid={`guess-${i}`}
            onClick={() => props.onPick(i)}
          >
            {guess.options[i]}
          </button>
        ))}
      </div>
      <button
        type="button"
        class="quiet"
        data-testid="guess-skip"
        onClick={() => props.onPick(NOT_GUESSED)}
      >
        Just show me
      </button>
    </div>
  );
}

const NOT_GUESSED = -1;

function GuessResult(props: { step: LessonStep; picked: number }) {
  const { prompt, options, answer } = props.step.guess!;
  return (
    <div class="guess-result" data-testid="guess-result">
      <p class="guess-prompt">{prompt}</p>
      {props.picked === NOT_GUESSED ? (
        <p>{options[answer]}.</p>
      ) : props.picked === answer ? (
        <p>You guessed: {options[answer]}. That is how it is.</p>
      ) : (
        <p>
          You guessed: {options[props.picked]}. It turns out differently: {options[answer]}.
        </p>
      )}
    </div>
  );
}

/** The learner explains the lesson, then holds their explanation against a full one. */
function SayItBack(props: { lesson: Lesson; onEnd: () => void }) {
  const { lesson } = props;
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
      of: lesson.say.points.length,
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
        <p class="label">Now you</p>
        <h3>{lesson.say.prompt}</h3>
        <p>
          Write it here or say it out loud, as if to a friend who has never heard of it. Do it
          without scrolling up: finding the words yourself is what makes it stay, and where you get
          stuck is the piece to look at again.
        </p>
        <textarea
          class="say-text"
          rows={5}
          data-testid="say-text"
          aria-label="Your explanation"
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
            Compare with the lesson
          </button>
          <button
            type="button"
            class="quiet"
            data-testid="say-skip"
            onClick={() => show('skipped')}
          >
            Skip this
          </button>
        </div>
      </section>
    );
  }

  return (
    <section class="lesson-end" data-testid="lesson-end" ref={top}>
      {phase === 'compare' && (
        <>
          {said && (
            <div class="own-words" data-testid="own-words">
              <h4 class="label">In your own words</h4>
              <p>{said}</p>
            </div>
          )}
          <h3>A full explanation has these in it</h3>
          <p>Tick the ones that were in yours. Nobody marks this but you.</p>
          <ul class="say-points">
            {lesson.say.points.map((point, i) => (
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
                    <Rich text={point} />
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3>The whole argument in short</h3>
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
        Ask me a question about it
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
}) {
  const { lesson } = props;
  const count = lesson.steps.length;
  // Steps read in this sitting stay open above the current one, so where it began must not move.
  const [from] = useState(props.from);
  const [read, setRead] = useState(from);
  const [part, setPart] = useState(props.part);
  const [guessed, setGuessed] = useState<ReadonlyMap<number, number>>(new Map());
  const steps = useRef<HTMLDivElement>(null);
  /** The step on show, counted from 1. One more than there are steps means the end. */
  const current = read + 1;
  const guess = lesson.steps[read]?.guess;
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
        <h2>{lesson.title}</h2>
        <p class="label">
          <StepDots of={count} read={read} />
          <span data-testid="lesson-place">
            {read < count ? `Step ${current} of ${count}` : 'The end of the lesson'}
          </span>
          {from === 0 && <span>{lessonMinutes(lesson)} minutes in all</span>}
        </p>
        <p class="lesson-opening">
          <Rich text={lesson.opening} />
        </p>
      </header>
      {from > 0 && (
        <section class="so-far" data-testid="so-far">
          <h4 class="label">{from < count ? 'So far' : 'What you have read'}</h4>
          <FoldedSteps lesson={lesson} upTo={from} />
        </section>
      )}
      <div ref={steps}>
        {lesson.steps.slice(from, current).map((step, i) => {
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
                  On with the practice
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
                  Read on now
                </button>
              </>
            ) : (
              <button
                type="button"
                class="primary"
                data-testid="go-on"
                onClick={() => setRead(stepRead())}
              >
                {current < count ? 'Go on' : 'That was the last step'}
              </button>
            ))}
          {props.onLeave && !pauseHere && (
            <button
              type="button"
              class="quiet"
              data-testid="enough"
              onClick={() => props.onLeave!(read)}
            >
              Enough for now
            </button>
          )}
        </footer>
      )}
    </article>
  );
}
