// What is behind three of the cards. Each opens as a sheet over the board:
// today's session step by step, the weeks so far, and what has stuck.

import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { minutesPhrase, plural } from '../../app/format';
import { goBackTo, href } from '../../app/router';
import { catalog, learner, today } from '../../app/state';
import { areaProgress, FULL_WEEK, ladder, RUNGS, weeksBack } from '../../engine/progress';
import type { SessionPlan } from '../../engine/session/planner';
import { KNOWN_THRESHOLD } from '../../engine/skills/bkt';
import { AREA_LABEL } from '../../engine/skills/types';
import type { Tone } from '../../ui/PageTop';
import { Title } from '../../ui/Title';
import { hearingThrough } from './cards';
import { dateOf, DayBoxes, Gauge, weekdayOf } from './parts';
import { partsOf, shortTime, todayLine } from './today';

/** How many weeks the page of weeks goes back. */
const WEEKS = 12;

/** The way out of a sheet. The back button then leads away from the home page, and not into the sheet again. */
const close = () => goBackTo('');

function Sheet(props: {
  id: string;
  tone: Tone;
  label: string;
  title: string;
  children: ComponentChildren;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => panel.current?.focus({ preventScroll: true }), []);
  return (
    <div
      class="sheet-over"
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        close();
      }}
    >
      <div
        class={`sheet tone-${props.tone}`}
        role="dialog"
        aria-modal="true"
        aria-label={props.title}
        tabIndex={-1}
        ref={panel}
        data-testid={`sheet-${props.id}`}
      >
        <header>
          <div class="page-name">
            <p class="label">{props.label}</p>
            <Title text={props.title} />
          </div>
          <button type="button" class="sheet-close" onClick={close} data-testid="sheet-close">
            Close
          </button>
        </header>
        {props.children}
      </div>
    </div>
  );
}

function Part(props: { title: string; children: ComponentChildren }) {
  return (
    <section class="sheet-part">
      <h2>{props.title}</h2>
      {props.children}
    </section>
  );
}

function TodaySheet(props: { plan: SessionPlan; onStart: () => void }) {
  const { plan } = props;
  const parts = partsOf(plan);
  const name = (id: string) => catalog.value.get(id)?.title ?? id;
  return (
    <Sheet id="today" tone="main" label="Today" title="Today’s session">
      <p>{todayLine(plan)}</p>
      <div class="row">
        <button type="button" class="primary" onClick={props.onStart} data-testid="sheet-start">
          Start
        </button>
        <span class="small muted">
          About {minutesPhrase(Math.max(60, plan.seconds))}. You can stop at any point: what you
          have done is kept.
        </span>
      </div>
      {parts.length > 0 && (
        <Part title="What it holds">
          <ol class="steps">
            {parts.map((part) => (
              <li data-testid={`part-${part.id}`}>
                <h3>
                  {part.name} <span class="label">{shortTime(part.seconds)}</span>
                </h3>
                <ul class="names">
                  {[...new Set(part.items.map((item) => name(item.skill)))].map((title) => (
                    <li>{title}</li>
                  ))}
                </ul>
                <p class="small muted">{part.because}</p>
              </li>
            ))}
          </ol>
          <p class="small muted">
            If something goes wrong on the way, it comes round again before the end. If it goes
            wrong twice, the session looks at what it rests on.
          </p>
        </Part>
      )}
      <Part title="What it hears you through">
        <p>
          Now: {hearingThrough()}. The <a href={href('setup')}>Set-up check</a> shows live what the
          app hears, and lets you switch the cable or the microphone on.
        </p>
      </Part>
      <Part title="If you want it otherwise">
        <p>
          How long a session is, how much new comes in, how many easy ones start it, whether there
          is a lesson in it: all of that is yours to set, under{' '}
          <a href={href('settings/sessions')}>Sessions</a>.
        </p>
      </Part>
    </Sheet>
  );
}

