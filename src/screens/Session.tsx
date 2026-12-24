import { useEffect, useRef, useState } from 'preact/hooks';
import { startMic } from '../audio/mic';
import { minutesPhrase, plural, whenPhrase } from '../app/format';
import { href } from '../app/router';
import { leaveSingingOut, nextSession, sessionCan } from '../app/plan';
import {
  askForDurableStorage,
  catalog,
  learner,
  now,
  prefs,
  record,
  sittingIsLong,
  sittingMinutes,
  today,
} from '../app/state';
import { DrillHost } from '../drills/DrillHost';
import { keepResult } from '../drills/keep';
import type { DrillResult } from '../drills/types';
import { MAX_MINUTES, easyWin, type PlanItem } from '../engine/session/planner';
import { diagnose, type Diagnosis } from '../engine/skills/diagnose';
import { weekOf } from '../engine/skills/learner';
import { isSung, type SkillDef } from '../engine/skills/types';
import { isBuilt } from './registry';
import { SchemeButton } from '../ui/SchemeButton';
import { backTo } from '../ui/PageTop';
import { Title } from '../ui/Title';

const REASON_LABEL: Record<PlanItem['reason'], string> = {
  warmup: 'Warm-up',
  review: 'Bringing back',
  retry: 'Once more',
  new: 'New',
  why: 'Why it works',
};

interface Done {
  skill: string;
  correct: boolean;
  reason: PlanItem['reason'];
  practice: boolean;
  /** Whether this was the first time the skill was ever tried. */
  first: boolean;
}

/** What is said between two drills after a miss. */
interface Note {
  kind: Diagnosis['kind'] | 'enough';
  message: string;
}

const NOTE_TITLE: Record<Note['kind'], string> = {
  gap: 'Looking for the gap',
  slip: 'A slip, most likely',
  hint: 'A closer look',
  enough: 'Enough of this one for today',
};

/** How far a lesson was read, in steps. */
interface Read {
  lesson: string;
  to: number;
  of: number;
}

