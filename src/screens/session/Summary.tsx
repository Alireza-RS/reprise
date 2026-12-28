// What a session came to: a few lines, and the way on.

import { listed, minutesPhrase, plural, timePhrase, whenPhrase } from '../../app/format';
import { leaveOut, leftOut, nextReviewHere, type Elsewhere } from '../../app/plan';
import { href } from '../../app/router';
import { catalog, learner, now, today } from '../../app/state';
import { asKept, gapName } from '../../content/gaps';
import type { Found, Step } from '../../engine/session/sitting';
import { weekOf } from '../../engine/skills/learner';
import type { SkillDef } from '../../engine/skills/types';
import { backTo } from '../../ui/back';
import { Title } from '../../ui/Title';
import { nameOfPage } from '../registry';
import { IslandMap } from '../skills/IslandMap';
import { mountainNow } from '../skills/now';

/** One drill that was done. */
export interface Done {
  skill: string;
  correct: boolean;
  reason: Step['reason'];
  /** Whether this was the first time the skill was ever tried. */
  first: boolean;
}

/** How far a lesson was read, in steps. */
export interface Read {
  lesson: string;
  to: number;
  of: number;
}

/** The mountain of the song the session worked on, with what was touched in it. */
function OnTheWay(props: { songId: string; done: readonly Done[] }) {
  const island = mountainNow(props.songId);
  if (!island) return null;
  const skills = new Set(props.done.map((d) => d.skill));
  const touched = island.fields.filter((f) => f.skills.some((id) => skills.has(id)));
  return (
    <section class="on-the-way" data-testid="summary-song" data-touched={touched.length}>
      <h2>{island.title}</h2>
      <IslandMap island={island} touched={new Set(touched.map((f) => f.id))} />
      {touched.length > 0 && <p class="small muted">Outlined: what you worked on just now.</p>}
    </section>
  );
}

interface SummaryProps {
  done: readonly Done[];
  read: readonly Read[];
  found: readonly Found[];
  /** The song it worked on, if there was one. */
  songId: string | null;
  /** How many drills there were at the start. */
  planned: number;
  seconds: number;
  /** When it began, in ms. */
  since: number;
  /** Where somebody goes back to who came to look into one thing only. */
  look: string | null;
}

const nameOf = (gap: Parameters<typeof gapName>[0]) => gapName(gap, catalog.value);

/** The gaps that were found, and those that have held for long enough by now. */
function Gaps(props: { found: readonly Found[]; since: number }) {
  const missing = [...new Set(props.found.filter((f) => !f.isFine).map((f) => nameOf(asKept(f))))];
  const closed = learner().gaps.filter(
    (gap) => gap.closedAt !== null && gap.closedAt >= props.since,
  );
  const names = [...new Set(closed.map(nameOf))];
  return (
    <>
      {missing.length > 0 && (
        <p data-testid="summary-found">
          <strong>Found to be missing:</strong> {missing.join('; ')}. It is asked again on the next
          days, until it holds.
        </p>
      )}
      {missing.length > 0 && (
        <p class="small">
          <a href={href('why/gap')} data-testid="summary-how">
            How the app tells a gap from a slip
          </a>
        </p>
      )}
      {names.length > 0 && (
        <p data-testid="summary-closed">
          <strong>Closed:</strong> {names.join('; ')}. That was missing before, and it has held on
          two later days.
        </p>
      )}
    </>
  );
}

const NAMES: Record<Elsewhere, string> = {
  singing: 'Singing',
  listening: 'Listening',
  guitar: 'The guitar',
};

/** What somebody has left out for a while because of where they are, and the way to have it back sooner. */
function LeftOut() {
  return (
    <>
      {leftOut().map(({ what, until }) => (
        <p data-testid={`left-out-${what}`}>
          {NAMES[what]} stays out of your sessions until {timePhrase(until)}, as you asked.{' '}
          <button
            type="button"
            class="quiet small"
            onClick={() => void leaveOut(what, false)}
            data-testid={`bring-back-${what}`}
          >
            Bring it back now
          </button>
        </p>
      ))}
    </>
  );
}

function Another() {
  return (
    <main class="page" data-testid="summary">
      <Title text="Another time" />
      <p>
        Nothing was tried, so nothing has changed. The same things will be here when you come back.
      </p>
      <LeftOut />
      <a class="button primary" {...backTo('')} data-testid="summary-home">
        Home
      </a>
    </main>
  );
}

function NothingWaiting() {
  const next = nextReviewHere();
  const out = leftOut().map(({ what }) => what);
  return (
    <main class="page" data-testid="summary">
      <Title text="Nothing is waiting" />
      <p>
        {out.length > 0
          ? `Without ${listed(out)}, nothing is due right now, and there is nothing new.`
          : "Nothing is due right now, and today's new material is done."}{' '}
        {next ? `The next review falls ${whenPhrase(next, now())}.` : ''}
      </p>
      <LeftOut />
      <p>You can still play anything you like from the song list. Nothing is locked.</p>
      <div class="row">
        <a class="button primary" {...backTo('')}>
          Home
        </a>
        <a class="button" href={href('songs')}>
          {nameOfPage('songs')}
        </a>
      </div>
    </main>
  );
}

export function Summary(props: SummaryProps) {
  const { done, read, found, look } = props;
  if (!look && props.planned === 0) return <NothingWaiting />;
  if (done.length === 0 && read.length === 0 && found.length === 0) return <Another />;

  const model = learner();
  const reviews = done.filter((d) => d.reason === 'warmup' || d.reason === 'review');
  const reviewsRight = reviews.filter((d) => d.correct).length;
  const next = nextReviewHere();
  const thisWeek = model.sessionsInWeek(weekOf(today()));
  const weeks = model.weeksWithThreeSessions();
  const fresh = done
    .filter((d) => d.first)
    .map((d) => catalog.value.get(d.skill))
    .filter((d): d is SkillDef => !!d);

  return (
    <main class="page" data-testid="summary">
      <Title text={look ? 'Looked into' : 'Done for now'} />
      <p class="muted">
        {[
          minutesPhrase(props.seconds),
          ...(done.length > 0 ? [plural(done.length, 'drill')] : []),
        ].join(', ')}
        .
      </p>
      <div class="card">
        <Gaps found={found} since={props.since} />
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
        {read.map((r) => (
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
        {!look && (
          <p class="small muted" data-testid="summary-week">
            Sessions this week: {thisWeek} (three makes a full week). Full weeks so far: {weeks}.
          </p>
        )}
      </div>
      <div class="row">
        <a class="button primary" {...backTo('')} data-testid="summary-home">
          Home
        </a>
        {look ? (
          <a class="button" {...backTo(`practise/${look}`)} data-testid="summary-practise">
            Practise it
          </a>
        ) : (
          <a class="button" href={href('songs')}>
            {nameOfPage('songs')}
          </a>
        )}
        <a class="button" href={href('skills')} data-testid="summary-skills">
          {nameOfPage('skills')}
        </a>
      </div>
      {!look && props.songId && <OnTheWay songId={props.songId} done={done} />}
    </main>
  );
}
