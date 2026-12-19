// Cuts a few bars out of a tune for practice, keeping whole printed lines so
// the bars keep their surroundings (and their words, when there are any).
// Notes outside the bars are still shown; the caller dims them.

import type { Score, ScoreNote } from './score';

export interface Excerpt {
  abc: string;
  /** Maps a note's place in the full text to its place in the excerpt, or null when its line was left out. */
  charAt(startChar: number): number | null;
  /** The notes of the chosen bars, all voices. */
  notes: ScoreNote[];
}

interface Line {
  start: number;
  end: number; // exclusive, without the line break
  text: string;
}

function splitLines(abc: string): Line[] {
  const lines: Line[] = [];
  let start = 0;
  for (const text of abc.split('\n')) {
    lines.push({ start, end: start + text.length, text });
    start += text.length + 1;
  }
  return lines;
}

const FIELD = /^[A-Za-z]:/;
const WORDS = /^[wW]:/;

/** The lines of a tune that hold bars `fromBar` to `toBar`, with the header. */
export function excerpt(score: Score, fromBar: number, toBar: number): Excerpt {
  const lines = splitLines(score.abc);
  const notes = score.notes.filter((n) => n.bar >= fromBar && n.bar <= toBar);
  // Everything up to and including the key line is the header.
  let headerEnd = lines.findIndex((l) => /^K:/.test(l.text));
  if (headerEnd < 0) headerEnd = 0;
  const keep = new Set<number>();
  // The title and composer are left out: the practice screen already says what this is.
  for (let i = 0; i <= headerEnd; i += 1) if (!/^[TC]:/.test(lines[i]!.text)) keep.add(i);
  for (let i = headerEnd + 1; i < lines.length; i += 1) {
    const line = lines[i]!;
    const isField = FIELD.test(line.text);
    if (isField && !WORDS.test(line.text)) {
      keep.add(i); // voice definitions, key or metre changes between lines
      continue;
    }
    if (isField) continue; // words are kept with their music line below
    const holdsChunk = notes.some((n) => n.startChar >= line.start && n.startChar < line.end);
    if (!holdsChunk) continue;
    keep.add(i);
    for (let j = i + 1; j < lines.length && WORDS.test(lines[j]!.text); j += 1) keep.add(j);
  }
  const offsets = new Map<number, number>();
  const out: string[] = [];
  let position = 0;
  lines.forEach((line, i) => {
    if (!keep.has(i)) return;
    offsets.set(i, position - line.start);
    out.push(line.text);
    position += line.text.length + 1;
  });
  return {
    abc: `${out.join('\n')}\n`,
    notes,
    charAt(startChar) {
      const index = lines.findIndex((l) => startChar >= l.start && startChar < l.end);
      const delta = offsets.get(index);
      return delta === undefined ? null : startChar + delta;
    },
  };
}

/** The whole tune without its title and composer lines, for a screen that already names it. */
export function wholeTune(score: Score): Excerpt {
  const bars = score.bars.map((b) => b.number);
  return excerpt(score, Math.min(...bars), Math.max(...bars));
}