/** One practice session: a queue of small drills, a note when something goes wrong, and a short summary. */
export function SessionScreen() {
  const [plan] = useState(() => nextSession());
  const queue = useRef<PlanItem[]>([...plan.items]);
  const [position, setPosition] = useState(0);
  /** Goes up when something else takes the place of the drill that is shown. */
  const [turn, setTurn] = useState(0);
  /** The place in the queue whose result is on the screen already. */
  const [shownAt, setShownAt] = useState(-1);
  const [phase, setPhase] = useState<'run' | 'note' | 'pause' | 'summary'>(
    plan.items.length > 0 ? 'run' : 'summary',
  );
  const [note, setNote] = useState<Note | null>(null);
  const done = useRef<Done[]>([]);
  const read = useRef<Read[]>([]);
  /** The try being written into the log. */
  const kept = useRef<Promise<void>>(Promise.resolve());
  const sessionId = useRef(
    typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : String(Date.now()),
  );
  const startedAt = useRef(performance.now());
  const saved = useRef(false);
  const endedOnWin = useRef(false);
  const lessonsShown = useRef(new Set<string>());
  /** Skills that went wrong twice running and were looked into from underneath. */
  const lookedInto = useRef(new Set<string>());
  const stopOffered = useRef(false);

  useEffect(() => {
    void askForDurableStorage();
    if (prefs.value.micOk) void startMic();
    return () => void save();
  }, []);

  const save = async () => {
    if (saved.current || done.current.length === 0) return;
    saved.current = true;
    await record('session', {
      id: sessionId.current,
      day: today(),
      seconds: Math.round((performance.now() - startedAt.current) / 1000),
      attempts: done.current.length,
      right: done.current.filter((d) => d.correct).length,
      newSkills: done.current.filter((d) => d.first).length,
    });
  };

  const finish = async () => {
    await save();
    setPhase('summary');
  };

  const advance = async () => {
    const elapsed = (performance.now() - startedAt.current) / 1000;
    const budget = Math.min(MAX_MINUTES, prefs.value.minutes) * 60;
    const next = position + 1;
    // Past the planned time, extra tries are dropped; past the hard cap, everything is.
    if (elapsed > MAX_MINUTES * 60) queue.current.length = next;
    else if (elapsed > budget + 60) {
      queue.current = [
        ...queue.current.slice(0, next),
        ...queue.current.slice(next).filter((i) => i.reason !== 'retry'),
      ];
    }
    if (next >= queue.current.length) {
      const last = done.current[done.current.length - 1];
      if (last && !last.correct && !endedOnWin.current && prefs.value.endOnWin) {
        // End on a success: one thing the learner knows well.
        endedOnWin.current = true;
        const win = easyWin(
          { learner: learner(), catalog: catalog.value, now: now(), can: sessionCan },
          [last.skill],
        );
        if (win) {
          queue.current.push({ skill: win, reason: 'retry', practice: true, fresh: false });
          setPosition(next);
          setPhase('run');
          return;
        }
      }
      await finish();
      return;
    }
    setPosition(next);
    setPhase('run');
  };

  /** Goes on without anything sung. What was asked just now is not counted: it was not tried. */
  const skipSinging = async () => {
    void leaveSingingOut();
    const isLeft = (i: PlanItem) => {
      const def = catalog.value.get(i.skill);
      return !!def && !isSung(def);
    };
    const ahead = queue.current.slice(position).filter(isLeft);
    // There was nothing else in it: then a session of other things, if there are any.
    if (ahead.length === 0 && done.current.length === 0) ahead.push(...nextSession().items);
    queue.current = [...queue.current.slice(0, position), ...ahead];
    if (ahead.length === 0) await finish();
    else setTurn(turn + 1);
  };

  /** A try counts from the moment its result is shown, also for a learner who stops right there. */
  const onShown = (item: PlanItem, def: SkillDef, result: DrillResult) => {
    setShownAt(position);
    const first = !learner().introduced(def.id);
    kept.current = keepResult(def, result, {
      session: sessionId.current,
      practice: item.practice,
    });
    done.current.push({
      skill: def.id,
      correct: result.correct,
      reason: item.reason,
      practice: item.practice,
      first,
    });
  };

  const onDone = async (item: PlanItem, def: SkillDef, result: DrillResult) => {
    // What comes next is worked out with this try in the log.
    await kept.current;
    if (item.fresh || item.inShort) lessonsShown.current.add(def.id);
    if (result.read && result.read.to > result.read.from)
      read.current.push({ lesson: def.title, to: result.read.to, of: result.read.of });
    if (result.unmarked) {
      await advance();
      return;
    }
    if (!result.correct) {
      const model = learner();
      const lessonsWanted = prefs.value.lessonSeconds > 0;
      const diagnosis = diagnose(def.id, model, catalog.value);
      const ahead = queue.current.slice(position + 1);
      const retry: PlanItem = { skill: def.id, reason: 'retry', practice: true, fresh: false };
      if (diagnosis?.kind === 'gap' && lookedInto.current.has(def.id)) {
        // What it rests on has been gone over, and it went wrong again: enough of it for this session.
        queue.current = queue.current.filter((i, n) => n <= position || i.skill !== def.id);
        setNote({
          kind: 'enough',
          message:
            'You have been over what it rests on, and it is not there yet. That is fine. It comes round again another day, and the sleep in between does part of the work.',
        });
        setPhase('note');
        return;
      }
      if (diagnosis?.kind === 'gap') {
        // Look underneath: the weakest things this rests on, then its lesson, then the skill again.
        lookedInto.current.add(def.id);
        const inserts: PlanItem[] = [];
        for (const id of diagnosis.probes) {
          const probe = catalog.value.get(id);
          if (!probe || !sessionCan(probe)) continue;
          // A lesson nobody has read yet cannot be asked about cold.
          const inShort = !model.introduced(id) && id.startsWith('theory.');
          if (inShort && !lessonsWanted) continue;
          // A probe that was coming later anyway is brought forward instead of being asked twice.
          const coming = queue.current.findIndex((i, n) => n > position && i.skill === id);
          if (coming >= 0) inserts.push(queue.current.splice(coming, 1)[0]!);
          else
            inserts.push({
              skill: id,
              reason: 'retry',
              practice: false,
              fresh: false,
              inShort,
            });
        }
        const lesson = `theory.${diagnosis.reteach}`;
        const lessonDef = catalog.value.get(lesson);
        if (
          lessonsWanted &&
          lessonDef &&
          sessionCan(lessonDef) &&
          !lessonsShown.current.has(lesson) &&
          !inserts.some((i) => i.skill === lesson)
        ) {
          inserts.push({
            skill: lesson,
            reason: 'why',
            practice: false,
            fresh: false,
            inShort: true,
          });
        }
        // Going over the lesson ends with a question of its own: that is the other try.
        const again = inserts.some((i) => i.skill === def.id) ? [] : [retry];
        queue.current.splice(position + 1, 0, ...inserts, ...again);
      } else if (!ahead.slice(0, 4).some((i) => i.skill === def.id)) {
        queue.current.splice(Math.min(queue.current.length, position + 3), 0, retry);
      }
      if (diagnosis) {
        setNote(diagnosis);
        setPhase('note');
        return;
      }
    }
    // After about 25 minutes in one sitting (or what the learner has set), a right answer is the moment
    // to suggest stopping. Offered once.
    if (
      result.correct &&
      !stopOffered.current &&
      sittingIsLong() &&
      position + 1 < queue.current.length
    ) {
      stopOffered.current = true;
      setPhase('pause');
      return;
    }
    await advance();
  };

  if (phase === 'summary')
    return (
      <Summary
        done={done.current}
        read={read.current}
        planned={plan.items.length}
        startedAt={startedAt.current}
      />
    );

  const item = queue.current[position]!;
  const def = catalog.value.get(item.skill);
  if (!def) {
    void advance();
    return null;
  }

  return (
    <main class="page" data-testid="session">
      <div class="topbar">
        <div class="progress" aria-label="Progress through this session">
          <span style={{ width: `${(position / Math.max(1, queue.current.length)) * 100}%` }} />
        </div>
        {phase === 'run' && isSung(def) && shownAt !== position && (
          <button
            type="button"
            class="quiet small"
            title="Leaves singing out of sessions for the next two hours"
            onClick={() => void skipSinging()}
            data-testid="skip-singing"
          >
            Skip singing
          </button>
        )}
        <button
          type="button"
          class="quiet small"
          onClick={() => void finish()}
          data-testid="stop-session"
        >
          Stop here
        </button>
        <SchemeButton />
      </div>
      {phase === 'pause' ? (
        <div class="card" data-testid="stop-suggestion">
          <h2>A good place to stop</h2>
          <p>
            You have been practising for about {Math.round(sittingMinutes())} minutes, and that last
            one was right. Ending on a success leaves a good last memory of the session, and sleep
            does part of the learning from here. What is left will be waiting.
          </p>
          <div class="row">
            <button
              type="button"
              class="primary"
              onClick={() => void finish()}
              data-testid="stop-now"
            >
              Stop here
            </button>
            <button type="button" onClick={() => void advance()} data-testid="carry-on">
              Carry on
            </button>
          </div>
        </div>
      ) : phase === 'note' && note ? (
        <div class="card" data-testid="diagnosis" data-kind={note.kind}>
          <h2>{NOTE_TITLE[note.kind]}</h2>
          <p>{note.message}</p>
          <button
            type="button"
            class="primary"
            onClick={() => void advance()}
            data-testid="continue"
          >
            Carry on
          </button>
        </div>
      ) : (
        <DrillHost
          key={`${position}:${item.skill}`}
          def={def}
          fresh={item.fresh}
          inShort={item.inShort ?? false}
          inParts
          label={REASON_LABEL[item.reason]}
          onShown={(result) => onShown(item, def, result)}
          onDone={(result) => void onDone(item, def, result)}
        />
      )}
    </main>
  );
}

