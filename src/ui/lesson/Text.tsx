// The pieces a lesson is drawn from. How they are put together depends on
// why it is open: read for the first time a step at a time (Reader), looked
// up again as a whole (Whole), or gone over in short after a miss (InShort).

import type { ComponentChildren } from 'preact';
import { useMemo } from 'preact/hooks';
import { digits, type Both } from '../../app/farsi';
import { href, route } from '../../app/router';
import {
  asShown,
  lessonById,
  type Lesson,
  type LessonStep,
  type Source,
} from '../../content/lessons';
import type { Explained } from '../../engine/skills/learner';
import { ALL_PLACES } from '../../screens/Roadmap';
import { isBuilt } from '../../screens/registry';
import { Demo } from '../demos';
import { InFarsi, Lines, Named, spoken, useFarsi } from '../farsi';
import { Fold } from '../Fold';
import {
  BUILDS_ON,
  IN_SHORT,
  LIMITS,
  SOURCES,
  stepIs,
  stepsRead,
  TAKE_APART,
  YOUR_WORDS,
} from './words';

/** Something of a lesson, on a page in English: a lesson that is read in Farsi runs from right to left there too. */
export function InItsOwn(props: { lesson: Lesson; children: ComponentChildren }) {
  return props.lesson.farsi && !useFarsi() ? (
    <InFarsi>{props.children}</InFarsi>
  ) : (
    <>{props.children}</>
  );
}

export function Paragraphs(props: { texts: readonly (Both | string)[] }) {
  return (
    <>
      {props.texts.map((text) => (
        <Lines of={text} />
      ))}
    </>
  );
}

/** A number in the margin. */
function InMargin(props: { number: number }) {
  return (
    <span class="step-number" aria-hidden="true">
      {useFarsi() ? digits(props.number) : props.number}
    </span>
  );
}

/** A step as a numbered piece of the page: the number stands beside it, in the margin. */
export function StepFrame(props: { number: number; children: ComponentChildren }) {
  return (
    <section class="lesson-step" data-testid={`step-${props.number}`} tabIndex={-1}>
      <InMargin number={props.number} />
      <div class="step-body">{props.children}</div>
    </section>
  );
}

