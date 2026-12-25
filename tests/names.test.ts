import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Windows takes "Words" and "words" for the same name. An import of "./Words"
// then finds words.ts, and the app cannot be built there.

const ROOT = join(import.meta.dirname, '..');
const LOOKED_IN = ['src', 'tests', 'e2e', 'e2e-obsidian', 'scripts', 'build', 'borrowed', 'public'];

/** Files of a folder and all below it that another one beside them could be taken for. */
function mixedUp(folder: string): string[] {
  const entries = readdirSync(join(ROOT, folder), { withFileTypes: true });
  const names = entries.map(({ name }) => name);
  const plain = (name: string) => name.toLowerCase().replace(/\.(d\.ts|[a-z0-9]+)$/, '');
  const isCode = (name: string) => /\.[cm]?[jt]sx?$/.test(name);
  const twins = names.filter((one) =>
    names.some(
      (other) =>
        one !== other &&
        (one.toLowerCase() === other.toLowerCase() ||
          (isCode(one) && isCode(other) && one.split('.')[0] !== other.split('.')[0]
            ? plain(one) === plain(other)
            : false)),
    ),
  );
  return [
    ...twins.map((name) => `${folder}/${name}`),
    ...entries.filter((e) => e.isDirectory()).flatMap(({ name }) => mixedUp(`${folder}/${name}`)),
  ];
}

describe('the names of the files', () => {
  it('differ by more than capitals', () => {
    expect(LOOKED_IN.flatMap(mixedUp)).toEqual([]);
  });
});
