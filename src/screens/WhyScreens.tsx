import { useRef, useState } from 'preact/hooks';
import { plural } from '../app/format';
import { scrollToTop } from '../app/host';
import { href } from '../app/router';
import { catalog, learner, record } from '../app/state';
import { CHAPTERS, LESSONS, lessonById, type Lesson } from '../content/lessons';
import { lessonMinutes } from '../content/lessons/parts';
import { ResultShown } from '../drills/common';
import { keepResult } from '../drills/keep';
import { AskAbout } from '../drills/Why';
import { KNOWN_THRESHOLD } from '../engine/skills/bkt';
import type { Learner } from '../engine/skills/learner';
import type { SkillDef } from '../engine/skills/types';
import { Reader } from '../ui/lesson/Reader';
import { StepDots, Whole } from '../ui/lesson/Text';
import { Title } from '../ui/Title';

/** One lesson in the list: what it settles, how long it is, and how far it has been read. */
function LessonTile(props: { lesson: Lesson; model: Learner }) {
  const { lesson, model } = props;
  const state = model.get(`theory.${lesson.id}`);
  const read = Math.min(model.stepsRead(lesson.id), lesson.steps.length);
  return (
    <a class="tile" href={href(`why/${lesson.id}`)} data-testid={`lesson-${lesson.id}`}>
      <strong>{lesson.title}</strong>
      <span class="small muted">{lesson.gist}</span>
      <span class="lesson-meta">
        <StepDots of={lesson.steps.length} read={read} />
        <span class="small muted">{lessonMinutes(lesson)} min</span>
        {state && (
          <span class={`pill${state.pKnow >= KNOWN_THRESHOLD ? ' good' : ''}`}>
            {state.pKnow >= KNOWN_THRESHOLD
              ? 'understood'
              : `${plural(state.attempts, 'question')} answered`}
          </span>
        )}
      </span>
    </a>
  );
}

/** The list of lessons by chapter, in an order where each comes after what it builds on. */
export function WhyListScreen() {
  const model = learner();
  return (
    <main class="page" data-testid="why-list">
      <div class="topbar">
        <a class="back" href={href('roadmap')} aria-label="Back">
          ←
        </a>
        <Title text="Why it works" />
      </div>
      <p class="muted">
        Each lesson takes one idea apart from the ground up, in steps that rest on each other, with
        something to hear or move at the step where it matters. At the end you say it back in your
        own words. The sessions bring them in a part at a time; here you can read any of them, in
        any order.
      </p>
      {CHAPTERS.map((chapter) => (
        <section class="chapter" data-testid={`chapter-${chapter.id}`}>
          <h2 class="section-title">{chapter.title}</h2>
          <p class="muted">{chapter.about}</p>
          <ul class="stack bare">
            {chapter.lessons.map((lesson) => (
              <li>
                <LessonTile lesson={lesson} model={model} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}

/** One lesson: read a step at a time until it has been finished once, and whole after that. */
export function WhyScreen(props: { lessonId: string }) {
  const lesson = lessonById(props.lessonId);
  const def = catalog.value.get(`theory.${props.lessonId}`);
  if (!lesson || !def) {
    return (
      <main class="page" data-testid="missing-lesson">
        <p>There is no lesson by that name.</p>
        <a class="button" href={href('why')}>
          All lessons
        </a>
      </main>
    );
  }
  return <LessonScreen lesson={lesson} def={def} />;
}

function LessonScreen(props: { lesson: Lesson; def: SkillDef }) {
  const { lesson, def } = props;
  const model = learner();
  const count = lesson.steps.length;
  const finished = model.stepsRead(lesson.id) >= count;
  const [view, setView] = useState<'read' | 'whole' | 'ask' | 'answered'>(() =>
    finished && model.introduced(def.id) ? 'whole' : 'read',
  );
  const [round, setRound] = useState(0);
  /** The try being written into the log. */
  const kept = useRef<Promise<void>>(Promise.resolve());
  const after = LESSONS[LESSONS.indexOf(lesson) + 1];

  const show = (next: typeof view) => {
    setView(next);
    scrollToTop();
  };
  const ask = () => {
    // Whoever reads all of it on one page and then wants a question has read it.
    if (!finished) void record('lesson', { lesson: lesson.id, step: count });
    setRound(round + 1);
    show('ask');
  };

  return (
    <main class="page" data-testid="why-screen" data-view={view}>
      <div class="topbar">
        <a class="back" href={href('why')} aria-label="Back to the lessons">
          ←
        </a>
        <Title text="Why it works" />
      </div>
      {view === 'read' && (
        <>
          <Reader
            lesson={lesson}
            from={Math.min(model.stepsRead(lesson.id), count)}
            part={null}
            onEnd={ask}
          />
          <p class="center">
            <button
              type="button"
              class="quiet small"
              data-testid="show-whole"
              onClick={() => show('whole')}
            >
              Show the whole lesson at once
            </button>
          </p>
        </>
      )}
      {view === 'whole' && (
        <>
          <Whole lesson={lesson} said={model.explained.get(lesson.id)} />
          <div class="row center-row">
            <button type="button" class="primary" data-testid="ask-me" onClick={ask}>
              Ask me a question about it
            </button>
            <button
              type="button"
              class="quiet"
              data-testid="step-by-step"
              onClick={() => show('read')}
            >
              {finished ? 'Explain it again' : 'One step at a time'}
            </button>
          </div>
        </>
      )}
      {view === 'ask' && (
        <div class="drill">
          {/* The first answer counts as a try. More questions right after it are practice. */}
          <ResultShown.Provider
            value={(result) => (kept.current = keepResult(def, result, { practice: round > 1 }))}
          >
            <AskAbout
              key={round}
              lesson={lesson}
              help={false}
              onDone={() => void kept.current.then(() => show('answered'))}
            />
          </ResultShown.Provider>
        </div>
      )}
      {view === 'answered' && (
        <div class="card" data-testid="lesson-answered">
          <p>That is in your record. Another of its questions will come up when it is time.</p>
          <div class="row">
            {after && (
              <a class="button primary" href={href(`why/${after.id}`)} data-testid="next-lesson">
                Next: {after.title}
              </a>
            )}
            <button type="button" data-testid="another-question" onClick={ask}>
              Another question
            </button>
            <button type="button" class="quiet" onClick={() => show('whole')}>
              The lesson again
            </button>
            <a class="button quiet" href={href('why')}>
              All lessons
            </a>
          </div>
        </div>
      )}
    </main>
  );
}