/** The text of a step and its demonstration. */
function StepContent(props: { step: LessonStep<Both | string> }) {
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
export function StepText(props: {
  step: LessonStep<Both | string>;
  number: number;
  note?: ComponentChildren;
}) {
  const { step } = props;
  const place = step.describes ? ALL_PLACES.find((p) => p.path === step.describes) : undefined;
  return (
    <>
      <h3>
        <span class="unseen">{stepIs(props.number)[useFarsi() ? 0 : 1]}</span>
        <Named of={step.title} isSentence />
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
      {asShown(props.lesson).chain.map((text) => (
        <li>
          <Named of={text} isSentence />
        </li>
      ))}
    </ol>
  );
}

/** Steps folded away behind their titles, each a tap away. */
export function FoldedSteps(props: { lesson: Lesson; upTo?: number }) {
  return (
    <div class="folded-steps">
      {asShown(props.lesson)
        .steps.slice(0, props.upTo)
        .map((step, i) => (
          <Fold name={`step/${props.lesson.id}/${i + 1}`}>
            <summary>
              <InMargin number={i + 1} />
              <Named of={step.title} isSentence />
            </summary>
            {step.guess && <Lines class="guess-prompt" of={step.guess.prompt} />}
            <StepContent step={step} />
          </Fold>
        ))}
    </div>
  );
}

function SourceLine(props: { source: Source }) {
  const { text, farsi, doi, url } = props.source;
  const [to, name] = doi
    ? [`https://doi.org/${doi}`, `doi:${doi}`]
    : [url, url && new URL(url).hostname.replace(/^www\./, '')];
  const english = (
    <>
      {text}
      {to && (
        <>
          {' '}
          <a href={to} target="_blank" rel="noopener noreferrer">
            {name}
          </a>
        </>
      )}
    </>
  );
  if (!useFarsi()) return <li>{english}</li>;
  return (
    <li>
      {farsi && <span class="fa">{farsi}</span>}
      <span class="en" lang="en" dir="ltr">
        {english}
      </span>
    </li>
  );
}

/** Where the story stops being exact, where it comes from, and what it rests on. */
export function Footing(props: { lesson: Lesson }) {
  const { limits, sources, builds } = asShown(props.lesson);
  return (
    <div class="lesson-footing">
      {limits && (
        <>
          <h4 class="label">
            <Named of={LIMITS} />
          </h4>
          <Lines of={limits} />
        </>
      )}
      {sources && sources.length > 0 && (
        <>
          <h4 class="label">
            <Named of={SOURCES} />
          </h4>
          <ul class="lesson-sources">
            {sources.map((source) => (
              <SourceLine source={source} />
            ))}
          </ul>
        </>
      )}
      {builds.length > 0 && (
        <>
          <h4 class="label">
            <Named of={BUILDS_ON} />
          </h4>
          <ul class="lesson-sources">
            {builds.map((id) => (
              <li>
                <a class="en" href={href(`why/${id}`)} lang="en" dir="ltr">
                  {lessonById(id)?.title ?? id}
                </a>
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
  const on = (locale?: string) =>
    new Date(props.said.t).toLocaleDateString(locale, { day: 'numeric', month: 'long' });
  return (
    <InYourWords
      heading={[`${YOUR_WORDS[0]}، ${on('fa-IR')}`, `${YOUR_WORDS[1]}, ${on()}`]}
      text={props.said.text}
    />
  );
}

/** An explanation of the learner's, in whichever language it was written. */
export function InYourWords(props: { heading: Both; text: string }) {
  return (
    <div class="own-words" data-testid="own-words">
      <h4 class="label">
        <Named of={props.heading} />
      </h4>
      <p dir="auto">{props.text}</p>
    </div>
  );
}

/** How far a lesson has been read: a dot for every step. */
export function StepDots(props: { of: number; read: number }) {
  const isFarsi = useFarsi();
  const says = stepsRead(props.read, props.of);
  return (
    <span class="step-dots" role="img" aria-label={isFarsi ? spoken(says) : says[1]}>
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
    <InItsOwn lesson={lesson}>
      <div class="lesson" data-testid="lesson" data-lesson={lesson.id} data-view="short">
        {props.heading !== false && (
          <h2>
            <Named of={asShown(lesson).title} />
          </h2>
        )}
        <ChainOfThought lesson={lesson} />
        <Fold name={`apart/${lesson.id}`} class="take-apart" data-testid="take-apart">
          <summary>
            <Named of={TAKE_APART} />
          </summary>
          <FoldedSteps lesson={lesson} />
        </Fold>
      </div>
    </InItsOwn>
  );
}

/** Everything at once, for somebody who has read it before or wants to see it all. */
export function Whole(props: {
  lesson: Lesson;
  said?: Explained | undefined;
  /** The title stands at the top of the page already. */
  isTitled?: boolean;
}) {
  const { lesson, said } = props;
  const { title, opening, steps } = asShown(lesson);
  return (
    <article class="lesson" data-testid="lesson" data-lesson={lesson.id} data-view="whole">
      {!props.isTitled && (
        <h2>
          <Named of={title} />
        </h2>
      )}
      <Lines class="lesson-opening" of={opening} />
      {steps.map((step, i) => (
        <StepFrame number={i + 1}>
          <StepText
            step={step}
            number={i + 1}
            note={step.guess && <Lines class="guess-prompt" of={step.guess.prompt} />}
          />
        </StepFrame>
      ))}
      <section class="lesson-end">
        <h3>
          <Named of={IN_SHORT} />
        </h3>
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
