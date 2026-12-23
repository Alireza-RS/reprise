import { useEffect, useRef, useState } from 'preact/hooks';
import { feedbackSound } from '../audio/engine';
import { learner, record } from '../app/state';
import { lessonById } from '../content/lessons';
import { gradeAnswer } from '../engine/session/grade';
import { Demo } from '../ui/demos';
import { Outcome } from './common';
import type { DrillProps, DrillResult } from './types';
import { rem } from '../ui/rem';

/** The text and demonstration of a lesson, without its question. */
export function LessonBody(props: { lessonId: string }) {
  const lesson = lessonById(props.lessonId);
  if (!lesson) return <p>This lesson does not exist.</p>;
  return (
    <div class="lesson" data-testid="lesson" data-lesson={lesson.id}>
      <h2>{lesson.title}</h2>
      {lesson.paragraphs.map((text) => (
        <p>{text}</p>
      ))}
      {lesson.demo && (
        <>
          <h3>Try it</h3>
          <Demo name={lesson.demo} hint={lesson.demoHint} />
        </>
      )}
    </div>
  );
}

/** A "why": the lesson when it is new, then one question that tests the idea. */
export function Why({ def, fresh, onDone }: DrillProps) {
  const lesson = lessonById(def.params.lesson as string);
  const [phase, setPhase] = useState<'read' | 'ask' | 'done'>(fresh ? 'read' : 'ask');
  const [picked, setPicked] = useState<number | null>(null);
  const [reread, setReread] = useState(false);
  const started = useRef(performance.now());
  const result = useRef<DrillResult | null>(null);

  useEffect(() => {
    if (lesson && fresh) void record('lesson', { lesson: lesson.id });
  }, []);

  if (!lesson) return <p>This lesson does not exist.</p>;
  const q = lesson.question;

  const answer = (index: number) => {
    if (phase !== 'ask') return;
    const correct = index === q.answer;
    const ms = performance.now() - started.current;
    result.current = {
      correct,
      // Reading a question takes longer than naming a note; speed is not judged here.
      grade: gradeAnswer(correct, 0, learner().medianMs('why')),
      ms,
      expected: q.options[q.answer]!,
      got: q.options[index]!,
      source: 'screen',
    };
    setPicked(index);
    setPhase('done');
    feedbackSound(correct);
  };

  return (
    <div class="drill" data-testid="drill-why">
      {(phase === 'read' || reread) && <LessonBody lessonId={lesson.id} />}
      {phase === 'read' ? (
        <button
          type="button"
          class="primary"
          data-testid="try-it"
          onClick={() => {
            started.current = performance.now();
            setPhase('ask');
          }}
        >
          Check that it made sense
        </button>
      ) : (
        <>
          {!fresh && !reread && phase === 'ask' && (
            <p class="small muted">
              From the lesson “{lesson.title}”.{' '}
              <button type="button" class="quiet" onClick={() => setReread(true)}>
                Read it again
              </button>
            </p>
          )}
          <p class="prompt" style={{ maxWidth: rem(34) }}>
            {q.prompt}
          </p>
          <div class="stackanswers">
            {q.options.map((option, i) => (
              <button
                type="button"
                class={`choice wide${phase === 'done' && i === q.answer ? ' right' : ''}${phase === 'done' && i === picked && i !== q.answer ? ' wrong' : ''}`}
                data-testid={`option-${i}`}
                data-right={i === q.answer ? 'yes' : 'no'}
                disabled={phase === 'done'}
                onClick={() => answer(i)}
              >
                {option}
              </button>
            ))}
          </div>
        </>
      )}
      {phase === 'done' && result.current && (
        <Outcome result={result.current} auto={false} onNext={() => onDone(result.current!)}>
          {result.current.correct ? 'Right. ' : 'Not quite. '}
          {q.explain}
        </Outcome>
      )}
    </div>
  );
}
