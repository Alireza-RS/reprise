import { useRef, useState } from 'preact/hooks';
import { scrollToTop } from '../app/scroll';
import { href } from '../app/router';
import { catalog, learner, prefs, record, savePrefs } from '../app/state';
import {
  asShown,
  CHAPTERS,
  LESSONS,
  lessonById,
  type Chapter,
  type Lesson,
} from '../content/lessons';
import { lessonMinutes } from '../content/lessons/parts';
import { ResultShown } from '../drills/common';
import { keepResult } from '../drills/keep';
import { AskAbout } from '../drills/Why';
import { KNOWN_THRESHOLD } from '../engine/skills/bkt';
import type { SkillDef } from '../engine/skills/types';
import { Beyt, InFarsi, Lines, Named } from '../ui/farsi';
import { Fold } from '../ui/Fold';
import { Reader } from '../ui/lesson/Reader';
import { InItsOwn, StepDots, Whole } from '../ui/lesson/Text';
import {
  AGAIN,
  ALL,
  ANOTHER,
  answered,
  ASK_ME,
  both,
  EXPLAIN_AGAIN,
  IN_RECORD,
  minutesLong,
  nextIs,
  SHOW_WHOLE,
  STEP_BY_STEP,
  UNDERSTOOD,
} from '../ui/lesson/words';
import { FarsiTop, PageTop } from '../ui/PageTop';

/** One lesson in the list: what it settles, how long it is, and how far it has been read. */
function LessonTile({ lesson }: { lesson: Lesson }) {
  const model = learner();
  const state = model.get(`theory.${lesson.id}`);
  const read = Math.min(model.stepsRead(lesson.id), lesson.steps.length);
  const { title, gist } = asShown(lesson);
  return (
    <a class="tile" href={href(`why/${lesson.id}`)} data-testid={`lesson-${lesson.id}`}>
      <InItsOwn lesson={lesson}>
        <strong>
          <Named of={title} />
        </strong>
        <span class="small muted">
          <Named of={gist} isSentence />
        </span>
        <span class="lesson-meta">
          <StepDots of={lesson.steps.length} read={read} />
          <span class="small muted">
            <Named of={minutesLong(lessonMinutes(lesson))} />
          </span>
          {state && (
            <span class={`pill${state.pKnow >= KNOWN_THRESHOLD ? ' good' : ''}`}>
              <Named of={state.pKnow >= KNOWN_THRESHOLD ? UNDERSTOOD : answered(state.attempts)} />
            </span>
          )}
        </span>
      </InItsOwn>
    </a>
  );
}

/**
 * A chapter with its lessons. Whoever is done with it folds it away, and it is still folded the next time.
 * It asks for the record itself: handed the same one again, it would not be drawn anew when a step is noted.
 */
function ChapterOf({ chapter: { id, title, about, lessons } }: { chapter: Chapter }) {
  const model = learner();
  const folded = prefs.value.chaptersFolded;
  const done = lessons.filter(
    (one) => model.stepsRead(one.id) >= one.steps.length && model.introduced(`theory.${one.id}`),
  );
  return (
    <Fold
      name={`chapter/${id}`}
      open={!folded.includes(id)}
      onLeft={(isOpen) => {
        const others = folded.filter((one) => one !== id);
        void savePrefs({ chaptersFolded: isOpen ? others : [...others, id] });
      }}
      class="chapter"
      data-testid={`chapter-${id}`}
    >
      <summary class="section-title">
        <h2>{title}</h2>
        <span class="small muted">
          {done.length} of {lessons.length} done
        </span>
      </summary>
      <p class="muted">{about}</p>
      <ul class="stack bare">
        {lessons.map((lesson) => (
          <li>
            <LessonTile lesson={lesson} />
          </li>
        ))}
      </ul>
    </Fold>
  );
}

/** The list of lessons by chapter, in an order where each comes after what it builds on. */
export function WhyListScreen() {
  return (
    <main class="page" data-testid="why-list">
      <PageTop />
      <p class="muted">
        Each lesson takes one idea apart from the ground up, in steps that rest on each other, with
        something to hear or move at the step where it matters. At the end you say it back in your
        own words. The sessions bring them in a part at a time; here you can read any of them, in
        any order.
      </p>
      {CHAPTERS.map((chapter) => (
        <ChapterOf key={chapter.id} chapter={chapter} />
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
  const { farsi } = lesson;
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
  /** (The lessons on avaz stand on its own page, in their order.) */
  const above = farsi ? 'avaz' : 'why';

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

  const shown = (
    <>
      {view === 'read' && (
        <>
          <Reader
            lesson={lesson}
            from={Math.min(model.stepsRead(lesson.id), count)}
            part={null}
            onEnd={ask}
            isTitled
          />
          <p class="center">
            <button
              type="button"
              class="quiet small"
              data-testid="show-whole"
              onClick={() => show('whole')}
            >
              <Named of={SHOW_WHOLE} />
            </button>
          </p>
        </>
      )}
      {view === 'whole' && (
        <>
          <Whole lesson={lesson} said={model.explained.get(lesson.id)} />
          <div class="row center-row">
            <button type="button" class="primary" data-testid="ask-me" onClick={ask}>
              <Named of={ASK_ME} />
            </button>
            <button
              type="button"
              class="quiet"
              data-testid="step-by-step"
              onClick={() => show('read')}
            >
              <Named of={finished ? EXPLAIN_AGAIN : STEP_BY_STEP} />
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
          <Lines of={IN_RECORD} />
          <div class="row">
            {after && (
              <a class="button primary" href={href(`why/${after.id}`)} data-testid="next-lesson">
                <Named of={nextIs(both(asShown(after).title))} />
              </a>
            )}
            <button type="button" data-testid="another-question" onClick={ask}>
              <Named of={ANOTHER} />
            </button>
            <button type="button" class="quiet" onClick={() => show('whole')}>
              <Named of={AGAIN} />
            </button>
            <a class="button quiet" href={href(above)}>
              <Named of={ALL} />
            </a>
          </div>
        </div>
      )}
    </>
  );
  return farsi ? (
    <InFarsi isPage data-testid="why-screen" data-view={view}>
      <FarsiTop title={farsi.title[0]} under={farsi.title[1]} above={above} />
      <Beyt of={farsi.beyt} />
      {shown}
    </InFarsi>
  ) : (
    <main class="page" data-testid="why-screen" data-view={view}>
      {/* (While it is asked about, its title would give the answer away.) */}
      <PageTop title={view === 'ask' ? 'A question' : lesson.title} label="A lesson" above="why" />
      {shown}
    </main>
  );
}
