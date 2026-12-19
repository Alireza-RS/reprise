// A tiny router on the part of the address after "#". It works from any
// folder and from a file opened offline, because the server never sees it.

import { signal } from '@preact/signals';

export interface Route {
  /** First part of the path: "" for home, "song", "setup" ... */
  name: string;
  /** The remaining parts. */
  args: string[];
}

function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  return { name: parts[0] ?? '', args: parts.slice(1) };
}

export const route = signal<Route>(parse(location.hash));

window.addEventListener('hashchange', () => {
  route.value = parse(location.hash);
  window.scrollTo(0, 0);
});

export function go(path: string): void {
  const target = `#/${path.replace(/^\/+/, '')}`;
  if (location.hash === target) route.value = parse(target);
  else location.hash = target;
}

export function href(path: string): string {
  return `#/${path.replace(/^\/+/, '')}`;
}