function Summary(props: { done: Done[]; read: Read[]; planned: number; startedAt: number }) {
  const model = learner();
  const reviews = props.done.filter((d) => d.reason === 'warmup' || d.reason === 'review');
  const reviewsRight = reviews.filter((d) => d.correct).length;
  const seconds = (performance.now() - props.startedAt) / 1000;
  const next = model.nextReviewAt(now());
  const week = weekOf(today());
  const thisWeek = model.sessionsInWeek(week);
  const weeks = model.weeksWithThreeSessions();
  const fresh = props.done
    .filter((d) => d.first)
    .map((d) => catalog.value.get(d.skill))
    .filter((d): d is SkillDef => !!d);

  if (props.planned > 0 && props.done.length === 0 && props.read.length === 0) {
    return (
      <main class="page" data-testid="summary">
        <Title text="Another time" />
        <p>
          You stopped before the first answer, so nothing has changed. The same things will be here
          when you come back.
        </p>
        <a class="button primary" {...backTo('')} data-testid="summary-home">
          Home
        </a>
      </main>
    );
  }

  if (props.planned === 0) {
    return (
      <main class="page" data-testid="summary">
        <Title text="Nothing is waiting" />
        <p>
          Nothing is due right now, and today's new material is done.{' '}
          {next ? `The next review falls ${whenPhrase(next, now())}.` : ''}
        </p>
        <p>You can still play anything you like from the song list. Nothing is locked.</p>
        <div class="row">
          <a class="button primary" {...backTo('')}>
            Home
          </a>
          <a class="button" href={href('songs')}>
            Songs
          </a>
          <a class="button" href={href('roadmap')}>
            Roadmap
          </a>
        </div>
      </main>
    );
  }

  return (
    <main class="page" data-testid="summary">
      <Title text="Done for now" />
      <p class="muted">
        {[
          minutesPhrase(seconds),
          ...(props.done.length > 0 ? [plural(props.done.length, 'drill')] : []),
        ].join(', ')}
        .
      </p>
      <div class="card">
        {reviews.length > 0 && (
          <p data-testid="summary-reviews">
            <strong>Came back:</strong> {reviewsRight} of {reviews.length} right at the first try.
          </p>
        )}
        {fresh.length > 0 && (
          <p data-testid="summary-new">
            <strong>New today:</strong> {fresh.map((d) => d.title).join('; ')}.
          </p>
        )}
        {props.read.map((r) => (
          <p data-testid="summary-read">
            <strong>Read:</strong> {r.lesson}
            {r.to < r.of
              ? `, ${r.to} of its ${r.of} steps. It goes on from there next time.`
              : ', to the end.'}
          </p>
        ))}
        {next && (
          <p data-testid="summary-next">
            <strong>Next review:</strong> {whenPhrase(next, now())}.
          </p>
        )}
        <p class="small muted" data-testid="summary-week">
          Sessions this week: {thisWeek} (three makes a full week). Full weeks so far: {weeks}.
        </p>
      </div>
      <div class="row">
        <a class="button primary" {...backTo('')} data-testid="summary-home">
          Home
        </a>
        <a class="button" href={href('songs')}>
          Songs
        </a>
        {isBuilt('skills') && (
          <a class="button" href={href('skills')}>
            What I know
          </a>
        )}
      </div>
    </main>
  );
}