function WeekSheet() {
  const model = learner();
  const weeks = weeksBack(model, today(), WEEKS);
  const days = weeks[0]!.days.filter((d) => d.practised || d.sessions > 0);
  return (
    <Sheet id="week" tone="gilt" label="This week" title="Weeks, not streaks">
      <p>
        {plural(weeks[0]!.sessions, 'session')} this week, and{' '}
        {plural(model.weeksWithThreeSessions(), 'full week')} so far. {FULL_WEEK} sessions make a
        full week, on any days.
      </p>
      <Part title={weeks.length > 1 ? 'The last weeks' : 'The week'}>
        <div class="weeks">
          {weeks.map((week, i) => (
            <div class="week-row" data-testid="week-row" data-full={week.full ? 'yes' : 'no'}>
              <span class="small">{i === 0 ? 'This week' : `From ${dateOf(week.monday)}`}</span>
              <DayBoxes week={week} letters={i === 0} />
              <span class="small">{week.full ? '✓ full' : `${week.sessions} of ${FULL_WEEK}`}</span>
            </div>
          ))}
        </div>
        <p class="small muted">✓ is a session. A dot is a day you practised outside one.</p>
      </Part>
      {days.length > 0 && (
        <Part title="Day by day">
          <ul class="plain">
            {days.map(({ day, sessions }) => {
              const done = model.days.get(day);
              return (
                <li>
                  <strong>{weekdayOf(day)}</strong>:{' '}
                  {[
                    sessions > 0 && plural(sessions, 'session'),
                    done && `${done.right} right of ${plural(done.tries, 'try', 'tries')}`,
                    done && done.fresh > 0 && `${done.fresh} new`,
                    done && done.held > 0 && `${plural(done.held, 'day')} remembered`,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  .
                </li>
              );
            })}
          </ul>
        </Part>
      )}
      <Part title="Why three, and why no chain of days">
        <p>
          What you learn settles between sessions, not in them. It has to begin to fade and then be
          called up again, and that takes days in between. So three short sessions spread over a
          week leave more behind than one long one, though the minutes are the same.
        </p>
        <p>
          A chain of unbroken days would count what you missed instead of what you know, and one bad
          day would wipe it out. Here a missed day costs nothing. The next session simply begins
          with whatever has waited longest.
        </p>
      </Part>
    </Sheet>
  );
}

function StuckSheet() {
  const model = learner();
  const areas = areaProgress(model, catalog.value);
  const rungs = ladder(model);
  const most = Math.max(1, ...rungs);
  const held = model.heldDays();
  const week = weeksBack(model, today(), 1)[0]!;
  const heldNow = week.days.reduce((sum, d) => sum + (model.days.get(d.day)?.held ?? 0), 0);
  return (
    <Sheet id="stuck" tone="sage" label="Memory" title="What has stuck">
      {areas.length === 0 ? (
        <p>Nothing yet. From your first session on, this fills in by itself.</p>
      ) : (
        <>
          <Part title="Area by area">
            <div class="gauges">
              {areas.map((row) => (
                <Gauge
                  name={AREA_LABEL[row.area]}
                  says={`${row.known} known of ${row.met} met`}
                  share={row.known / row.met}
                />
              ))}
            </div>
            <p class="small muted">
              Something counts as known once the app is {Math.round(KNOWN_THRESHOLD * 100)}% sure
              that you have it. It goes by every try so far, and by how easily a right answer could
              have been a guess. <a href={href('why/model')}>How it works that out</a>.
            </p>
          </Part>
          <Part title="How long things hold">
            <p>
              Each time something is right when it comes due, the app waits longer before it asks
              again. So everything you learn climbs this ladder. What stands near the bottom is
              still being held up by practice; what stands near the top holds by itself.
            </p>
            <ol class="rungs" data-testid="ladder">
              {RUNGS.map(({ words }, i) => ({ words, count: rungs[i]! }))
                .reverse()
                .map(({ words, count }) => (
                  <li data-count={count}>
                    <span class="small">{words}</span>
                    <span class="gauge-track" aria-hidden="true">
                      <i style={{ width: `${(count / most) * 100}%` }} />
                    </span>
                    <span class="small rung-count">{count}</span>
                  </li>
                ))}
            </ol>
            <p class="small muted">
              <a href={href('why/spacing')}>Why the waits grow</a>.
            </p>
          </Part>
        </>
      )}
      <Part title="Days remembered">
        <p>
          <strong class="big-number" data-testid="held-days">
            {held}
          </strong>{' '}
          so far{heldNow > 0 ? `, ${heldNow} of them this week` : ''}.
        </p>
        <p>
          This is the app’s score, and it counts remembering. When something is right on the first
          try of a day, you have carried it in your head since the last time it was right, and those
          days are added up. Something new counts one.
        </p>
        <p>
          So playing the same bar twenty times in a row adds nothing, and minutes add nothing. A
          note you still know after three weeks adds twenty-one.
        </p>
      </Part>
    </Sheet>
  );
}

/** The sheet at an address, or nothing where there is none. */
export function SheetAt(props: { name: string; plan: SessionPlan; onStart: () => void }) {
  switch (props.name) {
    case 'today':
      return <TodaySheet plan={props.plan} onStart={props.onStart} />;
    case 'week':
      return <WeekSheet />;
    case 'stuck':
      return <StuckSheet />;
    default:
      return null;
  }
}
