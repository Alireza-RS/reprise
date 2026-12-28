// What lies over everything else though it is opened from the middle of a page.
// Some boxes keep in them whatever is fixed to the screen, so it cannot be drawn
// where it is asked for: it is hung at the very end of the app instead.

import { signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useLayoutEffect } from 'preact/hooks';

const hung = signal<ComponentChildren>(null);

/** The place for it. */
export const Hung = () => <>{hung.value}</>;

/** Hangs something there for as long as it is part of the page. One thing at a time. */
export function Over({ children }: { children: ComponentChildren }) {
  useLayoutEffect(() => void (hung.value = children));
  useLayoutEffect(() => () => void (hung.value = null), []);
  return null;
}
