// Verses that are spoken over a beat. Up to version 1.13 they had a place of
// their own in the app and in the record, as "flows": where the syllables of a
// verse fall in its bars. They are songs now like all others, with words under
// their notes. What the record holds of them stays as it is, and is read here.

import type { Score } from '../score/score';
import type { SongRecord } from '../songs/library';

/** Into how many places a beat is cut: sixteenths, or threes. */
type Cut = 4 | 3;
const BEATS = 4;

/** What is read of a flow. (The record holds more: how it was tapped, and how well it was tapped back.) */
export interface Flow {
  title: string;
  artist: string;
  /** The words as they were typed: a space or a hyphen after each syllable. */
  words: string;
  bpm: number;
  cut: Cut;
  bars: number;
  /** In order, and never two on one slot. A slot is counted from the beginning of the first bar. */
  syllables: readonly { slot: number; stress?: true; rhyme?: string }[];
  /** When it was tapped, in milliseconds. */
  made: number;
  beat?: string;
  beatBar?: number;
}

/** The words cut into syllables, as they were typed. A hyphen stays with the syllable before it. */
export const syllablesOf = (words: string): string[] =>
  words
    .replace(/[\u2010-\u2015]/g, '-')
    .split(/\s+/)
    .flatMap((word) => word.split(/(?<=-)(?=[^-])/))
    .filter((part) => /[\p{L}\p{N}]/u.test(part));

/** Lengths in quarters of a beat, as the notation writes them where a whole beat is 1. */
const LENGTH: Record<number, string> = { 1: '/4', 2: '/2', 3: '3/4', 4: '' };

/**
 * One beat, by which of its places have a syllable. Only where a syllable
 * begins is known, not how long it is held, and in rap that hardly matters. So
 * each beat is written by itself: a syllable lasts until the next one, or until
 * the beat is over, and a rest stands where a beat begins without one. That way
 * the four beats of a bar can always be seen.
 */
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

/** A rhythm has all its notes on the middle line of the staff, and this key of the piano is there. */
const RHYTHM = 71;

