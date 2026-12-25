// The hits whose chords travel with the app (borrowed/billboard/charts.txt).
// Musicians at McGill University have written them down by ear, with the second
// on which every line begins; scripts/charts.ts has turned that into this text:
//
//   @3 ⇥ 1961 ⇥ I Don't Mind ⇥ James Brown ⇥ C ⇥ 6/8     a song: its number in the set, when it was
//                                                        a hit, its names, its home note, its beat
//   864 ⇥ A intro ⇥ Am|Am|C|C                            a line: how long it lasts on the record in
//                                                        hundredths of a second, the part that begins
//                                                        with it, and its bars
//   694 ⇥ ⇥ F|F|D|D ⇥ voice                              the same part goes on; somebody comes to the front
//   7 ⇥ *                                                nothing that could be counted
//   = ⇥ D        # ⇥ 3/4                                 from here on another home note, another beat
//
// The chords of a bar share it equally. "." is one more share for the chord before,
// "-" is no chord, "~" a bar that waits as long as it likes, "(2/4)" a bar that is
// shorter or longer than the others.

import type { Letter } from '../music/notes';
import type { Key } from '../music/scales';
import type { Meter } from '../score/sheet';
import {
  barLong,
  modeOn,
  type Chart,
  type ChartBar,
  type ChartChord,
  type ChartLine,
  type ChartPart,
} from './chart';

/** A song as it stands in the book: enough to find it. */
export interface Entry {
  id: string;
  year: number;
  title: string;
  by: string;
  /** Its lines, not looked at yet. */
  text: string;
}

export function readBook(text: string): Entry[] {
  return text
    .split(/^@/m)
    .slice(1)
    .map((song) => {
      const [id = '', year = '', title = '', by = ''] = song.split('\t', 4);
      return { id: `hit-${id}`, year: Number(year), title, by, text: song };
    });
}

function meterOf(text: string): Meter {
  const [num = 4, den = 4] = text.split('/').map(Number);
  return { num, den };
}

function tonicOf(text: string): Key['tonic'] {
  const alter = text[1] === '#' ? 1 : text[1] === 'b' ? -1 : 0;
  return { letter: text[0] as Letter, alter };
}

/** One bar. `before` is the chord that still sounds from the bar before it. */
function barOf(text: string, usual: Meter, before: string | null): ChartBar {
  const words = text.split(' ');
  const own = /^\((\d+\/\d+)\)$/.exec(words[0]!);
  if (own) words.shift();
  const meter = own ? meterOf(own[1]!) : usual;
  if (words[0] === '~')
    return { meter, chords: [{ symbol: null, long: barLong(meter) }], waits: true };
  const long = barLong(meter) / words.length;
  const chords: ChartChord[] = [];
  for (const word of words) {
    const last = chords.at(-1);
    if (word !== '.') chords.push({ symbol: word === '-' ? null : word, long });
    else if (last) last.long += long;
    else chords.push({ symbol: before, long });
  }
  return { meter, chords };
}

export function chartOf({ id, year, title, by, text }: Entry): Chart {
  const [head = '', ...rows] = text.trimEnd().split('\n');
  const [, , , , home = 'C', beat = '4/4'] = head.split('\t');
  let meter = meterOf(beat);
  const parts: (Omit<ChartPart, 'lines'> & { lines: (ChartLine & { key: Key })[] })[] = [];
  /** The lines that share a home note: what is in major and what in minor is told by all of them. */
  let stretch: { tonic: Key['tonic']; lines: { key: Key; bars: readonly ChartBar[] }[] } = {
    tonic: tonicOf(home),
    lines: [],
  };
  const stretches = [stretch];
  let clock = 0;
  let before: string | null = null;
  let leads: string[] = [];
  for (const row of rows) {
    const [first = '', second = '', bars, who] = row.split('\t');
    if (first === '#') meter = meterOf(second);
    else if (first === '=') {
      stretch = { tonic: tonicOf(second), lines: [] };
      stretches.push(stretch);
    } else if (bars === undefined) {
      clock += Number(first) / 100;
      before = null;
    } else {
      const from = clock;
      clock += Number(first) / 100;
      if (who !== undefined) leads = who === '-' ? [] : who.split(', ');
      const line = {
        bars: bars.split('|').map((bar) => {
          const made = barOf(bar, meter, before);
          before = made.chords.at(-1)!.symbol;
          return made;
        }),
        key: { tonic: stretch.tonic, mode: 'major' as const },
        at: { from, to: clock },
        leads,
      };
      stretch.lines.push(line);
      if (second !== '' || parts.length === 0) {
        const [, letter = '', name = 'part'] = /^(?:([A-Z]'*) ?)?(.*)$/.exec(second)!;
        parts.push({ letter, name: name || 'part', count: null, lines: [] });
      }
      parts.at(-1)!.lines.push(line);
    }
  }
  for (const { tonic, lines } of stretches) {
    const mode = modeOn(
      tonic,
      lines.flatMap((line) => line.bars.flatMap((bar) => bar.chords)),
    );
    const key = { tonic, mode };
    for (const line of lines) line.key = key;
  }
  const number = new Map<string, number>();
  const often = new Set(
    parts.map((part) => part.name).filter((name, i, all) => all.indexOf(name) !== i),
  );
  for (const part of parts) {
    const count = (number.get(part.name) ?? 0) + 1;
    number.set(part.name, count);
    if (often.has(part.name)) part.count = count;
  }
  return {
    id,
    title,
    by,
    year,
    meter: meterOf(beat),
    key: parts[0]!.lines[0]!.key,
    parts,
    seconds: clock,
  };
}
