// The way from the page of whatever can be played into to where that is done.

import type { ComponentChildren } from 'preact';
import { go } from '../../app/router';

/** The page on which somebody plays into something, and what the piece is called that plays there. `home` is the page it has itself, such as "song/x1". */
export const pageOf = (home: string): string => `freestyle/${home}`;

/** What somebody has just asked to play into: it begins as soon as its page is there. */
let asked: string | null = null;

/** Whether this has just been asked for. It is asked for once. */
export function wasAsked(home: string): boolean {
  const is = asked === home;
  if (is) asked = null;
  return is;
}

export function ToFreestyle({ home, children }: { home: string; children?: ComponentChildren }) {
  return (
    <button
      type="button"
      onClick={() => {
        asked = home;
        go(pageOf(home));
      }}
      data-testid="to-freestyle"
    >
      {children ?? 'Freestyle'}
    </button>
  );
}
