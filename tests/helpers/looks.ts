import { readFileSync } from 'node:fs';
import { COLOUR_NAMES, type Palette } from '../../src/app/colours';

// The looks are plain CSS. The tests read that CSS and measure it.

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
export const looksCss = [
  'base',
  'board',
  'songs',
  'voice',
  'skills',
  'taste',
  'ear',
  'chords',
  'charts',
  'recording',
  'guitar',
  'freestyle',
  'hands',
  'farsi',
  'works',
  'menu',
]
  .map((name) => read(`../../src/styles/${name}.css`))
  .join('\n');

type Values = Record<string, string>;

/**
 * Every named value of every look in a stylesheet. A look's values are spread
 * over more than one block (its colours in a block of its own, its type and
 * shape in a block shared with its family), so blocks are gathered by the
 * looks they name.
 */
export function readLooks(css: string): Map<string, Values> {
  const out = new Map<string, Values>();
  const block = /(?:^|\n)((?:\[data-theme='[a-z]+'\],?\s*)+)\{([^{}]*)\}/g;
  for (const match of css.matchAll(block)) {
    const ids = [...match[1]!.matchAll(/\[data-theme='([a-z]+)'\]/g)].map((m) => m[1]!);
    for (const line of match[2]!.replace(/\/\*[\s\S]*?\*\//g, '').split(/;(?![^(]*\))/)) {
      const colon = line.indexOf(':');
      if (colon < 0) continue;
      const name = line.slice(0, colon).trim();
      const value = line.slice(colon + 1).trim();
      for (const id of ids) {
        const values = out.get(id) ?? {};
        if (name in values) throw new Error(`${id} sets ${name} twice`);
        values[name] = value;
        out.set(id, values);
      }
    }
  }
  return out;
}

export const looks = readLooks(looksCss);

/** A colour of a look, following "var(--other)" to the colour it stands for. */
export function colourOf(id: string, name: string, seen: string[] = []): string {
  const value = looks.get(id)?.[`--${name}`];
  if (value === undefined) throw new Error(`${id} has no --${name}`);
  const ref = /^var\(--([a-z-]+)\)$/.exec(value);
  if (!ref) return value;
  if (seen.includes(name)) throw new Error(`${id}: --${name} refers to itself`);
  return colourOf(id, ref[1]!, [...seen, name]);
}

/** The colours of a look, as the app reads them from its page. */
export const paletteOf = (id: string): Palette =>
  Object.fromEntries(COLOUR_NAMES.map((name) => [name, colourOf(id, name)]));
