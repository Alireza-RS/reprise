// The app runs in two places: as a web page of its own, and as a tab inside
// Obsidian. The handful of things that differ between the two are gathered
// here, so that the rest of the app never has to ask where it is.
//
// A web page owns its whole window: the address bar, the <html> element, the
// scrolling, every key that is pressed. A tab inside another program owns
// only the box it was given, and shares the keyboard with everything around it.

import type { RoomyFolder } from '../store/move';

declare const __HOST__: string | undefined;

/** Where this build runs. It is decided when the files are built, not while they run. */
export const HOST: 'web' | 'obsidian' =
  typeof __HOST__ === 'string' && __HOST__ === 'obsidian' ? 'obsidian' : 'web';

/** A choice of where the app opens, for a host that has more than one place for it. */
export type OpensIn = 'tab' | 'window';

/** Where the practice record is kept, for a host that has folders of its own to keep it in. */
export interface RecordPlace {
  /** The folder in use. Its name changes when the learner renames or moves it. */
  readonly folder: RoomyFolder;
  /** The folders there are, by their paths. */
  all(): string[];
  /** A folder by its path, whether it is there yet or not. */
  at(path: string): RoomyFolder;
  /** What a typed path comes to, and why it cannot be used, if it cannot. */
  check(typed: string): { path: string; problem: string | null };
  /** Names the folder that is in use from now on. */
  use(path: string): Promise<void>;
  /** Folders the record was in before. A device that has not heard of the change may still write there. */
  former(): Promise<RoomyFolder[]>;
  /** Every folder that holds a record, the one written last first. */
  withRecord(): RoomyFolder[];
  /** Whether any of these records has something in it. Only a look, which nothing else of the host's holds up. */
  hasRecord(): Promise<boolean>;
}

interface Setup {
  /** The element the app is drawn in. It carries the look. Null on a web page: the page itself. */
  root: HTMLElement | null;
  /** The name of the practice record's database on this device, where it is not the usual one. */
  database: string | undefined;
  /** Where the host keeps the record without being asked. Null on a web page, where the learner has to give it a folder first. */
  place: RecordPlace | null;
  /** The address the microphone's listening code is loaded from. */
  captureWorklet: () => string;
  /** Called when the app has moved to another screen, with the pages gone through on the way there. */
  onNavigate: ((path: string, trail: readonly string[]) => void) | null;
  /** Does what the host's own back button does, if that leads to this screen. False where it does not. */
  goBack: (path: string) => boolean;
  /** Whether the app is the thing the learner is working in, and so may answer the computer's keys. */
  hasTheKeys: () => boolean;
  /** Whether what surrounds the app is dark. */
  isDark: () => boolean;
  /**
   * Puts a text file where the learner can find it. Resolves to the place, in
   * words. Null on a web page, where the browser saves it as a download.
   */
  saveText: ((name: string, text: string) => Promise<string>) | null;
  /** Where the app opens, and how to change that. Null where there is only one place. */
  opening: { get: () => OpensIn; set: (value: OpensIn) => Promise<void> } | null;
  /** Fetches an address of another site. Rejects when no answer is to be had. */
  fetch: (url: string, sent?: Sent) => Promise<Answer>;
  /**
   * The piano's recordings, as the file they lie in (see borrowed/piano).
   * `mayAsk` says whether another site may be asked for it where it is not at
   * hand. Rejects where it cannot be had.
   */
  piano: (mayAsk: boolean) => Promise<ArrayBuffer>;
  /**
   * The recordings of another instrument, as the file they lie in (see
   * borrowed/instruments). Fetched when a piece first needs them. Rejects
   * where they cannot be had.
   */
  instrument: (name: string, mayAsk: boolean) => Promise<ArrayBuffer>;
  /** All of those files at once. Null where nothing can be kept. */
  sounds: Sounds | null;
  /** The page that shows a film of YouTube in a frame, from so many seconds on. */
  film: (name: string, from: number) => string;
}

/** A file of recordings, by the name that the app has for it. */
export interface SoundFile {
  name: string;
  bytes: number;
}

/** The files of recordings that this version of the app plays with. */
export interface Sounds {
  all: readonly SoundFile[];
  /** Those of them that are not here yet, or only as an older version of the app had them. */
  missing: () => Promise<readonly SoundFile[]>;
  /** Fetches one of them to stay here. Rejects where it cannot be had, or not be kept. */
  keep: (name: string) => Promise<void>;
}

/** What goes to another site along with a question, beside its address. */
export interface Sent {
  headers?: Readonly<Record<string, string>>;
  /** Something to hand over there. It is sent as JSON. */
  json?: unknown;
  /** The same, sent as a filled-in form would be. */
  form?: Readonly<Record<string, string>>;
}

/** The same as a request over the web. */
export function asRequest({ headers = {}, json, form }: Sent) {
  if (json === undefined && form === undefined) return { method: 'GET', headers: { ...headers } };
  const type = form ? 'application/x-www-form-urlencoded' : 'application/json';
  return {
    method: 'POST',
    headers: { ...headers, 'Content-Type': type },
    body: form ? new URLSearchParams(form).toString() : JSON.stringify(json),
  };
}

