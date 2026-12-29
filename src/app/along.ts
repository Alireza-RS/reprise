// The page goes along with the music: the notes that sound are kept in sight,
// in the box that they are drawn in and on the page. Whoever scrolls takes
// over: what they have moved is not moved by the app any more, until they ask
// to be brought back to the music, or something else begins to play.

import { signal } from '@preact/signals';
import { appRoot, pageBox, viewWindow } from './host';
import {
  isCalm,
  isOnItsWay,
  isSamePlace,
  moveOnlyByApp,
  moveTo,
  placeOf,
  stillToGo,
  viewOf,
  type Place,
} from './scroll';

/** The drawing of a piece that plays: its box, and the note in it that has sounded last. */
interface Picture {
  box: HTMLElement;
  last: () => Element | null;
}
const pictures = new Set<Picture>();

const sheetOf = (box: Element): Element | null => box.closest('.sheet-over');
/** What a picture is scrolled away with: the sheet it is on, or the page. */
const around = (box: Element): Element => sheetOf(box) ?? pageBox();
/** Whether a sheet lies over it: the same piece may light up on the page below. */
const isCovered = (box: Element): boolean =>
  ![...appRoot().querySelectorAll('.sheet-over')].every((sheet) => sheet.contains(box));

/** The boxes that the reader has moved. They stay where they are. */
const taken = signal<ReadonlySet<Element>>(new Set());
/** Whether the reader has gone to look at something else than what sounds, on the page or on a sheet that lies over it. */
export const isAway = (onSheet: boolean): boolean =>
  [...taken.value].some((box) => (sheetOf(box) !== null) === onSheet);
export const isTaken = (box: Element | null): boolean => !!box && taken.value.has(box);
/** The reader has moved a box, or turned the pages in it. */
export function take(box: Element): void {
  if (!taken.peek().has(box)) taken.value = new Set([...taken.peek(), box]);
}
/** From now on everything goes along again. */
export function goAlong(): void {
  hand = 0;
  if (taken.peek().size > 0) taken.value = new Set();
}

// ---- whose doing it is that something moves -------------------------------------------------

/** Until when a box that moves is moved by the reader's hand, and what that hand is on. (Of a key nobody can say it.) */
let hand = 0;
let handOn: readonly EventTarget[] | null = null;
/** So long a box goes on moving after a wheel was turned, or a key pressed, in ms. */
const GOES_ON = 400;
const byHand = (event?: Event) => {
  hand = performance.now() + GOES_ON;
  handOn = event?.composedPath() ?? null;
};
const isByHand = (box: Element) =>
  performance.now() < hand && (handOn === null || handOn.includes(box));
/** Until when a finger is taken to be on the screen. (Where what it was put on has gone since, nobody tells when it is lifted.) */
let touched = 0;
const RESTS = 1500;
const byFinger = () => void (touched = performance.now() + RESTS);

const SCROLLS: ReadonlySet<string> = new Set([
  'ArrowUp',
  'ArrowDown',
  'PageUp',
  'PageDown',
  'Home',
  'End',
]);
/** Where a key does something else: where something is typed in, and on the stage, where it moves a player. */
const USES_KEYS = 'input, select, textarea, [contenteditable], .stage-picture';
/** Whether a key moves a box up or down. (The space bar does not: it halts what plays.) */
export const isToScroll = (event: KeyboardEvent): boolean => {
  const at = event.composedPath()[0] as Partial<Element> | undefined;
  return SCROLLS.has(event.key) && !at?.closest?.(USES_KEYS);
};

const signs = {
  wheel: (event: WheelEvent) => {
    if (!event.ctrlKey) byHand(event);
  },
  keydown: (event: KeyboardEvent) => {
    if (isToScroll(event)) byHand();
  },
  touchstart: byFinger,
  touchmove: (event: TouchEvent) => {
    byFinger();
    byHand(event);
  },
  touchend: ({ touches }: TouchEvent) => {
    if (touches.length === 0) touched = 0;
  },
  scroll: ({ target }: Event) => {
    const box = (target as Node).nodeType === Node.DOCUMENT_NODE ? pageBox() : (target as Element);
    if ([...pictures].some((one) => one.box === box || around(one.box) === box)) look(box);
  },
};

