import { useEffect, useRef, useState } from 'preact/hooks';
import { startMic } from '../audio/mic';
import { elsewhere, leaveOut, nextSession, sessionCan, type Elsewhere } from '../app/plan';
import {
  askForDurableStorage,
  canRun,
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
import { hasDrill } from '../drills/registry';
import type { DrillResult } from '../drills/types';
import { Sitting, type Step } from '../engine/session/sitting';
import { partOf } from '../engine/skills/catalog';
import type { SkillDef } from '../engine/skills/types';
import { SchemeButton } from '../ui/SchemeButton';
import { Summary, type Done, type Read } from './session/Summary';
import { TalkCard } from './session/TalkCard';

const REASON_LABEL: Record<Step['reason'], string> = {
  warmup: 'Warm-up',
  review: 'Bringing back',
  retry: 'Once more',
  new: 'New',
  why: 'Why it works',
  check: 'Looking underneath',
  fresh: 'Trying it out',
};

const secondsSince = (start: number) => (performance.now() - start) / 1000;

/**
 * One practice session: a queue of small drills, a word when something goes
 * wrong, and a short summary. What comes after what is decided in
 * engine/session/sitting.ts. With `look` it is about one skill only: what
 * that rests on is gone through until it is clear what is missing.
 */
export function SessionScreen(props: { look?: string }) {
  const { look } = props;
  const startedAt = useRef(performance.now());
  const [since] = useState(() => now().getTime());
  const [plan] = useState(() => (look ? null : nextSession()));
  const [sitting] = useState(() => {
    const made = new Sitting({
      items: plan?.items ?? [],
      learner,
      catalog: () => catalog.value,
      // Somebody who looks into one thing has chosen it, whatever is left out of their sessions.
      can: look ? (def) => hasDrill(def.drill) && canRun(def) : sessionCan,
      now,
      elapsed: () => secondsSince(startedAt.current),
      minutes: () => prefs.value.minutes,
      lessons: () => prefs.value.lessonSeconds > 0,
      endOnWin: () => prefs.value.endOnWin,
      onGap: (gap) => void record('gap', gap),
    });
    if (look) made.look(look);
    return made;
  });
  const [planned] = useState(sitting.queue.length);
  const [, setTurn] = useState(0);
  const redraw = () => setTurn((n) => n + 1);
  /** The place in the queue whose result is on the screen already. */
  const [shownAt, setShownAt] = useState(-1);
  const [isPaused, setPaused] = useState(false);
  const [isOver, setOver] = useState(sitting.phase === 'over');
  const done = useRef<Done[]>([]);
  const read = useRef<Read[]>([]);
  /** The try being written into the log. */
  const kept = useRef<Promise<void>>(Promise.resolve());
  const sessionId = useRef(
    typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : String(Date.now()),
  );
  const saved = useRef(false);
  const stopOffered = useRef(false);

  const save = async () => {
    // Looking into one thing is no session: it would fill up the week.
    if (saved.current || done.current.length === 0 || look) return;
    saved.current = true;
    await record('session', {
      id: sessionId.current,
      day: today(),
      seconds: Math.round(secondsSince(startedAt.current)),
      attempts: done.current.length,
      right: done.current.filter((d) => d.correct).length,
      newSkills: done.current.filter((d) => d.first).length,
    });
  };

  useEffect(() => {
    void askForDurableStorage();
    if (prefs.value.micOk) void startMic();
    return () => void save();
  }, []);

  const finish = async () => {
    await save();
    setOver(true);
  };

  /** Shows what comes next, whatever that is. */
  const goOn = () => (sitting.phase === 'over' ? void finish() : redraw());

  /** Goes on without anything sung, or anything to be heard. What was asked just now is not counted: it was not tried. */
  const skip = (what: Elsewhere) => {
    void leaveOut(what);
    const isLeft = ({ skill }: Step) => {
      const def = catalog.value.get(skill);
      return !!def && elsewhere(def) !== what;
    };
    // Where there was nothing else in it, a session of other things, if there are any.
    sitting.leaveOut(isLeft, () => (done.current.length === 0 && !look ? nextSession().items : []));
    goOn();
  };

  /** A try counts from the moment its result is shown, also for a learner who stops right there. */
  const onShown = (item: Step, def: SkillDef, result: DrillResult) => {
    setShownAt(sitting.position);
    const first = !learner().introduced(def.id);
    kept.current = keepResult(def, result, {
      ...(look ? {} : { session: sessionId.current }),
      practice: item.practice,
      ...(item.part ? { part: item.part } : {}),
    });
    done.current.push({ skill: def.id, correct: result.correct, reason: item.reason, first });
  };

  const onDone = async (def: SkillDef, result: DrillResult) => {
    // What comes next is worked out with this try in the log.
    await kept.current;
    if (result.read && result.read.to > result.read.from)
      read.current.push({ lesson: def.title, to: result.read.to, of: result.read.of });
    const { correct, wrong = 0, unmarked = false } = result;
    sitting.answer({ correct, wrong, unmarked });
    // After about 25 minutes in one sitting (or what the learner has set), a right answer is the moment
    // to suggest stopping. Offered once, and not in the middle of something.
    const isGoodMoment = correct && !unmarked && sitting.phase === 'drill' && !sitting.isBusy;
    if (isGoodMoment && !stopOffered.current && sittingIsLong()) {
      stopOffered.current = true;
      setPaused(true);
      return;
    }
    goOn();
  };

  if (isOver)
    return (
      <Summary
        done={done.current}
        read={read.current}
        found={sitting.found}
        songId={plan?.songId ?? null}
        planned={planned}
        seconds={secondsSince(startedAt.current)}
        since={since}
        look={look ?? null}
      />
    );

  const { item, talk, position } = sitting;
  const whole = item && catalog.value.get(item.skill);
  const def = whole && item.part ? partOf(whole, item.part) : whole;
  const place = !talk && !isPaused && def && shownAt !== position ? elsewhere(def) : null;
  if (!talk && !def) {
    // A song that is gone since the session was planned.
    sitting.goOn();
    goOn();
    return null;
  }

  return (
    <main class="page" data-testid="session">
      <div class="topbar">
        <div class="progress" aria-label="Progress through this session">
          <span
            style={{
              width: `${(Math.max(0, position) / Math.max(1, sitting.queue.length)) * 100}%`,
            }}
          />
        </div>
        {place && (
          <button
            type="button"
            class="quiet small"
            title={`Leaves ${place} out of sessions for the next two hours`}
            onClick={() => skip(place)}
            data-testid={`skip-${place}`}
          >
            Skip {place}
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
      {isPaused ? (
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
            <button type="button" onClick={() => setPaused(false)} data-testid="carry-on">
              Carry on
            </button>
          </div>
        </div>
      ) : talk ? (
        <TalkCard
          key={position}
          talk={talk}
          onNext={() => {
            sitting.carryOn();
            goOn();
          }}
        />
      ) : (
        <DrillHost
          key={`${position}:${item!.skill}`}
          def={def!}
          fresh={item!.fresh}
          inShort={item!.inShort ?? false}
          inParts
          label={REASON_LABEL[item!.reason]}
          onShown={(result) => onShown(item!, def!, result)}
          onDone={(result) => void onDone(def!, result)}
        />
      )}
    </main>
  );
}
