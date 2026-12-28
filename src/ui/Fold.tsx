// A part of a page that is folded away behind its title. It stays as somebody
// left it for as long as the app is open: whoever goes on to another page and
// comes back finds open what they had open.

import type { ComponentChildren, JSX } from 'preact';
import { useState } from 'preact/hooks';

/** How parts of pages were left, by name. */
const left = new Map<string, unknown>();

/** A state that is still there when its page is come back to. No other part of the app may have its name. */
export function useLeft<T>(name: string, first: T): [now: T, leave: (next: T) => void] {
  const [, drawAgain] = useState(0);
  return [
    left.has(name) ? (left.get(name) as T) : first,
    (next) => {
      left.set(name, next);
      drawAgain((times) => times + 1);
    },
  ];
}

/** Forgets how a part was left: it has done its work, and is the next time as if it were new. */
export const forgetLeft = (name: string): void => void left.delete(name);

type Details = Omit<JSX.IntrinsicElements['details'], 'name' | 'open' | 'children'>;

export function Fold({
  name,
  open = false,
  onLeft,
  children,
  ...rest
}: Details & {
  /**
   * What it is remembered by. Where each song or each lesson has one, its name says of which it is. A
   * help that is the same everywhere has one name everywhere, and opened once it is open everywhere.
   */
  name: string;
  /** Whether it is open as long as nobody has opened or closed it. */
  open?: boolean;
  /** Is told how somebody left it, where that is to be remembered for longer. */
  onLeft?: (isOpen: boolean) => void;
  /** Its title in a `summary`, and what is under it. What takes long to draw can ask whether it is seen. */
  children: ComponentChildren | ((isOpen: boolean) => ComponentChildren);
}) {
  const [isOpen, leave] = useLeft(name, open);
  return (
    <details
      {...rest}
      open={isOpen}
      onToggle={({ currentTarget }) => {
        // (The browser says so too when the app itself has opened or closed it. That was nobody's choice.)
        if (currentTarget.open === isOpen) return;
        leave(currentTarget.open);
        onLeft?.(currentTarget.open);
      }}
    >
      {typeof children === 'function' ? children(isOpen) : children}
    </details>
  );
}
