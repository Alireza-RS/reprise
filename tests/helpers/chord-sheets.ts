// Chord sheets as people would write them down, made from the charts of the
// hits, together with a text whose lines have seconds, as LRCLIB has them. The
// words mean nothing. What the chords really last is known from the chart, so
// that what the app makes of such a sheet can be held against it.

import { barLong, barsOf, type Chart } from '../../src/engine/charts/chart';
import type { TimedLine } from '../../src/engine/lyrics/timed';

export interface MadeSheet {
  text: string;
  timed: TimedLine[];
  /** For each row of the sheet that has chords or words, in its order. */
  truth: {
    /** In eighth notes. */
    long: number;
    /** On the record, in seconds. */
    from: number;
    /** Of every chord that stands in the row: where it begins, in eighth notes from the beginning of the row. */
    chords: number[];
    isSung: boolean;
  }[];
  /** How long a bar lasts on the record, in seconds, in the middle of all. */
  bar: number;
}

const BITS = [
  'ba',
  'lo',
  'mi',
  'ten',
  'ru',
  'so',
  'del',
  'vi',
  'ka',
  'no',
  'fer',
  'glu',
  'sha',
  'pi',
];

/** A die that always falls the same way for the same seed. */
export const dieOf = (seed: number) => {
  let now = seed;
  const roll = () => (now = (now * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 5; i += 1) roll();
  return roll;
};

/** Null where the chart does not say when its lines are, or nobody sings. */
export function sheetOf(chart: Chart, roll: () => number): MadeSheet | null {
  /** Around 0, hardly ever farther away than two. */
  const about = () => (roll() + roll() + roll() + roll() - 2) * 1.73;
  const usual = barLong(chart.meter);
  const all = barsOf(chart);
  if (all.some(({ at, bar }) => !at || bar.waits)) return null;

  // Rows: a line of the chart, or half of one where it is long.
  const isSplitter = roll() < 0.6;
  const rows: { bars: typeof all; part: number; isSung: boolean }[] = [];
  chart.parts.forEach((part, p) =>
    part.lines.forEach((line, l) => {
      const bars = all.filter((bar) => bar.part === p && bar.line === l);
      const long = line.at!.to - line.at!.from;
      const isSung = line.leads.includes('voice');
      const half = bars.length / 2;
      if (isSplitter && isSung && long > 5.5 && bars.length % 2 === 0)
        rows.push(
          { bars: bars.slice(0, half), part: p, isSung },
          { bars: bars.slice(half), part: p, isSung },
        );
      else rows.push({ bars, part: p, isSung });
    }),
  );
  if (rows.filter(({ isSung }) => isSung).length < 8) return null;

  const lag = 0.15 + 0.25 * about();
  const pace = 0.17 + 0.12 * roll();
  const timed: TimedLine[] = [];
  const truth: MadeSheet['truth'] = [];
  const out: string[] = [];
  let part = -1;
  let before: string | null | undefined;
  for (const { bars, part: p, isSung } of rows) {
    if (p !== part) {
      out.push('', `[${chart.parts[p]!.name}]`);
      part = p;
      before = undefined;
    }
    const from = bars[0]!.at!.from;
    const to = bars.at(-1)!.at!.to;
    const begun = bars[0]!.from;
    const second = (eighth: number) => {
      const bar = bars.find((one) => eighth < one.from + one.long) ?? bars.at(-1)!;
      return bar.at!.from + ((eighth - bar.from) / bar.long) * (bar.at!.to - bar.at!.from);
    };
    const its: { symbol: string | null; from: number }[] = [];
    for (const { spans } of bars)
      for (const span of spans) {
        // What goes on from the row before is written again by half of all people.
        const last = its.length > 0 ? its.at(-1)!.symbol : roll() < 0.5 ? before : undefined;
        if (span.symbol !== last) its.push({ symbol: span.symbol, from: span.from });
      }
    before = its.at(-1)?.symbol ?? before;
    const row = {
      long: bars.reduce((sum, bar) => sum + bar.long, 0),
      from,
      chords: its.map((chord) => chord.from - begun),
      isSung,
    };
    const shown = (symbol: string | null) => symbol ?? 'N.C.';
    if (!isSung) {
      if (its.length === 0) {
        // A row without anything new: people write the chord again.
        its.push({ symbol: before ?? null, from: begun });
        row.chords = [0];
      }
      out.push(its.map(({ symbol }) => shown(symbol)).join('   '));
      truth.push(row);
      continue;
    }

    // Words: they begin around the first beat, or well before it, and end before the row does.
    const isEarly = roll() < 0.2;
    const first = from + lag + 0.25 * about() - (isEarly ? 0.3 + 0.6 * roll() : 0);
    const last = from + (to - from) * (0.55 + 0.37 * roll());
    const words: { text: string; at: number }[] = [];
    let at = first;
    while (at < last || words.length < 2) {
      const count = roll() < 0.62 ? 1 : roll() < 0.8 ? 2 : 3;
      words.push({
        text: Array.from({ length: count }, () => BITS[Math.floor(roll() * BITS.length)]).join(''),
        at,
      });
      at += count * pace * (1 + 0.35 * about());
    }
    let line = '';
    const starts = words.map(({ text }) => {
      const here = line === '' ? 0 : line.length + 1;
      line = line === '' ? text : `${line} ${text}`;
      return here;
    });
    let over = '';
    let shift = 0;
    for (const { symbol, from: eighth } of its) {
      const when = second(eighth);
      let best = 0;
      words.forEach((word, i) => {
        if (Math.abs(word.at - when) < Math.abs(words[best]!.at - when)) best = i;
      });
      let place = starts[best]!;
      if (when < words[0]!.at - 0.6) place = -4;
      if (when > at + 0.3) place = line.length + 2;
      if (place < 0) shift = 6;
      const column = Math.max(place + shift, over === '' ? 0 : over.length + 1);
      over = over.padEnd(column) + shown(symbol);
    }
    if (over) out.push(over);
    out.push(' '.repeat(shift) + line);
    truth.push(row);

    // The same words as somebody else has them.
    if (roll() < 0.03) continue;
    const heard = words.map(({ text }) =>
      roll() < 0.05 ? BITS[Math.floor(roll() * BITS.length)]! : text,
    );
    const middle = Math.floor(words.length / 2);
    if (words.length > 7 && roll() < 0.15)
      timed.push(
        { at: words[0]!.at + 0.12 * about(), words: heard.slice(0, middle).join(' ') },
        { at: words[middle]!.at + 0.12 * about(), words: heard.slice(middle).join(' ') },
      );
    else timed.push({ at: words[0]!.at + 0.12 * about(), words: heard.join(' ') });
    if (roll() < 0.1) timed.push({ at: at + 0.2, words: '' });
  }
  const bars = all
    .map(({ at, long }) => ((at!.to - at!.from) / long) * usual)
    .sort((a, b) => a - b);
  timed.sort((a, b) => a.at - b.at);
  return { text: out.join('\n').trim(), timed, truth, bar: bars[Math.floor(bars.length / 2)]! };
}
