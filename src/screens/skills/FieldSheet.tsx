// What is known of one field of the map: how sure the app is and how it came
// to be, what it rests on, what rests on it, and why it works.

import type { ComponentChildren } from 'preact';
import { dayPhrase } from '../../app/format';
import { sessionCan } from '../../app/plan';
import { href } from '../../app/router';
import { catalog, learner, now } from '../../app/state';
import { gapName } from '../../content/gaps';
import { lessonById } from '../../content/lessons';
import { hasDrill } from '../../drills/registry';
import { fieldOf, type Field, type Island } from '../../engine/map';
import { startOfDay } from '../../engine/schedule/scheduler';
import { shownBy, type Gap } from '../../engine/skills/learner';
import type { SkillDef } from '../../engine/skills/types';
import { Fold } from '../../ui/Fold';
import { InShort } from '../../ui/lesson/Text';
import { Sheet } from '../../ui/Sheet';
import { Gauge } from '../board/parts';
import { BeliefChart } from './BeliefChart';
import { fieldSays, percent, skillSays, toneOf } from './words';

/** What each way of practising a part of a song is called. */
const WAY: Readonly<Record<string, string>> = {
  'wait-chunk': 'Note by note',
  'play-time': 'In time',
  'sing-chunk': 'Sung',
  'chords-chunk': 'With the left-hand chords',
  'hands-chunk': 'Both hands',
  'play-through': 'In time, without stopping',
  'whole-song': 'Cold, with the app waiting for each note',
};

/** More links than this in a row are a list nobody reads. */
const MOST_LINKS = 8;

function Part(props: { title: string; testId?: string; children: ComponentChildren }) {
  return (
    <section class="sheet-part" data-testid={props.testId}>
      <h2>{props.title}</h2>
      {props.children}
    </section>
  );
}

/** A gap that was found here, and whether it has closed since. */
function GapLine({ gap }: { gap: Gap }) {
  const on = dayPhrase(startOfDay(gap.day).getTime());
  return (
    <p class="small" data-testid="field-gap" data-open={gap.closedAt === null ? 'yes' : 'no'}>
      {gap.closedAt === null ? '! ' : '✓ '}
      Found to be missing on {on}: {gapName(gap, catalog.value)}.{' '}
      {gap.closedAt === null
        ? 'It counts as closed once it has gone right at the first try on two later days.'
        : `Closed on ${dayPhrase(gap.closedAt)}.`}
    </p>
  );
}

/** One skill of a field. */
function Skill(props: { def: SkillDef; title?: string | undefined }) {
  const { def, title } = props;
  const model = learner();
  const state = model.get(def.id);
  return (
    <div class="skill-part" data-testid={`skill-${def.id}`}>
      {title && <h3>{title}</h3>}
      <Gauge
        name="How sure the app is"
        says={state ? percent(state.pKnow) : 'nothing tried yet'}
        share={state?.pKnow ?? 0}
      />
      <p data-testid="skill-says">
        {skillSays(def.id, {
          learner: model,
          catalog: catalog.value,
          now: now(),
          can: (under) => sessionCan(under),
        })}
      </p>
      {state && <BeliefChart state={state} />}
      <div class="row">
        <a class="button" href={href(`practise/${def.id}`)} data-testid={`go-${def.id}`}>
          Practise it
        </a>
        {state && !(model.known(def.id) && state.lastCorrect) && (
          <a class="button quiet" href={href(`look/${def.id}`)} data-testid={`look-${def.id}`}>
            Look underneath
          </a>
        )}
      </div>
    </div>
  );
}

/** Links to other fields, with how they stand. */
function Links(props: { fields: readonly Field[] }) {
  const { fields } = props;
  return (
    <ul class="field-links">
      {fields.slice(0, MOST_LINKS).map((field) => (
        <li>
          <a href={href(`skills/${field.id}`)} data-state={field.state}>
            {field.title}
          </a>
          <span class="small muted">: {fieldSays(field)}</span>
        </li>
      ))}
      {fields.length > MOST_LINKS && (
        <li class="small muted">and {fields.length - MOST_LINKS} more</li>
      )}
    </ul>
  );
}

/** The fields other than its own that some skills lie in, each once. */
function othersOf(map: readonly Island[], field: Field, ids: readonly string[]): Field[] {
  const found = ids.map((id) => fieldOf(map, id)?.field).filter((f) => f !== undefined);
  return [...new Set(found)].filter((f) => f.id !== field.id);
}

export function FieldSheet(props: {
  map: readonly Island[];
  island: Island;
  field: Field;
  onClose: () => void;
  closing: string;
}) {
  const { map, island, field } = props;
  const defs = field.skills
    .map((id) => catalog.value.get(id))
    .filter((def): def is SkillDef => !!def && hasDrill(def.drill));
  const under = othersOf(
    map,
    field,
    defs.flatMap((def) => def.prereqs),
  );
  const over = othersOf(
    map,
    field,
    defs.flatMap((def) => catalog.value.dependents(def.id)),
  );
  const gaps = learner().gaps.filter((gap) =>
    [gap.root, ...shownBy(gap)].some((id) => field.skills.includes(id)),
  );
  // The same gap found twice is said once, the latest.
  const said = [...new Map(gaps.map((gap) => [gapName(gap, catalog.value), gap])).values()];
  const lessons = [...new Set(defs.map((def) => def.why))]
    .map(lessonById)
    .filter((lesson) => lesson !== null);
  return (
    <Sheet
      id="skill"
      tone={toneOf(island.area)}
      label={island.title}
      title={field.title}
      onClose={props.onClose}
      closing={props.closing}
    >
      {said.map((gap) => (
        <GapLine gap={gap} />
      ))}
      {defs.map((def) => (
        <Skill def={def} title={defs.length > 1 ? (WAY[def.drill] ?? def.title) : undefined} />
      ))}
      {under.length > 0 && (
        <Part title="What it rests on" testId="rests-on">
          <Links fields={under} />
        </Part>
      )}
      {over.length > 0 && (
        <Part title="What rests on it" testId="carries">
          <Links fields={over} />
        </Part>
      )}
      {lessons.length > 0 && (
        <Part title="Why it works" testId="field-why">
          {lessons.map((lesson) => (
            <Fold name={`field-why/${lesson.id}`} class="take-apart">
              <summary>{lesson.title}</summary>
              <InShort lesson={lesson} heading={false} />
              <p>
                <a href={href(`why/${lesson.id}`)}>The whole lesson</a>
              </p>
            </Fold>
          ))}
        </Part>
      )}
    </Sheet>
  );
}
