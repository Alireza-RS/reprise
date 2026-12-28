import { goBackTo, href, trail } from '../app/router';

/**
 * Where one step back leads: to the page the learner came from, which may be
 * the home page. A page that was opened by its address has none before it.
 * Then it is the page it belongs to.
 */
export const stepBack = (above = ''): string => trail.value.at(-1) ?? above;

/** What makes a link go back to a page. A click that asks for something else, such as a new tab, is left to the browser. */
export function backTo(path: string) {
  return {
    href: href(path),
    onClick(event: MouseEvent) {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      goBackTo(path);
    },
  };
}
