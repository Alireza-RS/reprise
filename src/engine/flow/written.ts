// A flow as rhythm notation.
//
// Only where a syllable begins is known, not how long it is held, and in rap
// that hardly matters. So each beat is written by itself: a syllable lasts
// until the next one, or until the beat is over, and a rest stands where a
// beat begins without one. That way the four beats of a bar can always be
// seen, however far off them the syllables fall.

import type { Cut } from './snap';
import { BEATS, syllablesOf, type Bars } from './flow';

/** Lengths in quarters of a beat, as the notation writes them where a whole beat is 1. */
const LENGTH: Record<number, string> = { 1: '/4', 2: '/2', 3: '3/4', 4: '' };

/** One beat, by which of its slots have a syllable. */
export function beatAbc(isOn: readonly boolean[]): string {
  const cut = isOn.length;
  const starts = isOn.flatMap((on, i) => (on ? [i] : []));
  if (starts.length === 0) return 'z';
  // A single syllable on the beat fills it, however the beat is cut.
  if (starts.length === 1 && starts[0] === 0) return 'B';
  const pieces = [...(starts[0] === 0 ? [] : [0]), ...starts].map((from, i, all) => ({
    sign: isOn[from] ? 'B' : 'z',
    long: (all[i + 1] ?? cut) - from,
  }));
  if (cut === 4) return pieces.map(({ sign, long }) => `${sign}${LENGTH[long]}`).join('');
  // Three in the time of two: the bracket says how many notes stand under the 3.
  const notes = pieces.map(({ sign, long }) => `${sign}${long === 1 ? '/2' : ''}`).join('');
  return `(3:2:${pieces.length}${notes}`;
}

/** The beats of a flow in groups of so many, one string for each group, without the bar lines between them. */
function beatsAbc({ syllables, bars, cut }: Bars, many: number): string[] {
  const on = new Set(syllables.map(({ slot }) => slot));
  return Array.from({ length: (bars * BEATS) / many }, (_, group) => {
    const beats = Array.from({ length: many }, (_, beat) =>
      Array.from({ length: cut }, (_, i) => on.has((group * many + beat) * cut + i)),
    );
    return beats.some((beat) => beat.includes(true)) ? beats.map(beatAbc).join(' ') : `z${many}`;
  });
}

/** The bars of a flow, one string for each, without their bar lines. */
export const barsAbc = (flow: Bars): string[] => beatsAbc(flow, BEATS);

/** The rhythm of a flow as a pattern that can be laid out in time and tapped. */
export const patternOf = (flow: Bars): string => `${barsAbc(flow).join(' | ')} |`;

/** What stands under a note may not be taken for a sign of the notation. */
const plain = (word: string) => word.replace(/[\\_*~|%\-\s"]+/g, '');

/** The words under one bar: a syllable for each note, and a star where there is none for it. */
function under(words: readonly string[]): string {
  return words
    .map((word) => {
      const bare = plain(word);
      // A hyphen ties a syllable to the next one, and stands between them.
      return bare === '' ? '*' : `${bare}${word.endsWith('-') ? '-' : ' '}`;
    })
    .join('');
}

/** Bars on a line: two, one, or half of one, which then goes on in the next line without a bar line between. */
export type PerLine = 2 | 1 | 0.5;

/** What a page of notes is wide enough for, in pixels: a bar full of words is twice as wide as one without. */
export function perLine(width: number, hasWords: boolean): PerLine {
  if (!hasWords && width >= 700) return 2;
  return width >= (hasWords ? 620 : 340) ? 1 : 0.5;
}

/** The whole of it as a page, with the words under the notes. */
export function flowAbc(flow: Bars & { words?: string }, bars: PerLine = 2): string {
  const words = syllablesOf(flow.words ?? '');
  /** So many beats stand together, and so many of these groups on a line. */
  const many = Math.min(1, bars) * BEATS;
  const inLine = Math.max(1, bars);
  const groups = beatsAbc(flow, many);
  const lines: string[] = [];
  for (let from = 0; from < groups.length; from += inLine) {
    const signs = groups.slice(from, from + inLine).map((beats, i) => {
      const isLast = from + i === groups.length - 1;
      return ((from + i + 1) * many) % BEATS ? beats : `${beats} |${isLast ? ']' : ''}`;
    });
    lines.push(signs.join(' '));
    const here = flow.syllables.flatMap(({ slot }, i) => {
      const group = Math.floor(slot / (flow.cut * many));
      return group >= from && group < from + inLine ? [words[i] ?? ''] : [];
    });
    if (words.length > 0 && here.length > 0) lines.push(`w: ${under(here)}`);
  }
  // The last line is as wide as the others, or the words under it would run into each other.
  return `X:1\n%%stretchlast 1\n%%vocalfont "Times New Roman" 11 bold\nM:4/4\nL:1/4\nK:C\n${lines.join('\n')}\n`;
}

/** How a slot of the bar is counted: "1", "1 e", "1 and", "1 a". With three slots to a beat: "1", "1, second third", "1, last third". */
export function slotName(slot: number, cut: Cut): string {
  const beat = Math.floor(slot / cut) + 1;
  const part = slot % cut;
  if (part === 0) return `${beat}`;
  return cut === 4
    ? `${beat} ${['', 'e', 'and', 'a'][part]}`
    : `${beat}, ${part === 1 ? 'second' : 'last'} third`;
}
