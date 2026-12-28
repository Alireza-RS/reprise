// Whatever opens and closes under a title, on every page.

import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('every fold-out remembers whether it was open, by a name that no other has', () => {
  const pages = readdirSync('src', { recursive: true, withFileTypes: true })
    .filter(({ name }) => name.endsWith('.tsx'))
    // (On Windows the parts of a path are parted by another stroke.)
    .map((one) => `${one.parentPath}/${one.name}`.replaceAll('\\', '/'))
    .map((path) => ({ path, text: readFileSync(path, 'utf8') }));
  // The browser's own forgets it as soon as its page is left.
  const own = pages.filter(({ text }) => text.includes('<details')).map(({ path }) => path);
  expect(own).toEqual(['src/ui/Fold.tsx']);
  const names = pages.flatMap(({ text }) =>
    [...text.matchAll(/<Fold\s+name=(?:"([^"]+)"|\{`([^`$]+)\$|\{(\w+)\})/g)].map((found) =>
      found.slice(1).find(Boolean),
    ),
  );
  expect(names).toHaveLength(pages.flatMap(({ text }) => text.match(/<Fold\s/g) ?? []).length);
  expect(names.length).toBeGreaterThan(35);
  expect(new Set(names).size).toBe(names.length);
});
