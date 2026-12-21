// A tiny router on the part of the address after "#". It works from any
// folder and from a file opened offline, because the server never sees it.

import { signal } from '@preact/signals';

export interface Route {
  /** First part of the path: "" for home, "song", "setup" ... */
  name: string;
  /** The remaining parts. */
  args: string[];
}

function decode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part; // a stray "%" typed into the address bar
  }
}

/** Pages that were given a new address. An old link or bookmark still arrives. */
const MOVED: Record<string, string> = { explore: 'roadmap' };

function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decode);
  const name = parts[0] ?? '';
  return { name: MOVED[name] ?? name, args: parts.slice(1) };
}

/** Shows the new address in the address bar when the page was reached by an old one. */
function showNewAddress(): void {
  const old = /^#\/?([^/]*)/.exec(location.hash)?.[1] ?? '';
  const now = MOVED[decode(old)];
  if (now) history.replaceState(null, '', location.hash.replace(/^#\/?[^/]*/, `#/${now}`));
}

showNewAddress();
export const route = signal<Route>(parse(location.hash));

window.addEventListener('hashchange', () => {
  showNewAddress();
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