interface Rest extends Place {
  long: number;
  high: number;
}
/** Where a box was when it was looked at last, and how much it held. */
const rested = new WeakMap<Element, Rest>();
const restOf = (box: Element): Rest => ({
  ...placeOf(box),
  long: box.scrollHeight,
  high: box.clientHeight,
});

/**
 * Looks whether a box was moved, and by whom. A wheel, a finger and a key are known. A scroll bar
 * tells nobody that it is held: but a box that was not sent anywhere and has moved was moved by the
 * reader too, unless what it holds has become longer or shorter meanwhile.
 */
function look(box: Element): void {
  const before = rested.get(box);
  const now = restOf(box);
  rested.set(box, now);
  const isHand = isByHand(box);
  if (!isHand && isOnItsWay(box)) return;
  if (!before || isSamePlace(before, now)) return;
  if (isHand || (before.long === now.long && before.high === now.high)) take(box);
}

/** Ends the looking out for signs. */
let stopLooking = () => {};
function lookOut(box: Element): void {
  const view = box.ownerDocument.defaultView ?? viewWindow();
  // Nobody outside the frame that a box is in is told that it scrolls, and in Obsidian the app is in a frame of its own.
  const frame = box.getRootNode();
  const all = Object.entries(signs).map(
    ([sign, on]) => [sign === 'scroll' ? frame : view, sign, on as EventListener] as const,
  );
  for (const [where, sign, on] of all)
    where.addEventListener(sign, on, { capture: true, passive: true });
  stopLooking = () => {
    for (const [where, sign, on] of all) where.removeEventListener(sign, on, true);
  };
}

/** Takes the page along with a picture for as long as its piece plays. Returns how to end it. */
export function keepAlong(picture: Picture): () => void {
  for (const box of [picture.box, around(picture.box)]) rested.set(box, restOf(box));
  if (pictures.size === 0) {
    hand = 0;
    touched = 0;
    lookOut(picture.box);
  }
  pictures.add(picture);
  const letMove = moveOnlyByApp(around(picture.box));
  // (Whoever begins it is shown the notes before the first of them sounds.)
  keepSeen(picture.box, picture.box);
  return () => {
    letMove();
    pictures.delete(picture);
    if (pictures.size === 0) stopLooking();
    const left = [...pictures].flatMap(({ box }) => [box, around(box)]);
    const still = [...taken.peek()].filter((box) => left.includes(box));
    if (still.length < taken.peek().size) taken.value = new Set(still);
  };
}

// ---- keeping it in sight --------------------------------------------------------------------

interface Span {
  top: number;
  bottom: number;
}
const spanOf = (thing: Element, up = 0): Span => {
  const { top, bottom } = thing.getBoundingClientRect();
  return { top: top - up, bottom: bottom - up };
};
const highOf = ({ top, bottom }: Span) => bottom - top;

/** Between something and the edge that it is brought to, in pixels. */
const AIR = 12;
/** So much is left free over a picture where there is room: whose notes they are stands there. */
const OVER = 48;
/** Farther than so many times what is seen, a box does not glide. */
const FAR = 1.5;

/** A picture and, where there is one, the button right under it that shows more of it. */
function wholeOf(box: Element, up: number): Span {
  const { top, bottom } = spanOf(box, up);
  const button = box.nextElementSibling;
  return { top, bottom: button?.matches('.more, .mores') ? spanOf(button, up).bottom : bottom };
}

/** The line of music that a note stands in. */
const lineOf = (mark: Element): Element => mark.closest('.abcjs-staff-wrapper') ?? mark;

/** How far something has to move up for a line to be the topmost that is seen: what comes next stands under it. */
const wayToLine = (line: Span, view: Span): number =>
  line.top - view.top - Math.min(AIR, Math.max(0, highOf(view) - highOf(line)) / 2);

/** The same for a whole picture, or as much of it as there is room for from its beginning on. */
function wayToWhole(whole: Span, view: Span): number {
  const spare = highOf(view) - highOf(whole);
  const above = whole.top - view.top - Math.max(0, Math.min(OVER, spare));
  if (whole.top < view.top - 1) return above;
  if (spare > 0) return Math.max(0, Math.min(above, whole.bottom - view.bottom + AIR));
  return above > highOf(view) / 5 ? above : 0;
}

function send(box: Element, by: number, room: number): void {
  if (Math.abs(by) < 1) return;
  moveTo(box, { top: box.scrollTop + stillToGo(box) + by }, Math.abs(by) > FAR * room);
}

