// How the app is dressed: its look, light or dark, the size of its type, the
// grain of its paper, and whether anything on it moves. The choices are in the
// settings; this puts them on the page and keeps them there.

import { computed, effect, signal } from '@preact/signals';
import { luminance } from './colours';
import { shown } from './draft';
import { appRoot, darkAround, HOST } from './host';
import { LOOK_KEY, lookFromNote, lookNote, lookToWear, type Look } from './looks';
import { COLOURS_KEY, coloursNote, coloursOn, putOn, wearNoted } from './paint';
import type { Prefs } from './prefs';
import { booted, prefs, savePrefs } from './state';

/** The key an earlier version used. Its looks were a different set, so the value is not carried over. */
const OLD_LOOK_KEY = 'reprise.theme';
/** The type size everything else is measured by, as page.css and box.css have it, in pixels. */
const TYPE_SIZE = 17;

/** Whether what surrounds the app is dark: Obsidian, or the device itself. */
const dark = signal(false);

export const isDarkAround = computed(() => dark.value);

/** Looks again whether it is light or dark around the app. */
export function lookAround(): void {
  dark.value = darkAround();
}

/** Whether the app itself is dark now. */
export const isDark = computed(() => lookToWear(prefs.value, dark.value).scheme === 'dark');

/**
 * Turns the app from light to dark, or back. When that makes it the same as
 * what is around it, it goes on following that instead of holding still.
 */
export function flipScheme(): Promise<void> {
  const wanted = isDark.value ? 'light' : 'dark';
  return savePrefs({ scheme: wanted === (dark.value ? 'dark' : 'light') ? 'follow' : wanted });
}

function setMeta(name: string, content: string): void {
  let meta = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = name;
    document.head.append(meta);
  }
  meta.content = content;
}

/** Puts a look on the app: its colours and type, and the browser's own bars and controls. */
function wear(look: Look, own: Prefs['colours']): void {
  const root = appRoot();
  if (root.dataset.theme !== look.id) root.dataset.theme = look.id;
  const colours = coloursOn(look, own);
  putOn(root, colours);
  // Scroll bars and menus are light or dark as the page is, and its owner may have turned that round.
  const scheme = colours ? (luminance(colours.paper!) < 0.2 ? 'dark' : 'light') : look.scheme;
  root.style.colorScheme = scheme;
  // The window belongs to Obsidian: only what is inside the app's box follows the look.
  if (HOST === 'obsidian') return;
  setMeta('color-scheme', scheme);
  // The colour of the browser's bar, or of the window's title bar once installed: the page's own.
  const paper = getComputedStyle(root).getPropertyValue('--paper').trim();
  if (paper) setMeta('theme-color', paper);
}

/** Notes something for the next start. An empty note is taken away. */
function note(key: string, text: string): void {
  if ((localStorage.getItem(key) ?? '') === text) return;
  if (text) localStorage.setItem(key, text);
  else localStorage.removeItem(key);
}

/** Repeats the choice of the look outside the record, for the moment at the next start in which that is not open yet. */
function noteLook(p: Prefs): void {
  try {
    note(LOOK_KEY, lookNote(p));
    note(COLOURS_KEY, coloursNote([lookToWear(p, false), lookToWear(p, true)], p.colours));
    localStorage.removeItem(OLD_LOOK_KEY);
  } catch {
    // No local storage: the look is still put on once the record has loaded.
  }
}

function dress(p: Prefs): void {
  const root = appRoot();
  root.dataset.grain = p.grain ? 'yes' : 'no';
  root.dataset.calm = p.calm ? 'yes' : 'no';
  const size = p.textSize === 100 ? '' : `${(TYPE_SIZE * p.textSize) / 100}px`;
  if (HOST === 'obsidian') root.style.setProperty('--rem', size);
  else root.style.fontSize = size;
  // A colour that is being chosen is worn from the first moment, and kept once it has been chosen.
  wear(lookToWear(p, dark.value), shown.value.colours);
}

/** Dresses a box for the moment before the practice record is open: by the choice made last time. */
export function wearLastLook(box: HTMLElement): void {
  let last: string | null = null;
  try {
    last = localStorage.getItem(LOOK_KEY);
  } catch {
    // The starting looks will do.
  }
  wearNoted(box, lookFromNote(last, darkAround()).id);
}

/**
 * Keeps the app dressed as the record says, from the moment the record is
 * open. Where only the settings are on the screen, and not the app, nothing is
 * dressed: what they come to is noted for the next start. Returns the function
 * that stops it.
 */
export function watchLook(appIsHere = true): () => void {
  lookAround();
  const query = HOST === 'web' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  query?.addEventListener('change', lookAround);
  const stop = effect(() => {
    if (booted.value !== 'ready') return;
    if (appIsHere) dress(prefs.value);
    noteLook(prefs.value);
  });
  return () => {
    query?.removeEventListener('change', lookAround);
    stop();
  };
}