interface Answer {
  status: number;
  data: ArrayBuffer;
}

const setup: Setup = {
  root: null,
  database: undefined,
  place: null,
  captureWorklet: () => new URL('./worklets/capture.js', document.baseURI).href,
  onNavigate: null,
  goBack: (path) => {
    // (The router notes with every step which page came before it.)
    if ((history.state as { from?: unknown } | null)?.from !== path) return false;
    history.back();
    return true;
  },
  hasTheKeys: () => true,
  isDark: () => window.matchMedia('(prefers-color-scheme: dark)').matches,
  saveText: null,
  opening: null,
  // The address of this page is nobody else's business.
  fetch: async (url, sent = {}) => {
    const answer = await fetch(url, {
      ...asRequest(sent),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    return { status: answer.status, data: await answer.arrayBuffer() };
  },
  // Each host says where it keeps them: the file itself is no part of the code they share.
  piano: () => Promise.reject(new Error('No piano')),
  instrument: () => Promise.reject(new Error('No instruments')),
  sounds: null,
  // (The press on the page that opens the frame is the press that starts the film.)
  film: (name, from) =>
    `https://www.youtube-nocookie.com/embed/${name}?start=${from}&autoplay=1&rel=0&playsinline=1`,
};

/** Tells the app about the place it runs in. Called by the host before the app starts. */
export function configureHost(next: Partial<Setup>): void {
  Object.assign(setup, next);
}

/** The file of the piano's recordings. */
export const pianoFile = (mayAsk: boolean): Promise<ArrayBuffer> => setup.piano(mayAsk);

/** The file of another instrument's recordings. */
export const instrumentFile = (name: string, mayAsk: boolean): Promise<ArrayBuffer> =>
  setup.instrument(name, mayAsk);

/** All files of recordings, and what of them is here. Null where nothing can be kept. */
export const allSounds = (): Sounds | null => setup.sounds;

/** The page that shows a film of YouTube in a frame, from so many seconds on. */
export const filmPage = (name: string, from: number): string => setup.film(name, from);

/** The element that carries the look and does the scrolling: the app's own box, or the whole page. */
export function appRoot(): HTMLElement {
  return setup.root ?? document.documentElement;
}

/**
 * The window the app is shown in. Obsidian can move a tab into a window of
 * its own; the app's code goes on running in the first window, which may then
 * be hidden behind the second one, and a hidden window draws no frames.
 */
export function viewWindow(): Window {
  return setup.root?.ownerDocument.defaultView ?? window;
}

/** How far down the app is scrolled. */
export function scrolledTo(): number {
  return setup.root ? setup.root.scrollTop : window.scrollY;
}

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
    if (steady === 0) (setup.root ?? view).scrollTo(0, top);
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
  const top = () => (setup.root ?? view).scrollTo(0, 0);
  top();
  // A smooth scroll that was still under way on the screen before may have one more step to make.
  const frame = view.requestAnimationFrame(top);
  settled = () => view.cancelAnimationFrame(frame);
}

/** How far the screen would have to move for something on it to begin near the top edge. */
function fromTheTop(element: HTMLElement): number {
  const edge = setup.root ? setup.root.getBoundingClientRect().top : 0;
  return element.getBoundingClientRect().top - edge - 12;
}

function scrollOnBy(top: number): void {
  settled();
  const view = viewWindow();
  const calm =
    appRoot().dataset.calm === 'yes' || view.matchMedia('(prefers-reduced-motion: reduce)').matches;
  (setup.root ?? view).scrollBy({ top, behavior: calm ? 'auto' : 'smooth' });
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

/** From where to where the app is seen, without the bar that is held over its foot while something plays. */
function seen(): { top: number; bottom: number } {
  const view = setup.root?.getBoundingClientRect() ?? { top: 0, bottom: viewWindow().innerHeight };
  const bar = appRoot().querySelector('.now-playing')?.getBoundingClientRect();
  return { top: view.top, bottom: Math.min(view.bottom, bar?.top ?? view.bottom) };
}

/**
 * Takes the page along from the note that sounded to the one that sounds now, as long as the reader
 * is with the music too. Whoever has scrolled away from it is left where they are.
 */
export function goAlong(before: Element, mark: Element): void {
  const { top, bottom } = seen();
  const [last, at] = [before.getBoundingClientRect(), mark.getBoundingClientRect()];
  if (last.bottom < top || last.top > bottom) return;
  const room = bottom - top;
  if (at.top < top || at.bottom > bottom - room / 6) scrollOnBy(at.top - top - room / 4);
}

/**
 * Scrolls so that everything from the top of one thing to the foot of another
 * can be seen, or as much of it as there is room for from its beginning on.
 */
export function showWhole(first: HTMLElement, last = first): void {
  const view = seen();
  // Its own place on the page, even where it is held at the top of the screen.
  first.style.position = 'static';
  const above = first.getBoundingClientRect().top - view.top;
  first.style.position = '';
  const below = last.getBoundingClientRect().bottom - view.bottom;
  if (above < 0) scrollOnBy(above);
  else if (below > 0) scrollOnBy(Math.min(above, below));
}

export function databaseName(): string | undefined {
  return setup.database;
}

export function recordPlace(): RecordPlace | null {
  return setup.place;
}

/** Whether what surrounds the app is dark: the program it runs in, or the device. */
export function darkAround(): boolean {
  return setup.isDark();
}

export function captureWorkletUrl(): string {
  return setup.captureWorklet();
}

export function navigated(path: string, trail: readonly string[]): void {
  setup.onNavigate?.(path, trail);
}

export function goBack(path: string): boolean {
  return setup.goBack(path);
}

export function opening(): Setup['opening'] {
  return setup.opening;
}

/** Why another site gave nothing. */
export class NoAnswer extends Error {
  override readonly name = 'NoAnswer';
  constructor(
    /**
     * `offline`: this device has no connection. `missing`: the site has no
     * such page. `refused`: the site could not be reached, or it does not let
     * web pages read its files, which to a web page looks the same.
     */
    readonly why: 'offline' | 'missing' | 'refused',
    /** The number it answered with, if it answered at all. */
    readonly status?: number,
  ) {
    super(`No answer: ${why}`);
  }
}

/** How long another site may take to answer, in milliseconds. */
const PATIENCE = 20_000;

/** Asks another site for something. Nothing is sent along but the address itself, unless `sent` says so. */
export async function askFor(url: string, patience = PATIENCE, sent?: Sent): Promise<Uint8Array> {
  let timer = 0;
  const tooLong = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => reject(new NoAnswer('refused')), patience);
  });
  try {
    const { status, data } = await Promise.race([setup.fetch(url, sent), tooLong]);
    if (status === 404 || status === 410) throw new NoAnswer('missing', status);
    if (status < 200 || status > 299) throw new NoAnswer('refused', status);
    return new Uint8Array(data);
  } catch (error) {
    if (error instanceof NoAnswer) throw error;
    throw new NoAnswer(navigator.onLine === false ? 'offline' : 'refused');
  } finally {
    window.clearTimeout(timer);
  }
}

