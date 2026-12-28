// Everything that the app scrolls by itself goes through here, so that it is
// known whose doing it was when something moves: the app's, or the reader's.

import { appRoot, pageBox, viewWindow } from './host';

/** How far down the app is scrolled. */
export const scrolledTo = (): number => pageBox().scrollTop;

// ---- whose doing it is --------------------------------------------------------------------

export interface Place {
  top: number;
  left: number;
}
/** Where the app has sent a box, and how far it has come. */
interface Way {
  at: Place;
  to: Place;
  /** Where it had been sent before that, and may go on to for another moment. */
  before?: Place;
  /** When it has got there for certain. */
  until: number;
}
const ways = new Map<Element, Way>();
/** So long a box may take, in ms. */
const LONGEST = 2000;
/** Places are rounded to the points of the screen. */
const NEAR = 2;

export const placeOf = ({ scrollTop, scrollLeft }: Element): Place => ({
  top: scrollTop,
  left: scrollLeft,
});
const isBetween = (x: number, a: number, b: number) =>
  x >= Math.min(a, b) - NEAR && x <= Math.max(a, b) + NEAR;
export const isSamePlace = (a: Place, b: Place): boolean =>
  isBetween(a.top, b.top, b.top) && isBetween(a.left, b.left, b.left);

/** Whether a box that has just moved is still on the way that the app sent it. */
export function isOnItsWay(box: Element): boolean {
  const way = ways.get(box);
  if (!way) return false;
  const now = placeOf(box);
  const isTowards = (to: Place) =>
    isBetween(now.top, way.at.top, to.top) && isBetween(now.left, way.at.left, to.left);
  const isOn =
    performance.now() < way.until &&
    (isTowards(way.to) || (way.before !== undefined && isTowards(way.before)));
  way.at = now;
  if (!isOn || isSamePlace(now, way.to)) ways.delete(box);
  return isOn;
}

/** Where a box is going to be, once it has come to rest. */
const goingTo = (box: Element): Place => {
  const way = ways.get(box);
  return way && performance.now() < way.until ? way.to : placeOf(box);
};
/** How far everything in a box is still going to move up. */
export const stillToGo = (box: Element): number => goingTo(box).top - box.scrollTop;

const fixed = new Map<Element, number>();
/**
 * Where something becomes longer or shorter, a browser moves the page by itself, so that what it takes to be
 * looked at stays in its place. That is not always the right thing, and here it is told to leave it. Returns how
 * to end that.
 */
export function moveOnlyByApp(box: Element): () => void {
  const { style } = box as HTMLElement;
  const count = (by: number) => {
    const left = (fixed.get(box) ?? 0) + by;
    fixed.set(box, left);
    if (left > 0) style.setProperty('overflow-anchor', 'none');
    else style.removeProperty('overflow-anchor');
  };
  count(1);
  return () => count(-1);
}

/**
 * Holds the page where it is while something lies over it, whoever turns a wheel or presses a key. It does not become
 * wider for that where it has a scroll bar. Returns how to let it go.
 */
export function holdPage(): () => void {
  const page = pageBox() as HTMLElement;
  const isWindow = page === document.scrollingElement;
  const wide = isWindow ? viewWindow().innerWidth : page.offsetWidth;
  const { style } = page;
  if (wide > page.clientWidth) style.setProperty('scrollbar-gutter', 'stable');
  style.setProperty('overflow-y', 'hidden');
  return () => {
    style.removeProperty('scrollbar-gutter');
    style.removeProperty('overflow-y');
  };
}

export const isCalm = () =>
  appRoot().dataset.calm === 'yes' ||
  viewWindow().matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Sends a box to another place. It glides there, unless it is to be there at once, or the reader wants it calm. */
export function moveTo(box: Element, place: Partial<Place>, isAtOnce = false): void {
  const from = placeOf(box);
  const { top = from.top, left = from.left } = place;
  const to = { top: Math.max(0, Math.min(box.scrollHeight - box.clientHeight, top)), left };
  const last = ways.get(box);
  if (isSamePlace(from, to) && !last) return;
  const before = last && performance.now() < last.until ? { before: last.to } : {};
  ways.set(box, { at: from, to, ...before, until: performance.now() + LONGEST });
  box.scrollTo({ ...to, behavior: isAtOnce || isCalm() ? 'instant' : 'smooth' });
}

