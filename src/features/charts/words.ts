// How the pages about charts put things.

import { listed, plural } from '../../app/format';
import { nameOfPlain, plainOf, type Plain } from '../../engine/charts/able';
import { beatOf, type ChartPart } from '../../engine/charts/chart';
import type { Stay } from '../../engine/charts/journey';
import { prettyChord } from '../../engine/music/chords';
import type { Job } from '../../engine/music/degrees';
import type { Meter } from '../../engine/score/sheet';

/** What a chord does in its key, in a word or two, and the look that stands for it. */
export const JOBS: Readonly<Record<Job, { called: string; look: string }>> = {
  home: { called: 'home', look: 'tone-gilt' },
  near: { called: 'close to home', look: 'tone-sage' },
  away: { called: 'away from home', look: 'tone-slate' },
  leans: { called: 'leans on home', look: 'tone-rust' },
  points: { called: 'leans on another chord', look: 'tone-rust striped' },
  borrowed: { called: 'from outside the key', look: 'striped' },
};

/** "F♯m7". A note that sounds alone is named for what it is. */
export function chordText(symbol: string | null): string {
  if (symbol === null) return '–';
  const [, alone, bass = ''] = /^([A-G][b#]?)1(\/.*)?$/.exec(symbol) ?? [];
  return alone ? `${prettyChord(alone + bass)} alone` : prettyChord(symbol);
}

/** What a letter of a chord's name takes up, one of its numeral, and what lies around both, in sizes of the text. */
const [LETTER, NUMERAL, AROUND] = [0.62, 0.42, 0.5];

/** How wide the name of a chord is, or the numeral under it where that is wider. */
const wide = ({ span, does }: Stay): number =>
  AROUND +
  Math.max(LETTER * chordText(span.symbol).length, NUMERAL * (does ? does.numeral.length : 0));

/** How wide a name is with something smaller beside it, in sizes of its letters. */
export const wideBeside = (symbol: string | null, more: string): number =>
  AROUND + LETTER * (chordText(symbol).length + 1 + more.length);

/** How wide a bar has to be, in sizes of its letters, for each of its names to stay within its own chord. */
export function roomFor(stays: readonly Stay[]): number {
  const long = stays.reduce((sum, { span }) => sum + span.long, 0);
  const names = stays.filter(({ span }, i) => i === 0 || stays[i - 1]!.span.symbol !== span.symbol);
  return Math.max(1, ...names.map((stay) => (wide(stay) * long) / stay.span.long));
}

/** So much room has a bar where eight of them stand in a row on a screen, or four of them on a phone. */
const BAR = 5.4;

/**
 * How crowded some bars are: 0 when the names of their chords have room in rows
 * of eight bars, 1 when they need rows half as long, and 2 when they need a quarter.
 */
export function crowded(bars: readonly (readonly Stay[])[]): 0 | 1 | 2 {
  const widest = Math.max(...bars.map(roomFor));
  return widest <= BAR ? 0 : widest <= 2 * BAR ? 1 : 2;
}

/** "Verse 2". */
export const partName = ({ name, count }: Pick<ChartPart, 'name' | 'count'>): string =>
  `${name[0]!.toUpperCase()}${name.slice(1)}${count === null ? '' : ` ${count}`}`;

/** "4 beats to a bar", and where the beats fall into threes, that they do. */
export function meterWords(meter: Meter): string {
  if (beatOf(meter) !== 3) return `${plural(meter.num, 'beat')} to a bar`;
  return `${plural(meter.num / 3, 'beat')} to a bar, and each falls into three`;
}

/** "Bar 12: D, IV, away from home; then A, I, home". */
export function barSpoken(bar: number, stays: readonly Stay[]): string {
  const says = stays.map(({ span, does }) =>
    does ? `${chordText(span.symbol)}, ${does.numeral}, ${JOBS[does.job].called}` : 'no chord',
  );
  return `Bar ${bar + 1}: ${says.join('; then ')}`;
}

/** What somebody would call a plain chord: "Am". */
export const called = (chord: Plain): string => prettyChord(nameOfPlain(chord));

/** The major and the minor chord on every note. */
export const EVERY: ReadonlySet<Plain> = new Set(
  [false, true].flatMap((isMinor) =>
    Array.from({ length: 12 }, (_, root) => plainOf(root, isMinor)),
  ),
);

/** "F and B♭ to learn first". */
export const toLearn = (chords: readonly Plain[]): string =>
  chords.length <= 3
    ? `${listed(chords.map((chord) => (EVERY.has(chord) ? called(chord) : 'a rarer chord')))} to learn first`
    : `${chords.length} chords to learn first`;
