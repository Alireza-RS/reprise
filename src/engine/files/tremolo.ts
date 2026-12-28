// Two notes that take turns, so quickly that they shake: a tremolo between two
// notes. Print saves room there. Each of them is shown as long as both last
// together, with strokes between the stems for how quickly it goes. Here every
// turn is written out, for that is what is played, and what a learner follows.
// The roll of a drum has strokes through its own stem, and is written out too.

import { HAIR } from '../score/score';
import {
  eventTicks,
  type Base,
  type Shape,
  type SheetEvent,
  type SheetPitch,
  type Tuplet,
} from '../score/sheet';
import type { Placed } from './filesong';
import type { Spot } from './loud';
import type { PartReading } from './reading';

/** A note that is about to take turns with the next one of its voice. */
export interface Turning {
  voice: string;
  spot: Spot;
  /** The shape in which each of the two is printed. */
  printed: Shape;
  /** The strokes between their stems. */
  strokes: number;
}

/** Both of them: the other one may stand on the staff below. */
export interface Turns extends Turning {
  other: { voice: string; spot: Spot };
}

/** Signs for how a note ends: they belong to the last turn. */
const AT_ITS_END = /!(?:fermata|invertedfermata|breath)!/g;

/** The shape of one turn. Every stroke halves it, as a flag does. */
function turnOf({ base }: Shape, strokes: number): Shape {
  const flags = Math.max(0, Math.log2(base) - 2);
  return { base: Math.min(64, 2 ** (2 + flags + strokes)) as Base, dots: 0 };
}

/** How many turns there are, and three in the time of two where the page has less time than its shapes say. */
function countIn(ticks: number, printed: Shape, turn: number) {
  const shown = eventTicks({ shape: printed });
  const parts = [1, 2, 4, 8].find((of) => {
    const n = (shown * of) / ticks;
    return Math.abs(n - Math.round(n)) < 0.02;
  });
  const n = Math.round((shown * (parts ?? 1)) / ticks);
  if (!parts || n <= parts) return { count: Math.round(ticks / turn) };
  return { count: Math.round(shown / turn), tuplet: { n, of: parts } satisfies Tuplet };
}

/** When a drum is struck that has strokes through its stem: a roll. Without them that is once. */
export function rollOf(at: number, ticks: number, printed: Shape | null, signs = ''): number[] {
  const strokes = /!(\/+)!/.exec(signs)?.[1]!.length;
  if (!strokes || !printed) return [at];
  const { count } = countIn(ticks, printed, eventTicks({ shape: turnOf(printed, strokes) }));
  return Array.from({ length: Math.max(1, count) }, (_, i) => at + (i * ticks) / count);
}

/** What a voice does in a stretch of a bar, if it plays all through it. */
function within(part: PartReading, voice: string, [bar, at]: Spot, ticks: number) {
  const list = part.voices.get(voice)?.bars.get(bar) ?? [];
  const own = list
    .filter((one) => one.at > at - HAIR && one.at < at + ticks - HAIR)
    .sort((a, b) => a.at - b.at);
  const plays = own.length > 0 && own.every(({ event }) => event.pitches.length > 0);
  return plays ? { list, own, first: own[0]!.event, last: own.at(-1)!.event } : null;
}

/** A note as one turn has it. Each is struck: a curve only leads onto the first one, and away from the last. */
function turned(part: PartReading, note: SheetPitch, isFirst: boolean, isLast: boolean) {
  const { tie, ...bare } = note;
  const copy: SheetPitch = tie && isLast ? { ...bare, tie } : bare;
  if (isFirst && part.held.has(note)) part.held.add(copy);
  if (part.hidden.has(note)) part.hidden.add(copy);
  return copy;
}

/** Writes out the turns of all such notes of a part. */
export function takeTurns(part: PartReading): void {
  for (const { voice, spot, other, printed, strokes } of part.turns) {
    const [bar, from] = spot;
    const half = other.spot[1] - from;
    if (other.spot[0] !== bar || half <= HAIR) continue;
    const one = within(part, voice, spot, half);
    const two = within(part, other.voice, other.spot, half);
    const shape = turnOf(printed, strokes);
    const { count, tuplet } = countIn(2 * half, printed, eventTicks({ shape }));
    if (!one || !two || count < 2) continue;

    for (const { list, own } of [one, two])
      for (const placed of own) list.splice(list.indexOf(placed), 1);
    const ends = [one, two].flatMap(({ first }) => first.signs?.match(AT_ITS_END) ?? []);
    for (let i = 0; i < count; i += 1) {
      const its = i % 2 ? two : one;
      const isLast = i === count - 1;
      const { pitches, signs = '', over: _o, opens: _p, tuplet: _t, ...once } = its.first;
      const now = `${i < 2 ? signs.replace(AT_ITS_END, '') : ''}${isLast ? [...new Set(ends)].join('') : ''}`;
      const event: SheetEvent = {
        ...(i < 2 ? once : {}),
        pitches: pitches.map((p) => turned(part, p, i === 0, isLast)),
        shape,
        ...(tuplet ? { tuplet } : {}),
        ...(now ? { signs: now } : {}),
        ...((isLast ? two.last.over : one.first.over) ? { over: true } : {}),
      };
      its.list.push({ at: from + (i * 2 * half) / count, event } satisfies Placed);
    }
  }
}
