// Writes the texts of all lessons down as one file, src/content/lessons/texts.json,
// a lesson to a line:
//
//   npm run lessons
//
// The plugin reads them from that file (build/parts.ts), and a device that got
// the plugin without it fetches it from this repository. The web page is built
// from the lessons themselves. tests/parts.test.ts sees to it that both say the same.

import { writeFileSync } from 'node:fs';
import './as-ts.mjs';

const { TEXTS } = await import('../src/content/lessons/all.ts');
const listed = (lessons: readonly unknown[]) =>
  `[\n${lessons.map((lesson) => JSON.stringify(lesson)).join(',\n')}\n]`;
writeFileSync(
  new URL('../src/content/lessons/texts.json', import.meta.url),
  `{\n"inEnglish": ${listed(TEXTS.inEnglish)},\n"inFarsi": ${listed(TEXTS.inFarsi)}\n}\n`,
);
