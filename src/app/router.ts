// A tiny router. On a web page it lives in the part of the address after "#":
// that works from any folder and from a file opened offline, because the
// server never sees it. Inside another program the address bar is not ours,
// so there the current screen is simply remembered.

import { batch, signal } from '@preact/signals';
import { goBack, HOST, navigated } from './host';
import { scrollBackTo, scrolledTo, scrollToTop } from './scroll';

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

/** Pages that were given a new address, or whose place another one has taken. An old link or bookmark still arrives. */
const MOVED: readonly [old: RegExp, now: string][] = [
  // A page that listed all parts of the app, up to version 1.24. The home page does that now, and so does the menu.
  [/^(explore|roadmap)\b.*/, ''],
  // Verses and beats had pages of their own, up to version 1.13. They are among the songs now.
  [/^flow\/on\/(?=.)/, 'song/flow-'],
  [/^flow\/over\/(?=.)/, 'beat/'],
  [/^beats\/(?=.)/, 'beat/own-'],
  [/^flow\b.*/, 'songs'],
];

/** The path as it is written today. */
function moved(path: string): string {
  const [old, now] = MOVED.find(([one]) => one.test(path)) ?? [];
  return old ? path.replace(old, now!) : path;
}

const bare = (hash: string): string => hash.replace(/^#?\/?/, '');

/** Reads a path such as "#/song/twinkle", "/song/twinkle" or "song/twinkle". */
export function parse(hash: string): Route {
  const parts = moved(bare(hash)).split('/').filter(Boolean).map(decode);
  return { name: parts[0] ?? '', args: parts.slice(1) };
}

/** Pages that open over the home page, which stays where it is beneath them. */
export const OVER_HOME: readonly string[] = ['today', 'week', 'stuck'];

const atHome = (r: Route) => r.name === '' || OVER_HOME.includes(r.name);

/**
 * Pages that stay as they are when the rest of their address changes. It names
 * something on the page: what is open over it, or what is looked at.
 */
export const STAYS: readonly string[] = ['skills', 'chords', 'line'];

/** Whether two addresses lead to the same page, with something else on it. */
const isSamePage = (a: Route, b: Route) =>
  (atHome(a) && atHome(b)) || (a.name === b.name && STAYS.includes(a.name));

/** Screens that are over once they have been left. Going back does not lead into them. */
const LEFT_BEHIND: readonly string[] = ['session'];

/** Pages whose address tells what is asked on them. Another question there is not another page. */
const CHANGES_IN_PLACE: readonly string[] = ['add', 'chords', 'line'];

/**
 * Where a song is written or changed, each with the page that shows what has come of it. Once it is done and
 * leads there, going back does not lead into them, nor to the search that led there. (What a search itself has
 * found is gone back to: the next find may be the better one.)
 */
const UNTIL_DONE: ReadonlyMap<string, string> = new Map([
  ['write', 'song'],
  ['draft', 'song'],
  ['edit', 'song'],
  ['sheet', 'chart'],
]);
const isDoneWith = (page: string) => {
  const { name } = parse(page);
  return name === 'add' || UNTIL_DONE.has(name);
};

/**
 * The pages gone through on the way to the one that is shown, from the home
 * page (whose path is empty) on. The last of them is one step back. There are
 * none on the home page itself, or when the app was opened at another page by
 * its address. The trail is kept with every step of the window's history, or
 * of the tab's inside Obsidian, so that the back and forward buttons there
 * find it again.
 */
export const trail = signal<readonly string[]>([]);

/** How many pages of the way are remembered. */
const LONGEST_TRAIL = 50;

/**
 * The trail to a page that is gone on to from another one. A page may be on it
 * more than once: whoever goes from one lesson to a second and from there to
 * the first again came from the second, and that is where one step back leads.
 */
export function trailTo(next: string, here: string, before: readonly string[]): readonly string[] {
  if (next === '') return [];
  const { name } = parse(here);
  // One search after another is one page, whatever was looked for. So is one pattern of chords after another.
  if (CHANGES_IN_PLACE.includes(name) && parse(next).name === name) return before;
  const isOver = LEFT_BEHIND.some((page) => here === page || here.startsWith(`${page}/`));
  let way = isOver ? before : [...before, here];
  if (parse(next).name === UNTIL_DONE.get(name))
    way = way.slice(0, way.findLastIndex((page) => !isDoneWith(page)) + 1);
  // After a session, at the page it was begun from: one step back is what lay before that page.
  return (way.at(-1) === next ? way.slice(0, -1) : way).slice(-LONGEST_TRAIL);
}

/** The trail that was kept with a step of the history. Null when none was: then the step is a new one. */
function asTrail(kept: unknown): readonly string[] | null {
  return Array.isArray(kept) && kept.every((page) => typeof page === 'string') ? kept : null;
}

/** How far down each page was when it was left. */
const leftAt = new Map<string, number>();

/**
 * Shows a route: from its top when it is gone on to, and where it was left
 * when it is gone back to. The page stays where it is when something is only
 * opened or closed over it.
 */
function arrive(next: Route, way: readonly string[], isBack: boolean): void {
  const stays = isSamePage(route.value, next);
  if (!stays) leftAt.set(pathOf(route.value), scrolledTo());
  batch(() => {
    trail.value = way;
    route.value = next;
  });
  if (stays) return;
  if (isBack) scrollBackTo(leftAt.get(pathOf(next)) ?? 0);
  else scrollToTop();
}

/** Arrives at a page by a step that has just been made, or by one that was made before and has its trail with it. */
function arriveBy(next: Route, kept: readonly string[] | null): void {
  arrive(next, kept ?? trailTo(pathOf(next), pathOf(route.value), trail.value), kept !== null);
}

/** The path of a route, without the leading "#/". */
export function pathOf(r: Route): string {
  return [r.name, ...r.args].filter(Boolean).map(encodeURIComponent).join('/');
}

/** True where the address bar belongs to the app. */
const ownAddress = HOST === 'web' && typeof location !== 'undefined';

/** Shows the new address in the address bar when the page was reached by an old one. */
function showNewAddress(): void {
  const old = bare(location.hash);
  const now = moved(old);
  if (now !== old) history.replaceState(history.state, '', href(now));
}

if (ownAddress) showNewAddress();
export const route = signal<Route>(parse(ownAddress ? location.hash : ''));

/** The trail kept with the step of the window's history that is shown now. */
const keptHere = () => asTrail((history.state as { trail?: unknown } | null)?.trail);

/** Keeps the trail with that step, and the page of the step before it, which host.ts asks for. */
const keepHere = (from: string | null) => history.replaceState({ from, trail: trail.value }, '');

if (ownAddress) {
  // Loaded again, the page still knows how it was come to.
  const before = keptHere();
  if (before) trail.value = before;
  else keepHere(null);
  window.addEventListener('hashchange', () => {
    showNewAddress();
    const from = pathOf(route.value);
    const kept = keptHere();
    arriveBy(parse(location.hash), kept);
    if (!kept) keepHere(from);
  });
}

/**
 * Shows a screen without telling the host: used by the host itself, when its
 * own back and forward buttons bring an earlier screen back, with the trail it
 * was given to keep, or when it opens the app at a screen. Returns the trail.
 */
export function show(path: string, kept?: unknown): readonly string[] {
  const next = parse(path);
  const found = asTrail(kept);
  if (pathOf(next) !== pathOf(route.value)) arriveBy(next, found);
  else if (found) trail.value = found;
  return trail.value;
}

/** Makes a new step in the history of the window or the tab. */
function step(path: string, arriveAt: (next: Route) => void): void {
  const next = parse(path);
  const from = pathOf(route.value);
  if (pathOf(next) === from) {
    // Already there: only what is on the page may begin again.
    route.value = next;
    return;
  }
  if (ownAddress) history.pushState(null, '', href(pathOf(next)));
  arriveAt(next);
  if (ownAddress) keepHere(from);
  else navigated(pathOf(next), trail.value);
}

export function go(path: string): void {
  step(path, (next) => arriveBy(next, null));
}

/**
 * Goes back to a page. Where that is the step before this one, the step is
 * taken back instead of a new one made: the window's own back button then
 * leads on from there, and not into the page that was just left. The home
 * page, when it is further back than that, is shown from its top, where the
 * thing to press is.
 */
export function goBackTo(path: string): void {
  if (goBack(path)) return;
  const at = trail.value.lastIndexOf(path);
  // The page that is left is not one of those gone through, wherever this leads.
  const way = path === '' ? [] : at < 0 ? trail.value : trail.value.slice(0, at);
  step(path, (next) => arrive(next, way, path !== ''));
}

/** The same, but the page is shown from its top: something new stands there. */
export function goBackToTop(path: string): void {
  leftAt.delete(path);
  goBackTo(path);
}

export function href(path: string): string {
  return `#/${path.replace(/^\/+/, '')}`;
}

/**
 * Makes the app's own links work where the address bar is not ours. A link is
 * still a real link (it can be reached with the keyboard and read by a screen
 * reader); the click is simply answered here instead of by the window, by
 * going to its screen unless something else is asked for.
 */
export function followLinksIn(root: HTMLElement, follow: (path: string) => void = go): () => void {
  const onClick = (event: MouseEvent) => {
    if (event.defaultPrevented) return;
    // A link inside a drawing calls itself "a" with a small letter, and one on the page "A".
    const link = event
      .composedPath()
      .find((node) => /^a$/i.test((node as Partial<Element>).tagName ?? '')) as Element | undefined;
    const target = link?.getAttribute('href');
    if (!target?.startsWith('#/') && target !== '#') return;
    event.preventDefault();
    follow(target.replace(/^#\/?/, ''));
  };
  root.addEventListener('click', onClick);
  root.addEventListener('auxclick', onClick);
  return () => {
    root.removeEventListener('click', onClick);
    root.removeEventListener('auxclick', onClick);
  };
}
