// Reads which colours a look has from the stylesheet, which is where they are
// written, and puts the learner's own on the app.

import { ADDED_NAMES, COLOUR_NAMES, dressed, type OwnColours, type Palette } from './colours';
import { HOST } from './host';
import { lookOf, type Look } from './looks';

/** What was read of each look so far. A look does not change while the app runs. */
const known = new Map<string, Palette>();
/** The boxes the app has been drawn in. Inside Obsidian its stylesheet reaches these and nothing else. */
const boxes = new Set<HTMLElement>();

/** Names a box that the app's stylesheet reaches. Returns the function that takes it back. */
export function styledBox(box: HTMLElement): () => void {
  boxes.add(box);
  return () => void boxes.delete(box);
}

/** The colours a look has of its own. Null while there is no box to read them in. */
export function paletteOf(id: string): Palette | null {
  const before = known.get(id);
  if (before) return before;
  for (const near of HOST === 'web' ? [document.body] : boxes) {
    // Any element can carry a look, so one is put there for a moment and asked.
    const probe = near.ownerDocument.createElement('i');
    probe.dataset.theme = id;
    probe.hidden = true;
    near.append(probe);
    const style = getComputedStyle(probe);
    const colours = Object.fromEntries(
      COLOUR_NAMES.map((name) => [name, style.getPropertyValue(`--${name}`).trim()]),
    );
    probe.remove();
    // (In a box that is not on the screen, or in a window that has been closed, nothing has a colour.)
    if (!colours.paper) continue;
    known.set(id, colours);
    return colours;
  }
  return null;
}

/** A look as it is seen with the learner's colours on it. Null when they have changed none of it. */
export function coloursOn(look: Look, all: OwnColours): Palette | null {
  const own = all[look.id];
  const palette = own && paletteOf(look.id);
  return palette ? dressed(palette, look.family, own) : null;
}

/** The same as a style for an element that carries the look by itself, such as a sample of it. */
export function styleWith(look: Look, all: OwnColours): Record<string, string> {
  return Object.fromEntries(
    Object.entries(coloursOn(look, all) ?? {}).map(([name, colour]) => [`--${name}`, colour]),
  );
}

/** Puts colours on an element that carries a look, over the look's own, or takes them off again. */
export function putOn(element: HTMLElement, colours: Palette | null): void {
  for (const name of [...COLOUR_NAMES, ...ADDED_NAMES]) {
    const colour = colours?.[name] ?? '';
    // (An empty one is a name taken off.)
    if (element.style.getPropertyValue(`--${name}`) !== colour)
      element.style.setProperty(`--${name}`, colour);
  }
}

/**
 * Where the colours are repeated for the moment before the practice record is
 * open, for the same reason as the look itself (LOOK_KEY in looks.ts).
 * index.html reads this key too.
 */
export const COLOURS_KEY = 'reprise.colours';

/** The colours of these looks as they are kept under COLOURS_KEY. Empty when they have only their own. */
export function coloursNote(looks: readonly Look[], all: OwnColours): string {
  const worn = looks.flatMap((look) => {
    const colours = coloursOn(look, all);
    return colours ? [[look.id, colours] as const] : [];
  });
  return worn.length > 0 ? JSON.stringify(Object.fromEntries(worn)) : '';
}

/** Puts on a look with the colours that were noted for it. */
export function wearNoted(element: HTMLElement, id: string): void {
  element.dataset.theme = lookOf(id).id;
  try {
    const noted = JSON.parse(localStorage.getItem(COLOURS_KEY) ?? '{}') as Record<string, Palette>;
    putOn(element, noted[id] ?? null);
  } catch {
    // The look's own colours will do until the record is open.
  }
}
