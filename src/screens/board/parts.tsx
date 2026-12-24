// What the cards of the home page are made of.

import type { ComponentChildren } from 'preact';
import { href } from '../../app/router';
import type { Week, WeekDay } from '../../engine/progress';
import type { Tone } from '../../ui/PageTop';

/**
 * A card on the board. All of it leads to one place: its title is the link,
 * and the link is stretched over the card. Other things to press in it lie on
 * top. The arrow in its corner says without a word that it can be pressed.
 */
export function Card(props: {
  /** The card's colour. Without one it is a panel like any other, `edge` giving it a coloured side. */
  tone?: Exclude<Tone, 'gilt'>;
  edge?: 'gilt' | 'rust' | 'sage';
  size?: 'main' | 'small';
  label?: string;
  title: string;
  to: string;
  testId: string;
  /** The test's name for the link, where it is not the card's with "-link" after it. */
  linkId?: string;
  children?: ComponentChildren;
}) {
  const kind = [props.tone && `tone-${props.tone}`, props.edge && `edge-${props.edge}`, props.size];
  return (
    <section class={`board-card ${kind.filter(Boolean).join(' ')}`} data-testid={props.testId}>
      {props.label && <p class="label">{props.label}</p>}
      <h2>
        <a href={href(props.to)} data-testid={props.linkId ?? `${props.testId}-link`}>
          {props.title}
        </a>
      </h2>
      {props.children}
      <svg class="card-arrow" viewBox="0 0 24 24" aria-hidden="true">
        <path d="m9 5 7 7-7 7" />
      </svg>
    </section>
  );
}

/** A thin bar with its name at the left and what it comes to at the right. The words say it all; the bar shows it. */
export function Gauge(props: { name: string; says: string; share: number; testId?: string }) {
  const share = Math.min(1, Math.max(0, props.share));
  return (
    <div class="gauge" data-testid={props.testId} data-share={share.toFixed(3)}>
      <span>
        {props.name} <span class="gauge-says">{props.says}</span>
      </span>
      <span class="gauge-track" aria-hidden="true">
        <i style={{ width: `${(share * 100).toFixed(1)}%` }} />
      </span>
    </div>
  );
}

const noon = (day: string) => new Date(`${day}T12:00:00`);

/** "Monday". */
export function weekdayOf(day: string): string {
  return noon(day).toLocaleDateString(undefined, { weekday: 'long' });
}

/** "21 December". */
export function dateOf(day: string): string {
  return noon(day).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
}

function sayDay(d: WeekDay): string {
  const name = weekdayOf(d.day) + (d.when === 'today' ? ', today' : '');
  if (d.sessions > 0)
    return `${name}: ${d.sessions === 1 ? 'a session' : `${d.sessions} sessions`}`;
  if (d.practised) return `${name}: practised, no session`;
  return d.when === 'past' ? `${name}: nothing` : `${name}: still to come`;
}

/** Seven boxes, Monday to Sunday: a tick for a session, a dot for practice outside one. */
export function DayBoxes(props: { week: Week; letters?: boolean }) {
  return (
    <div class="day-boxes" role="img" aria-label={`${props.week.days.map(sayDay).join('. ')}.`}>
      {props.week.days.map((d) => (
        <span
          class={`day-box ${d.when}${d.sessions > 0 ? ' done' : d.practised ? ' some' : ''}`}
          title={sayDay(d)}
          data-day={d.day}
          data-done={d.sessions > 0 ? 'yes' : d.practised ? 'some' : 'no'}
        >
          {props.letters && (
            <small>{noon(d.day).toLocaleDateString(undefined, { weekday: 'narrow' })}</small>
          )}
          <i>{d.sessions > 1 ? d.sessions : d.sessions === 1 ? '✓' : d.practised ? '·' : ''}</i>
        </span>
      ))}
    </div>
  );
}