export function hostSaveText(): Setup['saveText'] {
  return setup.saveText;
}

/**
 * When an event happened, in milliseconds on the clock the rest of the app
 * uses (performance.now). Every window has such a clock, and each starts at
 * zero when its window opens. An event from a second window carries that
 * window's time, so it is moved over to this one's.
 */
export function momentOf(event: Event): number {
  if (!event.timeStamp) return performance.now();
  const theirs = (event as Partial<UIEvent>).view?.performance.timeOrigin;
  return event.timeStamp + (theirs === undefined ? 0 : theirs - performance.timeOrigin);
}

/** True when the key was pressed in a place where the learner types text or picks from a list. */
function intoAField(event: KeyboardEvent): boolean {
  // Seen from outside, everything in the app's own box looks like one element;
  // the path names the element the key was really pressed in.
  const target = event.composedPath()[0];
  if (!target || !('tagName' in target)) return false;
  const element = target as HTMLElement;
  return /^(INPUT|TEXTAREA|SELECT)$/.test(element.tagName) || element.isContentEditable;
}

type KeyHandler = (event: KeyboardEvent) => void;
/** Who hears the plain keys, and who the ones pressed together with Ctrl or Cmd. */
const keyHandlers = new Map<KeyHandler, 'plain' | 'with Ctrl'>();
let listeningOn: Window | null = null;

function relayKey(event: KeyboardEvent): void {
  // Obsidian hands its first window a copy of every key pressed in its other ones, such as the
  // one with its settings. A copy says nothing of where the key went, so it is never an answer.
  if (event.view && event.view !== listeningOn) return;
  if (event.altKey || intoAField(event) || !setup.hasTheKeys()) return;
  const kind = event.ctrlKey || event.metaKey ? 'with Ctrl' : 'plain';
  for (const [handler, wanted] of [...keyHandlers]) if (wanted === kind) handler(event);
}

/** Moves the listening to the window the app is shown in now, or ends it when nothing listens. */
export function followKeys(): void {
  const wanted = keyHandlers.size > 0 ? viewWindow() : null;
  if (wanted === listeningOn) return;
  listeningOn?.removeEventListener('keydown', relayKey);
  wanted?.addEventListener('keydown', relayKey);
  listeningOn = wanted;
}

/**
 * Hears the computer's keys while a drill wants them: plain keys only, or
 * only those pressed together with Ctrl or Cmd. Never one that is being typed
 * into a field or into another part of the program the app runs in. Returns
 * the function that stops it.
 */
export function listenToKeys(
  handler: KeyHandler,
  kind: 'plain' | 'with Ctrl' = 'plain',
): () => void {
  keyHandlers.set(handler, kind);
  followKeys();
  return () => {
    keyHandlers.delete(handler);
    followKeys();
  };
}
