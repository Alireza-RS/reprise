// What is said between two drills: a line or two after a slip, and more when
// the app has found out what is missing.

import { useMemo } from 'preact/hooks';
import { dayPhrase } from '../../app/format';
import { catalog, learner } from '../../app/state';
import { gapText, saidText } from '../../content/gaps';
import { lessonById } from '../../content/lessons';
import { startOfDay } from '../../engine/schedule/scheduler';
import type { Found, Talk } from '../../engine/session/sitting';
import type { Checked } from '../../engine/skills/search';
import { Fold } from '../../ui/Fold';
import { GapPicture } from '../../ui/GapPicture';
import { InShort } from '../../ui/lesson/Text';

const known = () => ({ catalog: catalog.value, learner: learner() });

/** What was asked on the way, and how it went. */
function Asked(props: { checked: readonly Checked[] }) {
  return (
    <ul class="asked" aria-label="What was asked just now" data-testid="gap-asked">
      {props.checked.map(({ skill, verdict }) => (
        <li data-verdict={verdict}>
          <span class="mark" aria-hidden="true">
            {verdict === 'missing' ? '✗' : verdict === 'holds' ? '✓' : '?'}
          </span>{' '}
          {catalog.value.get(skill)?.title ?? skill}
          <span class="unseen">
            {verdict === 'missing' ? ': went wrong' : verdict === 'holds' ? ': right' : ': unsure'}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A gap that was found: what was seen, what lies behind it, and what to do. */
function FoundCard(props: { found: Found; hasMore: boolean; onNext: () => void }) {
  const { found } = props;
  // Once and for all: the answers that follow would change what was seen.
  const text = useMemo(() => gapText(found, known()), [found]);
  const lesson = text.lesson ? lessonById(text.lesson) : null;
  return (
    <div class="card gap-card" data-testid="diagnosis" data-kind="found" data-root={found.root}>
      <h2>{text.title}</h2>
      {found.checked.length > 0 && <Asked checked={found.checked} />}
      {text.seen && <p data-testid="gap-seen">{text.seen}</p>}
      {text.picture && <GapPicture picture={text.picture} />}
      <p>{text.why}</p>
      <p class="gap-todo">
        <strong>{text.todo}</strong>
      </p>
      {found.before && (
        <p class="small muted" data-testid="gap-before">
          This one was found before, on {dayPhrase(startOfDay(found.before).getTime())}. That is
          usual: a gap closes a little more each time it is gone over.
        </p>
      )}
      {lesson && (
        <Fold name={`gap/${lesson.id}`} class="take-apart" data-testid="gap-lesson">
          <summary>All the way down: {lesson.title}</summary>
          <InShort lesson={lesson} heading={false} />
        </Fold>
      )}
      <Next label={props.hasMore ? 'Try it' : 'Carry on'} onNext={props.onNext} />
    </div>
  );
}

function Next(props: { label?: string; onNext: () => void }) {
  return (
    <button type="button" class="primary" onClick={props.onNext} data-testid="continue">
      {props.label ?? 'Carry on'}
    </button>
  );
}

export function TalkCard(props: { talk: Talk; onNext: () => void }) {
  const { talk, onNext } = props;
  if (talk.kind === 'found')
    return <FoundCard found={talk.found} hasMore={!talk.found.isFine} onNext={onNext} />;
  return <Said talk={talk} onNext={onNext} />;
}

function Said(props: { talk: Exclude<Talk, { kind: 'found' }>; onNext: () => void }) {
  const { title, text } = useMemo(() => saidText(props.talk, known()), [props.talk]);
  return (
    <div class="card" data-testid="diagnosis" data-kind={props.talk.kind}>
      <h2>{title}</h2>
      <p>{text}</p>
      <Next onNext={props.onNext} />
    </div>
  );
}
