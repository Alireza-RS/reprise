// The page as ABC text, while somebody types it. It is read again after every
// pause, and what is wrong with it is said in words that need no knowledge of
// the program that reads it.

import { readPlaced, warningsIn } from '../../engine/score/abc';
import { unevenBars } from '../../engine/score/pen';
import { ScoreError } from '../../engine/score/score';
import { barNumber, type Sheet } from '../../engine/score/sheet';

export interface Remark {
  says: string;
  /** Where in the text it is, if it is anywhere: the cursor can be put there. */
  at: number | null;
}

export interface Typed {
  /** The text as a page of music. Null while there is no note in it. */
  sheet: Sheet | null;
  /** Where in the text each event stands: places[voice][bar][event]. */
  places: number[][][];
  /** What it holds that means nothing, that is not finished, or that does not add up. */
  remarks: Remark[];
}

/** "one beat", "half a beat", "2 beats". */
function beats(n: number): string {
  if (Math.abs(n - 0.5) < 0.01) return 'half a beat';
  if (Math.abs(n - 1) < 0.01) return 'one beat';
  return `${Number(n.toFixed(2))} beats`;
}

/** What is wrong with a bar: "is one beat short", "has half a beat too many". */
export const unevenness = (by: number): string =>
  by > 0 ? `has ${beats(by)} too many` : `is ${beats(-by)} short`;

/** What the reader calls a fault, and how it is said here. */
const FAULTS: readonly [RegExp, (sign: string, name: string) => string][] = [
  [/^Unknown character ignored/, (sign) => `“${sign}” means nothing there and is left out.`],
  [/closing quote/, () => 'A chord letter begins with " and needs a " after it as well.'],
  [
    /^Expected '\]' to end the chords/,
    () => 'Notes that sound together begin with [ and need a ] after them.',
  ],
  [/closing '\}'/, () => 'Small notes before a note begin with { and need a } after them.'],
  [/^Unknown decoration: (.*)/, (_, name) => `There is no sign called “${name}”.`],
  [/number of meter/, () => 'A time is written like M:3/4.'],
  [/^Unknown parameter: (.*)/, (_, name) => `“${name}” is not understood here.`],
];

/** Where each line of a text begins. */
const lineStarts = (text: string): number[] => [
  0,
  ...[...text.matchAll(/\n/g)].map(({ index }) => index + 1),
];

/** What the reader could not make sense of. It may say several things about one spot: the first is enough. */
function faultsIn(text: string): Remark[] {
  const starts = lineStarts(text);
  const spots = new Set<string>();
  return warningsIn(text).flatMap(({ line, column, sign, fault }) => {
    const spot = `${line}:${column}`;
    if (spots.has(spot)) return [];
    spots.add(spot);
    const said = FAULTS.flatMap(([pattern, say]) => {
      const found = pattern.exec(fault);
      return found ? [say(sign, found[1] ?? '')] : [];
    })[0];
    const at = (starts[line - 1] ?? 0) + column - 1;
    return [{ says: `Line ${line}: ${said ?? `“${sign}” is not understood there.`}`, at }];
  });
}

export function readTyped(text: string): Typed {
  const none = { sheet: null, places: [] };
  if (!/^K:/m.test(text))
    return {
      ...none,
      remarks: [
        {
          says: 'It has no key yet. The last line before the notes begins with K: and names it, like K:C.',
          at: null,
        },
      ],
    };
  const faults = faultsIn(text);
  try {
    const { sheet, places: found } = readPlaced(text);
    // The reader counts the space behind a bar line to the note that follows.
    const places = found.map((voice) =>
      voice.map((bar) => bar.map((at) => at + Math.max(0, text.slice(at).search(/\S/)))),
    );
    const bars = unevenBars(sheet).map(({ bar, by }) => {
      const index = sheet.bars.findIndex((_, b) => barNumber(sheet, b) === bar);
      return {
        says: `Bar ${bar} ${unevenness(by)}.`,
        at: places.map((voice) => voice[index]?.[0]).find((place) => place !== undefined) ?? null,
      };
    });
    return { sheet, places, remarks: [...faults, ...bars] };
  } catch (error) {
    if (!(error instanceof ScoreError)) throw error;
    return { ...none, remarks: [...faults, { says: 'There is no note in it yet.', at: null }] };
  }
}

/** The event that the cursor stands in or behind, in the text: its voice, its bar and its number there. */
export function eventAt(
  places: readonly (readonly (readonly number[])[])[],
  cursor: number,
): [voice: number, bar: number, event: number] | null {
  let found: [number, number, number] | null = null;
  let nearest = -1;
  places.forEach((bars, voice) =>
    bars.forEach((events, bar) =>
      events.forEach((place, event) => {
        if (place > cursor || place <= nearest) return;
        nearest = place;
        found = [voice, bar, event];
      }),
    ),
  );
  return found;
}

/** The signs that most tunes need, each with an example. */
export const SIGNS: readonly { example: string; means: string }[] = [
  { example: 'C D E', means: 'C, D and E, from middle C up' },
  { example: 'c d e', means: 'the same an octave higher, and c’ d’ e’ once more' },
  { example: 'C, D, E,', means: 'an octave lower' },
  { example: '^F _B =B', means: 'F sharp, B flat, and B without a sign' },
  { example: 'C C2 C3 C/', means: 'one eighth, two, three, and half of one' },
  { example: 'z z2', means: 'rests, as long as notes would be' },
  { example: 'C4 | D4', means: 'a bar line' },
  { example: '|: C4 :|', means: 'played twice' },
  { example: '"Am"A4', means: 'a chord letter over the note' },
  { example: '[CEG]4', means: 'notes that sound together' },
  { example: '(3CDE', means: 'three notes in the time of two' },
  { example: 'C4- | C4', means: 'one note, held over the bar line' },
];
/** The same for the lines before the notes, and under them. */
export const LINES: readonly { example: string; means: string }[] = [
  { example: 'M:3/4', means: 'three quarter notes in a bar' },
  { example: 'L:1/8', means: 'a note without a number is an eighth' },
  { example: 'Q:1/4=90', means: 'ninety quarter notes a minute' },
  { example: 'K:G', means: 'the key: G major. Gm would be G minor. This line comes last' },
  { example: 'w: hel-lo', means: 'under a line of notes: its words' },
];