/** What stands under a note may not be taken for a sign of the notation. */
const plain = (word: string) => word.replace(/[\\_*~|%\-\s"]+/g, '');

/** A syllable on its slot. A hyphen at its end ties it to the next one. */
interface Placed {
  slot: number;
  word: string;
}

/**
 * The lines of a page: so many beats on each, and under them their words. Only where a bar is over a bar line
 * stands, and the final one only where the verse does not go on.
 */
function linesOf(
  placed: readonly Placed[],
  cut: Cut,
  bars: number,
  { many, goesOn = false }: { many: 2 | 4; goesOn?: boolean },
): string {
  const on = new Set(placed.map(({ slot }) => slot));
  const hasWords = placed.some(({ word }) => plain(word) !== '');
  return Array.from({ length: (bars * BEATS) / many }, (_, line) => {
    const beats = Array.from({ length: many }, (_, beat) =>
      beatAbc(Array.from({ length: cut }, (_, i) => on.has((line * many + beat) * cut + i))),
    );
    const isOver = ((line + 1) * many) % BEATS === 0;
    const isLast = !goesOn && (line + 1) * many === bars * BEATS;
    const notes = `${beats.join(' ')}${isOver ? ` |${isLast ? ']' : ''}` : ''}`;
    const its = placed.filter(({ slot }) => Math.floor(slot / (many * cut)) === line);
    if (!hasWords || its.length === 0) return notes;
    // A hyphen stands between two syllables. A star is a note without a word.
    const said = its.map(({ word }) =>
      plain(word) === '' ? '*' : `${plain(word)}${word.endsWith('-') ? '-' : ' '}`,
    );
    return `${notes}\nw: ${said.join('')}`;
  }).join('\n');
}

/** A flow as a page of notes: its rhythm on one line of the staff, with the words under it. */
export function abcOfFlow({ title, bpm, cut, bars, syllables, words }: Flow): string {
  const said = syllablesOf(words);
  const placed = syllables.map(({ slot }, i) => ({ slot, word: said[i] ?? '' }));
  const name = title.replace(/\s+/g, ' ').trim();
  return `X:1\nT:${name}\nM:4/4\nL:1/4\nQ:1/4=${bpm}\nK:C\n${linesOf(placed, cut, bars, { many: 4 })}\n`;
}

/**
 * A verse written for a narrow page: half a bar on a line, and the bar goes on
 * in the next one. `charAt` says where a note of the song's own text stands in
 * this one. Null where there is more to it than a rhythm that is cut as a flow is.
 * Only some of its bars are written where it is told so: as `many` of them, `from` one on.
 */
export function inHalves(
  score: Score,
  { from = 0, many = Infinity }: { from?: number; many?: number } = {},
): { abc: string; charAt: (char: number) => number | null } | null {
  const { num, den } = score.meter;
  const beat = score.barTicks / BEATS;
  const bars = Math.min(many, score.bars.length - from);
  const [begins, ends] = [from, from + bars].map((bar) => bar * score.barTicks) as [number, number];
  const cut = ([4, 3] as const).find((one) =>
    score.notes.every(({ startTick }) => startTick % (beat / one) === 0),
  );
  if (num !== 4 || den !== 4 || cut === undefined || score.pickupTicks > 0) return null;
  // (Somebody may have given it a tune since.)
  if (score.notes.some(({ midi }) => midi !== RHYTHM)) return null;
  const notes = score.notes.filter(({ startTick }) => startTick >= begins && startTick < ends);
  const placed = notes.map(({ startTick, lyric = '', lyricContinues }) => ({
    slot: ((startTick - begins) / beat) * cut,
    word: `${lyric}${lyricContinues ? '-' : ''}`,
  }));
  if (new Set(placed.map(({ slot }) => slot)).size < placed.length) return null;
  const head = `X:1\n%%stretchlast 1\nM:4/4\nL:1/4\nK:C\n`;
  const goesOn = from + bars < score.bars.length;
  const abc = `${head}${linesOf(placed, cut, bars, { many: 2, goesOn })}\n`;
  const chars: number[] = [];
  let at = head.length;
  for (const line of abc.slice(head.length).split('\n')) {
    if (!line.startsWith('w:')) for (const { index } of line.matchAll(/B/g)) chars.push(at + index);
    at += line.length + 1;
  }
  const places = new Map(notes.map(({ startChar }, i) => [startChar, chars[i]]));
  return { abc, charAt: (char) => places.get(char) ?? null };
}

/** How each syllable is said, a sign for each: nothing said of it, with weight, and which others it rhymes with. */
const accentOf = ({ stress, rhyme }: Flow['syllables'][number]): string =>
  rhyme ? (stress ? rhyme.toUpperCase() : rhyme.toLowerCase()) : stress ? 'S' : 'x';

/** What such a sign means. */
export function accentIn(sign: string | undefined): { isStressed?: true; rhyme?: string } {
  if (!sign || sign === 'x') return {};
  if (sign === 'S') return { isStressed: true };
  const rhyme = sign.toUpperCase();
  return sign === rhyme ? { isStressed: true, rhyme } : { rhyme };
}

/** What a flow is called among the songs. */
export const songOfFlow = (id: string): string => `flow-${id}`;

/** A flow as a song. */
export function recordOfFlow(id: string, flow: Flow, origin: SongRecord['origin']): SongRecord {
  return {
    id: songOfFlow(id),
    title: flow.title.trim() || 'A verse without a name',
    abc: abcOfFlow(flow),
    source: flow.artist.trim(),
    origin,
    addedAt: flow.made,
    spoken: {
      accents: flow.syllables.map(accentOf).join(''),
      ...(flow.beat ? { beat: flow.beat } : {}),
      ...(flow.beatBar ? { beatBar: flow.beatBar } : {}),
    },
  };
}
