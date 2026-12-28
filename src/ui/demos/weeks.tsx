// Five weeks of somebody made up. Nothing in this figure is drawn from a table:
// the app plans each session as it plans the learner's own, takes down how it
// went, and plans the next one from that.

import { useEffect, useState } from 'preact/hooks';
import { clockText } from '../../app/format';
import { learner } from '../../app/state';
import { attemptsOf } from '../../drills/attempts';
import { dice } from '../../engine/random';
import { learnerDay, type Scheduler } from '../../engine/schedule/scheduler';
import { currentSong, planSession, type PlanItem } from '../../engine/session/planner';
import { Catalog } from '../../engine/skills/catalog';
import { Learner } from '../../engine/skills/learner';
import type { SkillDef } from '../../engine/skills/types';
import { builtInSongs } from '../../engine/songs/library';
import { Figure, FIGURE_WIDTH, Readout, Slider } from './kit';

/** What a piece of a session is for. */
type Kind = 'back' | 'new' | 'lesson';
const KIND: Readonly<Record<PlanItem['reason'], Kind>> = {
  warmup: 'back',
  review: 'back',
  new: 'new',
  // (What is new comes round again in its first session. Nothing else does, where every day has one.)
  retry: 'new',
  why: 'lesson',
};

export interface Day {
  parts: { kind: Kind; seconds: number }[];
  /** How many things come back, and how many are met for the first time. */
  back: number;
  fresh: number;
  seconds: number;
  /** How many things there are to look after at the end of the day. */
  met: number;
}

export const DAYS = 35;
const MINUTES = 5;
/** One answer in so many goes wrong. */
const SLIPS = 20;
/** They have a screen, and neither a keyboard nor a guitar nor a microphone. */
const can = ({ needs, area }: SkillDef) =>
  !['mic', 'cable', 'several'].includes(needs) && area !== 'guitar';

/** Their days, one after the other. */
export function* daysOf(scheduler: Scheduler): Generator<Day> {
  const catalog = new Catalog(builtInSongs());
  const them = new Learner(scheduler, (id) => catalog.bkt(id));
  const roll = dice(5);
  let written = 0;
  const write = (type: string, t: number, data: object) =>
    them.apply({ id: `${(written += 1)}`, deviceId: 'made-up', t, type, data });
  for (let d = 0; d < DAYS; d += 1) {
    const now = new Date(2027, 0, 4 + d, 18);
    const songId = currentSong(them, catalog, null);
    const plan = planSession({ learner: them, catalog, now, minutes: MINUTES, songId, can });
    let t = now.getTime();
    for (const { skill, reason, practice, seconds = 0 } of plan.items) {
      const def = catalog.get(skill)!;
      t += seconds * 1000;
      if (reason === 'why') {
        const lesson = String(def.params.lesson);
        const part = catalog.lessonPart(lesson, them.stepsRead(lesson))!;
        write('lesson', t, { lesson, step: part.to });
        if (!part.ends) continue;
      }
      const correct = roll() * SLIPS >= 1;
      const result = { correct, grade: correct ? 3 : 1, ms: def.seconds * 400 } as const;
      for (const attempt of attemptsOf(def, result, { practice }))
        write('attempt', t, { ...attempt, day: learnerDay(new Date(t)) });
    }
    const count = (kind: Kind) => plan.items.filter(({ reason }) => KIND[reason] === kind).length;
    yield {
      parts: plan.items.map(({ reason, seconds = 0 }) => ({ kind: KIND[reason], seconds })),
      back: count('back'),
      fresh: plan.items.filter(({ reason }) => reason === 'new').length,
      seconds: plan.seconds,
      met: [...them.skills.keys()].filter((id) => !id.startsWith('theory.')).length,
    };
  }
}

/** The seconds of a day that go to one kind of thing. */
export const secondsOf = ({ parts }: Day, kind: Kind): number =>
  parts.reduce((sum, part) => sum + (part.kind === kind ? part.seconds : 0), 0);

const KINDS = [
  { kind: 'back', looks: 'f-bar', says: 'comes back' },
  { kind: 'new', looks: 'f-mark-fill', says: 'new' },
  { kind: 'lesson', looks: 'f-block', says: 'a piece of a lesson' },
] as const satisfies { kind: Kind; looks: string; says: string }[];
const LOOKS = Object.fromEntries(KINDS.map(({ kind, looks }) => [kind, looks]));

/** The longest session that is drawn, in minutes. */
const MOST = 6;
const LEFT = 40;
const PITCH = (FIGURE_WIDTH - LEFT) / DAYS;
const [TOP, GROUND] = [16, 106];
const [ROW, ROW_ENDS] = [126, 148];
const up = (seconds: number) => (seconds / (MOST * 60)) * (GROUND - TOP);
const along = (seconds: number) => (seconds / (MOST * 60)) * FIGURE_WIDTH;

