import { effect } from '@preact/signals';
import { appRoot, HOST } from './host';
import { LOOK_KEY, lookOf } from './looks';
import { booted, prefs } from './state';

/** The key an earlier version used. Its looks were a different set, so the value is not carried over. */
const OLD_LOOK_KEY = 'reprise.theme';

function setMeta(name: string, content: string): void {
  let meta = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = name;
    document.head.append(meta);
  }
  meta.content = content;
}

/** Puts a look on the app: its colours and type, the browser's own bars and controls, and the quick copy. */
export function applyLook(id: unknown): void {
  const look = lookOf(id);
  const root = appRoot();
  if (root.dataset.theme !== look.id) root.dataset.theme = look.id;
  if (HOST === 'obsidian') {
    // The window belongs to Obsidian: only the scroll bars and menus inside the app's box follow the look.
    root.style.colorScheme = look.scheme;
  } else {
    setMeta('color-scheme', look.scheme);
    // The colour of the browser's bar, or of the window's title bar once installed: the page's own.
    const paper = getComputedStyle(root).getPropertyValue('--paper').trim();
    if (paper) setMeta('theme-color', paper);
  }
  try {
    if (localStorage.getItem(LOOK_KEY) !== look.id) localStorage.setItem(LOOK_KEY, look.id);
    localStorage.removeItem(OLD_LOOK_KEY);
  } catch {
    // No local storage: the look is still applied once the record has loaded.
  }
}

/** The look worn last time, for the moment before the practice record is open. */
export function lastLook(): string {
  try {
    return lookOf(localStorage.getItem(LOOK_KEY)).id;
  } catch {
    return lookOf(null).id;
  }
}

/** Keeps the app in the look the record names, from the moment the record is open. Returns the function that stops it. */
export function watchLook(): () => void {
  return effect(() => {
    if (booted.value === 'ready') applyLook(prefs.value.look);
  });
}
