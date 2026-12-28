// What has been cut short says so with a button of its whole width, so that
// nobody goes past its end and takes it for everything.

import type { ComponentChildren } from 'preact';

export function More(props: {
  onMore: () => void;
  /** What there is more of. */
  children: ComponentChildren;
  /** Everything is shown, and a press makes it short again. */
  isLess?: boolean;
  /** All of it is shown in a window of its own. */
  isWindow?: boolean;
  isBusy?: boolean;
  testId?: string;
}) {
  return (
    <button
      type="button"
      class={`more ${props.isLess ? 'less' : props.isWindow ? 'apart' : ''}`}
      disabled={props.isBusy}
      onClick={props.onMore}
      data-testid={props.testId}
    >
      {props.children}
    </button>
  );
}