/** Whether there is more in a box than it shows. (Whether a wheel can move it or not: the app can.) */
export const canScroll = (box: Element) => box.scrollHeight > box.clientHeight + 1;

/** How near to the edges a note may come in a picture that is wider than its box, in pixels. */
const BESIDE = 48;

/**
 * For a picture in which a bar is wider than its box. Every line is seen from its beginning for as long as that
 * can be, most of them as a whole, and further on more of what comes than of what has been.
 */
function keepBeside(box: Element, mark: Element): void {
  if (box.scrollWidth <= box.clientWidth) return;
  const seen = box.getBoundingClientRect();
  const at = mark.getBoundingClientRect();
  const staff = lineOf(mark).querySelector('.abcjs-staff') ?? mark;
  /** How far from the beginning of the picture something stands. */
  const from = (x: number) => x - seen.left + box.scrollLeft;
  const last = seen.width - Math.min(BESIDE, seen.width / 4);
  const isWhole = from(staff.getBoundingClientRect().right) <= seen.width + 1;
  const isSeen = at.left >= seen.left && at.right <= seen.left + last;
  const left =
    isWhole || from(at.right) <= last
      ? 0
      : isSeen
        ? box.scrollLeft
        : from(at.left) - seen.width / 5;
  if (left !== box.scrollLeft) moveTo(box, { left }, true);
}

/** Brings a note into sight in the box that its picture is scrolled in. */
export function keepInBox(box: Element, mark: Element): void {
  keepBeside(box, mark);
  const [line, seen] = [spanOf(lineOf(mark), stillToGo(box)), spanOf(box)];
  if (canScroll(box)) send(box, wayToLine(line, seen), highOf(seen));
}

/** How long a line takes to become the first, in ms, and the boxes in which one is on its way there. */
const RISES = 280;
const rising = new WeakSet<Element>();

/** Where a note stands in its box: how far down its line begins. */
export const depthOf = (box: Element, note: Element): number =>
  spanOf(lineOf(note)).top - spanOf(box).top;

/** Lets a picture that has been drawn anew, with fewer lines above the one that sounds, rise to its place from so far below. */
export function rise(box: Element, by: number): void {
  const drawn = box.firstElementChild;
  if (isCalm() || by < 1 || by > box.clientHeight || !drawn?.animate) return;
  rising.add(box);
  const end = () => void rising.delete(box);
  const from = { transform: `translateY(${by}px)` };
  const way = drawn.animate([from, { transform: 'none' }], { duration: RISES, easing: 'ease-out' });
  way.finished.then(end, end);
}

/** Keeps in sight what sounds, as far as the reader has left that to the app. */
export function keepSeen(box: HTMLElement, mark: Element): void {
  if (isCovered(box) || rising.has(box)) return;
  const page = around(box);
  look(box);
  look(page);
  const view = viewOf(page);
  // (What a finger is on does not run away from under it. And a page may be hidden behind another tab.)
  if (isTaken(box) || performance.now() < touched || highOf(view) < OVER) return;
  const line = lineOf(mark);
  const isInBox = canScroll(box);
  if (!isTaken(page)) {
    const up = stillToGo(page);
    const whole = wholeOf(box, up);
    const isWhole = isInBox || highOf(whole) <= highOf(view) - AIR;
    const by = isWhole ? wayToWhole(whole, view) : wayToLine(spanOf(line, up), view);
    send(page, by, highOf(view));
  }
  if (mark !== box) keepBeside(box, mark);
  if (mark === box || !isInBox) return;
  // Of the box itself perhaps only a part is seen, once the page has come to rest.
  const up = stillToGo(page);
  const whole = spanOf(box, up);
  const part = {
    top: Math.max(whole.top, view.top),
    bottom: Math.min(whole.bottom, view.bottom),
  };
  const at = spanOf(line, up + stillToGo(box));
  const seen = highOf(part) < highOf(at) ? whole : part;
  send(box, wayToLine(at, seen), highOf(seen));
}

/** Brings the reader back to where the music is. From there on what is seen goes along with it again. */
export function backToMusic(): void {
  hand = 0;
  taken.value = new Set([...taken.peek()].filter(isCovered));
  for (const { box, last } of pictures) {
    const mark = last();
    keepSeen(box, mark?.isConnected ? mark : box);
  }
}
