// A tiny router. On a web page it lives in the part of the address after "#":
// that works from any folder and from a file opened offline, because the
// server never sees it. Inside another program the address bar is not ours,
// so there the current screen is simply remembered.

import { signal } from '@preact/signals';
import { HOST, navigated, scrollToTop } from './host';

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

/** Reads a path such as "#/song/twinkle", "/song/twinkle" or "song/twinkle". */
export function parse(hash: string): Route {
  const parts = hash
    .replace(/^#?\/?/, '')
    .split('/')
    .filter(Boolean)
    .map(decode);
  const name = parts[0] ?? '';
  return { name: MOVED[name] ?? name, args: parts.slice(1) };
}

/** The path of a route, without the leading "#/". */
export function pathOf(r: Route): string {
  return [r.name, ...r.args].filter(Boolean).map(encodeURIComponent).join('/');
}

/** True where the address bar belongs to the app. */
const ownAddress = HOST === 'web' && typeof location !== 'undefined';

/** Shows the new address in the address bar when the page was reached by an old one. */
function showNewAddress(): void {
  const old = /^#\/?([^/]*)/.exec(location.hash)?.[1] ?? '';
  const now = MOVED[decode(old)];
  if (now) history.replaceState(null, '', location.hash.replace(/^#\/?[^/]*/, `#/${now}`));
}

if (ownAddress) showNewAddress();
export const route = signal<Route>(parse(ownAddress ? location.hash : ''));

if (ownAddress) {
  window.addEventListener('hashchange', () => {
    showNewAddress();
    route.value = parse(location.hash);
    scrollToTop();
  });
}

/**
 * Shows a screen without telling the host: used by the host itself, when its
 * own back and forward buttons bring an earlier screen back.
 */
export function show(path: string): void {
  const next = parse(path);
  if (pathOf(next) === pathOf(route.value)) return;
  route.value = next;
  scrollToTop();
}

export function go(path: string): void {
  const target = `#/${path.replace(/^\/+/, '')}`;
  if (!ownAddress) {
    const next = parse(target);
    const moved = pathOf(next) !== pathOf(route.value);
    route.value = next;
    scrollToTop();
    if (moved) navigated(pathOf(next));
    return;
  }
  if (location.hash === target) route.value = parse(target);
  else location.hash = target;
}

export function href(path: string): string {
  return `#/${path.replace(/^\/+/, '')}`;
}

/**
 * Makes the app's own links work where the address bar is not ours. A link is
 * still a real link (it can be reached with the keyboard and read by a screen
 * reader); the click is simply answered here instead of by the window.
 */
export function followLinksIn(root: HTMLElement): () => void {
  const onClick = (event: MouseEvent) => {
    if (event.defaultPrevented) return;
    const link = event.composedPath().find((node) => 'tagName' in node && node.tagName === 'A') as
      HTMLElement | undefined;
    const target = link?.getAttribute('href');
    if (!target?.startsWith('#/') && target !== '#') return;
    event.preventDefault();
    go(target.slice(1));
  };
  root.addEventListener('click', onClick);
  root.addEventListener('auxclick', onClick);
  return () => {
    root.removeEventListener('click', onClick);
    root.removeEventListener('auxclick', onClick);
  };
}
