// The pieces a lesson is drawn from. How they are put together depends on
// why it is open: read for the first time a step at a time (Reader), looked
// up again as a whole (Whole), or gone over in short after a miss (InShort).

import type { ComponentChildren } from 'preact';
import { useMemo } from 'preact/hooks';
import { href, route } from '../../app/router';
import { lessonById, type Lesson, type LessonStep, type Source } from '../../content/lessons';
import type { Explained } from '../../engine/skills/learner';
import { ALL_PLACES } from '../../screens/Roadmap';
import { isBuilt } from '../../screens/registry';
import { Demo } from '../demos';

/** Text in which *stars* mark a stressed word. */
export function Rich(props: { text: string }) {
  return <>{props.text.split('*').map((part, i) => (i % 2 === 1 ? <em>{part}</em> : part))}</>;
}

export function Paragraphs(props: { texts: readonly string[] }) {
  return (
    <>
      {props.texts.map((text) => (
        <p>
          <Rich text={text} />
        </p>
      ))}
    </>
  );
}

/** A step as a numbered piece of the page: the number stands beside it, in the margin. */
export function StepFrame(props: { number: number; children: ComponentChildren }) {
  return (
    <section class="lesson-step" data-testid={`step-${props.number}`} tabIndex={-1}>
      <span class="step-number" aria-hidden="true">
        {props.number}
      </span>
      <div class="step-body">{props.children}</div>
    </section>
  );
}

/** The text of a step and its demonstration. */
function StepContent(props: { step: LessonStep }) {
  const { step } = props;
  return (
    <>
      <Paragraphs texts={step.text} />
      {step.demo && <Demo name={step.demo} {...(step.hint ? { hint: step.hint } : {})} />}
      {step.after && <Paragraphs texts={step.after} />}
    </>
  );
}

/** A step under its title. `note` goes between the two. */
export function StepText(props: { step: LessonStep; number: number; note?: ComponentChildren }) {
  const { step } = props;
  const place = step.describes ? ALL_PLACES.find((p) => p.path === step.describes) : undefined;
  return (
    <>
      <h3>
        <span class="unseen">Step {props.number}: </span>
        {step.title}
      </h3>
      {place && !isBuilt(place.path) && (
        <p class="label" data-testid="not-built-note">
          {place.title}: not built yet
        </p>
      )}
      {props.note}
      <StepContent step={step} />
      {place && isBuilt(place.path) && route.value.name === 'why' && (
        <p class="small">
          <a href={href(place.path)} data-testid="to-place">
            Go there: {place.title}
          </a>
        </p>
      )}
    </>
  );
}

/** The whole argument, line by line. */
export function ChainOfThought(props: { lesson: Lesson }) {
  return (
    <ol class="lesson-chain" data-testid="chain">
      {props.lesson.chain.map((text) => (
        <li>
          <Rich text={text} />
        </li>
      ))}
    </ol>
  );
}

/** Steps folded away behind their titles, each a tap away. */
export function FoldedSteps(props: { lesson: Lesson; upTo?: number }) {
  return (
    <div class="folded-steps">
      {props.lesson.steps.slice(0, props.upTo).map((step, i) => (
        <details>
          <summary>
            <span class="step-number" aria-hidden="true">
              {i + 1}
            </span>
            {step.title}
          </summary>
          {step.guess && <p class="guess-prompt">{step.guess.prompt}</p>}
          <StepContent step={step} />
        </details>
      ))}
    </div>
  );
}

function SourceLine(props: { source: Source }) {
  const { text, doi } = props.source;
  return (
    <li>
      {text}
      {doi && (
        <>
          {' '}
          <a href={`https://doi.org/${doi}`} target="_blank" rel="noopener noreferrer">
            doi:{doi}
          </a>
        </>
      )}
    </li>
  );
}

/** Where the story stops being exact, where it comes from, and what it rests on. */
export function Footing(props: { lesson: Lesson }) {
  const { limits, sources, builds } = props.lesson;
  return (
    <div class="lesson-footing">
      {limits && (
        <>
          <h4 class="label">Where this stops being exact</h4>
          <p>
            <Rich text={limits} />
          </p>
        </>
      )}
      {sources && sources.length > 0 && (
        <>
          <h4 class="label">Where this comes from</h4>
          <ul class="lesson-sources">
            {sources.map((source) => (
              <SourceLine source={source} />
            ))}
          </ul>
        </>
      )}
      {builds.length > 0 && (
        <>
          <h4 class="label">What it builds on</h4>
          <ul class="lesson-sources">
            {builds.map((id) => (
              <li>
                <a href={href(`why/${id}`)}>{lessonById(id)?.title ?? id}</a>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** What the learner wrote the last time they explained this. */
export function OwnWords(props: { said: Explained }) {
  if (!props.said.text) return null;
  const day = new Date(props.said.t).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
  });
  return (
    <div class="own-words" data-testid="own-words">
      <h4 class="label">In your own words, {day}</h4>
      <p>{props.said.text}</p>
    </div>
  );
}

/** How far a lesson has been read: a dot for every step. */
export function StepDots(props: { of: number; read: number }) {
  return (
    <span class="step-dots" role="img" aria-label={`${props.read} of ${props.of} steps read`}>
      {Array.from({ length: props.of }, (_, i) => (
        <i class={i < props.read ? 'read' : ''} />
      ))}
    </span>
  );
}

/** The lesson in short: what a miss calls for, and what the "Why?" beside a drill opens. */
export function InShort(props: { lesson: Lesson; heading?: boolean }) {
  const { lesson } = props;
  return (
    <div class="lesson" data-testid="lesson" data-lesson={lesson.id} data-view="short">
      {props.heading !== false && <h2>{lesson.title}</h2>}
      <ChainOfThought lesson={lesson} />
      <details class="take-apart" data-testid="take-apart">
        <summary>Take it apart, step by step</summary>
        <FoldedSteps lesson={lesson} />
      </details>
    </div>
  );
}

/** Everything at once, for somebody who has read it before or wants to see it all. */
export function Whole(props: { lesson: Lesson; said?: Explained | undefined }) {
  const { lesson, said } = props;
  return (
    <article class="lesson" data-testid="lesson" data-lesson={lesson.id} data-view="whole">
      <h2>{lesson.title}</h2>
      <p class="lesson-opening">
        <Rich text={lesson.opening} />
      </p>
      {lesson.steps.map((step, i) => (
        <StepFrame number={i + 1}>
          <StepText
            step={step}
            number={i + 1}
            note={step.guess && <p class="guess-prompt">{step.guess.prompt}</p>}
          />
        </StepFrame>
      ))}
      <section class="lesson-end">
        <h3>The whole argument in short</h3>
        <ChainOfThought lesson={lesson} />
        {said && <OwnWords said={said} />}
        <Footing lesson={lesson} />
      </section>
    </article>
  );
}

/** A choice of answers in the order `useMemo` keeps for as long as they are on the screen. */
export function useOrder(make: () => number[], key: string): number[] {
  return useMemo(make, [key]);
}
