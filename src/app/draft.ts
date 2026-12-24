// The settings while they are being moved: a slider that is being dragged has
// a value which is shown everywhere on the page, and kept only once it is let go.
// The app itself wears a colour that is being chosen from the same moment.

import { computed, signal } from '@preact/signals';
import type { Prefs } from './prefs';
import { usable } from './settings';
import { prefs, savePrefs } from './state';

const draft = signal<Partial<Prefs>>({});

/** Every setting, with what is being moved at the value it is being moved to. */
export const shown = computed<Prefs>(() => usable({ ...prefs.value, ...draft.value }));

/** The part of an example that the setting under the pointer bears on. */
export const pointed = signal<string | null>(null);

/** Shows a value without keeping it yet. */
export function preview(patch: Partial<Prefs>): void {
  draft.value = { ...draft.value, ...patch };
}

/** Forgets what was shown and not kept, when the page it was moved on is left. */
export function letGo(): void {
  draft.value = {};
}

/** Keeps a value. */
export async function choose(patch: Partial<Prefs>): Promise<void> {
  // First, so that nothing on the page jumps back while it is being saved.
  const saving = savePrefs(patch);
  draft.value = {};
  await saving;
}