// ---- what is seen ---------------------------------------------------------------------------

/**
 * From where to where a box shows what is in it. What scrolls the page, or a sheet that lies over
 * it, has the bar with what plays held over its foot.
 */
export function viewOf(box: Element): { top: number; bottom: number } {
  const isWindow = box === document.scrollingElement;
  const { top, bottom } = isWindow
    ? { top: 0, bottom: viewWindow().innerHeight }
    : box.getBoundingClientRect();
  const bar = box.querySelector('.now-playing')?.getBoundingClientRect();
  return { top, bottom: Math.min(bottom, bar?.top ?? bottom) };
}

// ---- the pages ------------------------------------------------------------------------------

/** Ends what is still being done to put a screen where it is to be seen from, if anything is. */
let settled = () => {};

/** What a learner does who does not want to be taken anywhere any more. */
const TAKES_OVER = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/**
 * Shows a screen again as far down as it was when it was left. What is on it
 * may take a moment to be drawn, so this goes on until the screen is long
 * enough, or the learner does something.
 */
export function scrollBackTo(top: number): void {
  settled();
  const view = viewWindow();
  const latest = performance.now() + 1000;
  let frame = 0;
  let steady = 0;
  const end = () => {
    view.cancelAnimationFrame(frame);
    for (const sign of TAKES_OVER) view.removeEventListener(sign, end);
  };
  const step = () => {
    steady = Math.abs(scrolledTo() - top) < 1 ? steady + 1 : 0;
    if (steady === 0) moveTo(pageBox(), { top }, true);
    if (steady > 5 || performance.now() > latest) end();
    else frame = view.requestAnimationFrame(step);
  };
  for (const sign of TAKES_OVER) view.addEventListener(sign, end, { passive: true });
  frame = view.requestAnimationFrame(step);
  settled = end;
}

/** Shows the top of a screen that has just been opened. */
export function scrollToTop(): void {
  settled();
  const view = viewWindow();
  const top = () => moveTo(pageBox(), { top: 0 }, true);
  top();
  // A smooth scroll that was still under way on the screen before may have one more step to make.
  const frame = view.requestAnimationFrame(top);
  settled = () => view.cancelAnimationFrame(frame);
}

/** How far the screen would have to move for something on it to begin near the top edge. */
function fromTheTop(element: HTMLElement): number {
  return element.getBoundingClientRect().top - viewOf(pageBox()).top - 12;
}

function scrollOnBy(by: number): void {
  settled();
  moveTo(pageBox(), { top: pageBox().scrollTop + by });
}

/** Scrolls so that something which has just appeared on a screen begins near its top. */
export function bringToTop(element: HTMLElement): void {
  scrollOnBy(fromTheTop(element));
}

/**
 * Scrolls something into the room above a dock that is held at the bottom of
 * the screen, if the dock hides any of it or its beginning is out of sight.
 * Never so far that the dock itself would move: a finger may be on it.
 */
export function showAbove(element: HTMLElement, dock: HTMLElement): void {
  const held = dock.getBoundingClientRect();
  dock.style.position = 'static';
  const room = dock.getBoundingClientRect().bottom - held.bottom;
  dock.style.position = '';
  const wanted = fromTheTop(element);
  const seen = wanted >= -12 && element.getBoundingClientRect().bottom <= held.top;
  if (!seen && room > 0) scrollOnBy(Math.min(wanted, room));
}

/** Scrolls just as far as it takes for something to come out from behind a bar that is held at the foot of the screen. */
export function uncover(element: HTMLElement, bar: HTMLElement): void {
  const behind = element.getBoundingClientRect().bottom - bar.getBoundingClientRect().top;
  if (behind > 0) scrollOnBy(behind + 8);
}

/**
 * Scrolls so that everything from the top of one thing to the foot of another
 * can be seen, or as much of it as there is room for from its beginning on.
 */
export function showWhole(first: HTMLElement, last = first): void {
  const view = viewOf(pageBox());
  // Its own place on the page, even where it is held at the top of the screen.
  first.style.position = 'static';
  const above = first.getBoundingClientRect().top - view.top;
  first.style.position = '';
  const below = last.getBoundingClientRect().bottom - view.bottom;
  if (above < 0) scrollOnBy(above);
  else if (below > 0) scrollOnBy(Math.min(above, below));
}
