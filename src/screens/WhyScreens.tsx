import { useState } from 'preact/hooks';
import { href } from '../app/router';
import { catalog, learner, recordAttempt } from '../app/state';
import { LESSONS, lessonById } from '../content/lessons';
import { Why } from '../drills/Why';
import { KNOWN_THRESHOLD } from '../engine/skills/bkt';
import { Title } from '../ui/Title';
import { rem } from '../ui/rem';

/** The list of lessons, in an order where each comes after what it builds on. */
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
        Each lesson explains one idea from the ground up, lets you hear it, and asks one question.
        The sessions bring them in one at a time; here you can read any of them.
      </p>
      <ul style={{ listStyle: 'none', padding: 0 }} class="stack">
        {LESSONS.map((lesson) => {
          const state = model.get(`theory.${lesson.id}`);
          return (
            <li>
              <a class="tile" href={href(`why/${lesson.id}`)} data-testid={`lesson-${lesson.id}`}>
                <strong>
                  {lesson.title}{' '}
                  {state ? (
                    <span class={`pill ${state.pKnow >= KNOWN_THRESHOLD ? 'good' : 'warn'}`}>
                      {state.pKnow >= KNOWN_THRESHOLD ? 'understood' : 'seen'}
                    </span>
                  ) : model.lessonsSeen.has(lesson.id) ? (
                    <span class="pill">read</span>
                  ) : null}
                </strong>
                <span class="small muted">{lesson.gist}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </main>
  );
}

/** One lesson with its question. */
export function WhyScreen(props: { lessonId: string }) {
  const lesson = lessonById(props.lessonId);
  const def = catalog.value.get(`theory.${props.lessonId}`);
  const [round, setRound] = useState(0);
  const [answered, setAnswered] = useState(false);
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
  return (
    <main class="page" data-testid="why-screen">
      <div class="topbar">
        <a class="back" href={href('why')} aria-label="Back to the lessons">
          ←
        </a>
        <Title text="Why it works" />
      </div>
      {answered ? (
        <div class="card">
          <p>Recorded. The question will come back in a session when it is due.</p>
          <div class="row">
            <button
              type="button"
              onClick={() => {
                setAnswered(false);
                setRound(round + 1);
              }}
            >
              Read it again
            </button>
            <a class="button primary" href={href('why')}>
              All lessons
            </a>
          </div>
        </div>
      ) : (
        <Why
          key={round}
          def={def}
          fresh
          onDone={async (result) => {
            await recordAttempt({
              skill: def.id,
              correct: result.correct,
              grade: result.grade,
              drill: 'why',
              ms: Math.round(result.ms),
              ...(result.expected !== undefined ? { expected: result.expected } : {}),
              ...(result.got !== undefined ? { got: result.got } : {}),
            });
            setAnswered(true);
          }}
        />
      )}
      {lesson.builds.length > 0 && (
        <p class="small muted" style={{ marginTop: rem(1) }}>
          This builds on:{' '}
          {lesson.builds.map((b, i) => (
            <>
              {i > 0 && ', '}
              <a href={href(`why/${b}`)}>{lessonById(b)?.title ?? b}</a>
            </>
          ))}
          .
        </p>
      )}
    </main>
  );
}
