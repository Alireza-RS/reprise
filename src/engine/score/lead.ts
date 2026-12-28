// Who has the tune. In a piece for several players it goes from one to the
// other: the violins begin it, an oboe answers, the horns take it on. Whoever
// follows such a piece with the eyes wants to see the notes of the one who has
// it, and not the rests of the first flute.
//
// Two things tell where it is. The tune moves: what goes with it holds long
// notes, or strikes the same one again and again. And it mostly lies on top. The
// numbers below were held against the notes of scholars who say of each bar of
// eleven symphony movements by Mozart and Beethoven who has the tune (Le,
// Giraud, Levé, Maccarini 2022, DOI 10.1145/3543882.3543884). Whoever is chosen
// here has it in 80 of 100 bars, where the first violins have it in 64 and the
// first flute in 39.

import { isSinger, playersOf, spanOf, type Instrument } from './players';
import { barLength, sounding, type Sheet } from './sheet';
import { TICKS_PER_QUARTER } from './ticks';

/** For a line that moves: all of it where it goes on to another note this often within a bar. */
const MOVES = 4;
const OFTEN = 2;
/** For the highest of all who sound, and less for each key below it, down to nothing an octave further down. */
const HIGHEST = 1.5;
const OCTAVE = 12;
/** For a singer, while there is something to sing. */
const SINGS = 6;
/** For whoever stands in front of an orchestra, and for a player whom somebody goes with on a keyboard. */
const IN_FRONT = 1.5;
const WITH_KEYS = 0.8;
const SILENT = -3;
/** What it costs to go over to somebody else: a line is not given up for a single note of another one. */
const HOPS = 2;

/** Who has the tune more often than others who do the same, and who less. */
const LEANS: Partial<Record<Instrument, number>> = {
  violins: 0.6,
  viola: -0.3,
  bassoon: -0.3,
  horn: -0.3,
  trumpet: -0.3,
  trombone: -0.3,
  tuba: -0.3,
  // These only give the chords in an orchestra.
  harpsichord: -0.5,
  organ: -0.5,
  kettledrums: -9,
};
/** The second of two who play the same mostly goes with the first, and so does the left hand with the right one. */
const SECOND = -0.5;
const KEYS: readonly (Instrument | null)[] = [null, 'harpsichord', 'organ'];

/** How much each voice is one that leads, whatever it plays. */
function leansOf(sheet: Sheet, spans: Parameters<typeof playersOf>[1]): number[] {
  const players = playersOf(sheet.voices, spans, sheet.title);
  const isMany = players.includes('violins');
  const hasKeys = !isMany && players.some((one) => KEYS.includes(one));
  /** (Whoever sings is of one kind here: of four voices the highest leads.) */
  const kinds = players.map((one) => (isSinger(one) ? 'choir' : one));
  const leanOf = (one: Instrument | null): number => {
    if (one === 'choir') return SINGS;
    if (isMany && (one === 'violin' || one === null || one === 'guitar')) return IN_FRONT;
    return (one ? (LEANS[one] ?? 0) : 0) + (hasKeys && !KEYS.includes(one) ? WITH_KEYS : 0);
  };
  return kinds.map((one, v) => leanOf(one) + (kinds.indexOf(one) < v ? SECOND : 0));
}

export interface Eyes {
  /** Voices that are seen already, and how much more than theirs somebody else has to offer. */
  stays?: readonly number[];
  more?: number;
  /** What it costs to look at somebody else. */
  hops?: number;
  /** Voices that are switched off. */
  silent?: readonly number[];
}

/** For each bar of a page the voice that has the tune, or that the eyes should follow. */
export function leadersOf(
  sheet: Sheet,
  { stays = [], more = 0, hops = HOPS, silent = [] }: Eyes = {},
): number[] {
  const { voices, bars } = sheet;
  const starts: number[] = [];
  const end = bars.reduce((at, bar, b) => (starts[b] = at) + barLength(bar), 0);
  /** In each voice the highest of the notes that are struck together. */
  const lines = voices.map((): { start: number; dur: number; midi: number; bar: number }[] => []);
  for (const { voice, start, dur, midi, bar } of sounding(sheet)) {
    const line = lines[voice]!;
    if (line.at(-1)?.start === start) line.pop();
    line.push({ start, dur, midi, bar });
  }
  const leans = leansOf(
    sheet,
    lines.map((line) => spanOf(line.map(({ midi }) => midi))),
  );

  // How high everybody is at each eighth note.
  const step = TICKS_PER_QUARTER / 2;
  const count = Math.ceil(end / step);
  const top = new Float32Array(count);
  const heights = lines.map((line) => {
    const high = new Float32Array(count);
    for (const { start, dur, midi } of line)
      for (let k = Math.ceil(start / step - 0.25); (k + 0.25) * step < start + dur; k += 1)
        if (k < count) {
          high[k] = midi;
          top[k] = Math.max(top[k]!, midi);
        }
    return high;
  });

  const worth = lines.map((line, v) => {
    const moves = bars.map(() => 0);
    line.forEach(({ midi, bar }, i) => {
      if (i > 0 && line[i - 1]!.midi !== midi) moves[bar]! += 1;
    });
    const lean = leans[v]! + (stays.includes(v) ? more : 0);
    if (silent.includes(v)) return bars.map(() => SILENT);
    return bars.map((bar, b) => {
      const from = Math.ceil(starts[b]! / step - 0.25);
      const to = Math.min(
        count,
        Math.max(from + 1, Math.ceil((starts[b]! + barLength(bar)) / step - 0.25)),
      );
      let near = 0;
      let sounds = 0;
      for (let k = from; k < to; k += 1) {
        const high = heights[v]![k]!;
        if (high === 0) continue;
        sounds += 1;
        near += Math.max(0, 1 - (top[k]! - high) / OCTAVE);
      }
      if (sounds + moves[b]! === 0) return SILENT;
      return lean + MOVES * Math.min(1, moves[b]! / OFTEN) + (HIGHEST * near) / (to - from);
    });
  });

  // The way through the piece that is worth most, where every hop costs something.
  let best = worth.map((own) => own[0] ?? 0);
  const cameFrom: number[][] = [];
  for (let b = 1; b < bars.length; b += 1) {
    const first = best.indexOf(Math.max(...best));
    const from = best.map((sum, v) => (sum >= best[first]! - hops ? v : first));
    cameFrom[b] = from;
    best = best.map((sum, v) => Math.max(sum, best[first]! - hops) + worth[v]![b]!);
  }
  const out: number[] = [];
  let at = best.indexOf(Math.max(...best));
  for (let b = bars.length - 1; b >= 0; b -= 1) {
    out[b] = at;
    at = cameFrom[b]?.[at] ?? at;
  }
  return out;
}
