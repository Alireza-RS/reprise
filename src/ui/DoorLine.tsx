// One line of a card that is pressed as a whole: a door to a part of the app,
// or something that can be done with what lies on the page. It says its name,
// what is behind it, and how things stand there.

import type { ComponentChildren } from 'preact';
import { href } from '../app/router';
import { Nastaliq } from './Nastaliq';

/** What says without a word that something can be pressed, and leads on. */
export const Arrow = (props: { class: string }) => (
  <svg class={props.class} viewBox="0 0 24 24" aria-hidden="true">
    <path d="m9 5 7 7-7 7" />
  </svg>
);

export function DoorLine(props: {
  name: string;
  /** The name in Farsi, which is read first. */
  farsi?: string | undefined;
  says: ComponentChildren;
  /** How things stand there, in a few words: "3 of 8". */
  now?: string | undefined;
  /** The same as a length, from 0 to 1. */
  share?: number | undefined;
  /** The page it leads to. */
  to?: string;
  /** Or else what a press does. */
  onPress?: () => void;
  isOff?: boolean;
  isWide?: boolean | undefined;
  testId: string;
  /** What has to stand under it. */
  children?: ComponentChildren;
}) {
  const { name, farsi, says, now, to, onPress, isOff = false, isWide, testId } = props;
  const share = Math.min(1, props.share ?? 0);
  const looks = `door${farsi ? ' is-farsi' : ''}`;
  const inside = (
    <>
      {farsi ? (
        <span class="door-name">
          <span lang="fa" dir="rtl" class="nastaliq">
            <Nastaliq text={farsi} />
          </span>
          <span class="door-english">{name}</span>
        </span>
      ) : (
        <span class="door-name">{name}</span>
      )}
      {now && <span class="door-now">{now}</span>}
      <Arrow class="door-arrow" />
      <span class="door-says">{says}</span>
      {share > 0 && (
        <i class="door-share" style={{ '--share': share.toFixed(3) }} aria-hidden="true" />
      )}
    </>
  );
  return (
    <li class={isWide ? 'is-wide' : undefined}>
      {to === undefined ? (
        <button type="button" class={looks} disabled={isOff} onClick={onPress} data-testid={testId}>
          {inside}
        </button>
      ) : (
        <a class={looks} href={href(to)} data-testid={testId}>
          {inside}
        </a>
      )}
      {props.children}
    </li>
  );
}
