import { useState } from 'preact/hooks';
import { href } from '../app/router';
import {
  canRun,
  catalog,
  learner,
  now,
  recordAttempt,
  sittingIsLong,
  sittingMinutes,
} from '../app/state';
import { DrillHost } from '../drills/DrillHost';
import { hasDrill } from '../drills/registry';
import type { DrillResult } from '../drills/types';
import { heavyDay } from '../engine/session/planner';
import { diagnose, type Diagnosis } from '../engine/skills/diagnose';
import { sessionCan } from './Session';
import { isBuilt } from './registry';
import { Title } from '../ui/Title';

/** One skill, practised on its own from anywhere in the app. */
export function PractiseScreen(props: { skillId: string }) {
  const def = catalog.value.get(props.skillId);
  const [round, setRound] = useState(0);
  const [last, setLast] = useState<{ result: DrillResult; note: Diagnosis | null } | null>(null);
  const [wasNew] = useState(() => !learner().introduced(props.skillId));
  const [heavy] = useState(
    () =>
      wasNew &&
      heavyDay({ learner: learner(), catalog: catalog.value, now: now(), can: sessionCan }),
  );
  const back =
    def?.area === 'song'
      ? href(`song/${String(def.params.songId)}`)
      : href(isBuilt('skills') ? 'skills' : 'roadmap');

  if (!def || !hasDrill(def.drill)) {
    return (
      <main class="page" data-testid="missing-practice">
        <p>This practice does not exist in this build of the app.</p>
        <a class="button" href={href('')}>
          Home
        </a>
      </main>
    );
  }
  const blocked = !canRun(def);

  const onDone = async (result: DrillResult) => {
    await recordAttempt({
      skill: def.id,
      correct: result.correct,
      grade: result.grade,
      drill: def.drill,
      ms: Math.round(result.ms),
      ...(result.source ? { source: result.source } : {}),
      ...(result.expected !== undefined ? { expected: result.expected } : {}),
      ...(result.got !== undefined ? { got: result.got } : {}),
      ...(result.wrong !== undefined ? { wrong: result.wrong, total: result.total ?? 0 } : {}),
      ...(result.cents !== undefined ? { cents: result.cents } : {}),
      ...(result.level !== undefined ? { level: result.level } : {}),
    });
    for (const extra of result.also ?? []) {
      await recordAttempt({
        skill: extra.skill,
        correct: extra.correct,
        grade: extra.correct ? 3 : 1,
        drill: `inside:${def.drill}`,
        practice: true,
        ...(extra.expected !== undefined ? { expected: extra.expected } : {}),
        ...(extra.got !== undefined ? { got: extra.got } : {}),
      });
    }
    setLast({ result, note: result.correct ? null : diagnose(def.id, learner(), catalog.value) });
  };

  return (
    <main class="page" data-testid="practise">
      <div class="topbar">
        <a class="back" href={back} aria-label="Back">
          ←
        </a>
        <Title text="Practise" />
      </div>
      {heavy && (
        <p class="note-box" data-testid="heavy-note">
          A lot is due today already. Starting something new adds to it. Carry on if you want to; it
          is your call.
        </p>
      )}
      {blocked && (
        <p class="note-box bad" data-testid="needs-input">
          {def.needs === 'mic'
            ? 'This one listens through the microphone. Switch it on in the Set-up check first.'
            : 'This one needs the keyboard cable: the microphone cannot follow several notes at once.'}{' '}
          <a href={href('setup')}>Open the Set-up check</a>
        </p>
      )}
      {last ? (
        <div class="card" data-testid="practise-result">
          <h2>{last.result.correct ? 'Through' : 'Not yet'}</h2>
          {last.note && <p data-testid="diagnosis">{last.note.message}</p>}
          {last.result.correct && sittingIsLong() && (
            <p class="note-box" data-testid="stop-suggestion">
              About {Math.round(sittingMinutes())} minutes of practice in this sitting, ending on a
              right answer. This is a good place to stop.
            </p>
          )}
          <div class="row">
            <button
              type="button"
              class="primary"
              data-testid="again"
              onClick={() => {
                setLast(null);
                setRound(round + 1);
              }}
            >
              Again
            </button>
            <a class="button" href={back}>
              Back
            </a>
            <a class="button" href={href(`why/${def.why}`)}>
              Why it works
            </a>
          </div>
        </div>
      ) : (
        <DrillHost
          key={round}
          def={def}
          fresh={wasNew && round === 0}
          onDone={(r) => void onDone(r)}
        />
      )}
    </main>
  );
}
