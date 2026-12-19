import { effect } from '@preact/signals';
import { lookOf } from './looks';
import { booted, prefs } from './state';

/**
 * Where the choice is repeated so the page can put it on before anything is
 * drawn (index.html reads this key). The practice record holds the choice
 * itself; this copy only spares a flash of the wrong colours while it loads.
 */
export const LOOK_KEY = 'reprise.theme';

function setMeta(name: string, content: string): void {
  let meta = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = name;
    document.head.append(meta);
  }
  meta.content = content;
}

/** Puts a look on the page: its colours, the browser's own bars and controls, and the quick copy. */
export function applyLook(id: unknown): void {
  const look = lookOf(id);
  const root = document.documentElement;
  if (root.dataset.theme !== look.id) root.dataset.theme = look.id;
  setMeta('color-scheme', look.scheme);
  // The colour of the browser's bar, or of the window's title bar once installed: the page's own.
  const paper = getComputedStyle(root).getPropertyValue('--paper').trim();
  if (paper) setMeta('theme-color', paper);
  try {
    if (localStorage.getItem(LOOK_KEY) !== look.id) localStorage.setItem(LOOK_KEY, look.id);
  } catch {
    // No local storage: the look is still applied once the record has loaded.
  }
}

/** Keeps the page in the look the record names, from the moment the record is open. */
export function watchLook(): void {
  effect(() => {
    if (booted.value === 'ready') applyLook(prefs.value.theme);
  });
}