const come = (n: number) => (n === 1 ? 'one thing comes back' : `${n} things come back`);
const areNew = (n: number) => (n === 1 ? 'one thing is new' : `${n} things are new`);

export function FiveWeeks() {
  const [days, setDays] = useState<readonly Day[]>([]);
  const [day, setDay] = useState(1);
  useEffect(() => {
    let isGone = false;
    const all: Day[] = [];
    const work = daysOf(learner().scheduler);
    // A week at a time, so that the page stays awake on a slow device.
    const goOn = () => {
      if (isGone) return;
      for (let n = 0; n < 7; n += 1) {
        const next = work.next();
        if (next.done) return setDays(all);
        all.push(next.value);
      }
      window.setTimeout(goOn);
    };
    const timer = window.setTimeout(goOn);
    return () => {
      isGone = true;
      window.clearTimeout(timer);
    };
  }, []);
  const chosen = days[day - 1];
  const x = LEFT + (day - 1) * PITCH;
  let at = 0;
  return (
    <>
      <Slider label={`Day ${day}`} min={1} max={DAYS} value={day} onInput={setDay} />
      <p class="f-legend small">
        {KINDS.map(({ looks, says }) => (
          <span>
            <svg viewBox="0 0 10 10" aria-hidden="true">
              <rect class={looks} width="10" height="10" />
            </svg>
            {says}
          </span>
        ))}
      </p>
      <Figure
        height={166}
        label={`Thirty-five sessions as columns, and under them the session of day ${day} from its beginning to its end.`}
      >
        {[0, up(MINUTES * 60)].map((high) => (
          <line class="f-line" x1={LEFT} x2={FIGURE_WIDTH} y1={GROUND - high} y2={GROUND - high} />
        ))}
        <text class="f-text" x={LEFT - 5} y={GROUND - up(MINUTES * 60) + 4} text-anchor="end">
          {MINUTES} min
        </text>
        {[1, 2, 3, 4, 5].map((week) => (
          <text class="f-text" x={LEFT + (week - 0.5) * 7 * PITCH} y="10" text-anchor="middle">
            week {week}
          </text>
        ))}
        {days.map((one, d) => {
          let below = 0;
          return KINDS.map(({ kind, looks }) => {
            const high = up(secondsOf(one, kind));
            if (high === 0) return null;
            below += high;
            return (
              <rect
                class={looks}
                x={LEFT + d * PITCH + 1}
                y={GROUND - below}
                width={PITCH - 2}
                height={high - 1}
              />
            );
          });
        })}
        {chosen && (
          <>
            {/* The column of the day, laid down and drawn larger. */}
            <path
              class="f-line strong"
              d={`M${x} ${GROUND + 3}H${x + PITCH}L${along(chosen.seconds)} ${ROW - 3}H0L${x} ${GROUND + 3}`}
            />
            {chosen.parts.map(({ kind, seconds }) => {
              const from = at;
              at += seconds;
              return (
                <rect
                  class={LOOKS[kind]}
                  x={along(from)}
                  y={ROW}
                  width={Math.max(1, along(seconds) - 1.5)}
                  height={ROW_ENDS - ROW}
                />
              );
            })}
          </>
        )}
        {[0, 1, 2, 3, 4, 5].map((minutes) => (
          <text
            class="f-text"
            x={along(minutes * 60)}
            y={ROW_ENDS + 14}
            text-anchor={minutes === 0 ? 'start' : 'middle'}
          >
            {minutes === 1 ? '1 min' : minutes}
          </text>
        ))}
        <rect
          class="f-hit"
          x={LEFT}
          y={TOP}
          width={FIGURE_WIDTH - LEFT}
          height={GROUND - TOP}
          onClick={({ clientX, currentTarget }) => {
            const { left, width } = currentTarget.getBoundingClientRect();
            setDay(Math.min(DAYS, 1 + Math.floor(((clientX - left) / width) * DAYS)));
          }}
        />
      </Figure>
      <Readout>
        {chosen ? (
          <>
            Day {day}: {chosen.back > 0 ? come(chosen.back) : 'nothing comes back'}, and{' '}
            {chosen.fresh > 0 ? areNew(chosen.fresh) : 'nothing is new'}. It takes{' '}
            {clockText(chosen.seconds)} minutes. By now there are {chosen.met} things to look after.
          </>
        ) : (
          'The app is planning thirty-five sessions …'
        )}
      </Readout>
    </>
  );
}
