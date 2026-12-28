// What a file from a notation program says of its speed, as far as somebody
// meant it. A number that stands on the page counts before one that the file
// keeps to itself, and a word without a number is given the usual one.

import type { SaidSpeed } from '../score/pace';
import type { Meter } from '../score/sheet';
import { beatTicksFor, HAIR, TICKS_PER_QUARTER } from '../score/ticks';
import { tempoFor } from '../score/usual';

/** A speed, with how it got into the file. */
export interface FiledSpeed extends SaidSpeed {
  /** It stands on the page, as a note and a number. */
  isPrinted?: boolean;
  /** The words beside it on the page. */
  words?: string;
}

/**
 * What MuseScore fills in by itself, in quarter notes a minute, for a word out of its list. Nobody has
 * chosen it and nobody sees it: whatever the bar, "Andante" goes at 92 there and "Allegretto" at 116.
 */
const FILLED_IN: readonly [string, number][] = [
  ['grave', 35],
  ['largo', 50],
  ['lento', 52.5],
  ['larghetto', 63],
  ['adagio', 71],
  ['andante', 92],
  ['andantino', 94],
  ['moderato', 114],
  ['allegretto', 116],
  ['allegro', 144],
  ['vivace', 172],
  ['presto', 187],
  ['prestissimo', 200],
];

const isFilledIn = (words: string, quarters: number): boolean =>
  !/\d/.test(words) &&
  FILLED_IN.some(
    ([word, own]) => Math.abs(quarters - own) < 0.6 && words.toLowerCase().includes(word),
  );

/**
 * All speeds that count, in the order of time. `mood` is the word with which the piece begins.
 * `isPublic` is for the files of a free library: there a number that the program has filled in says
 * nothing. In a file of the learner's own it is what was heard while it was written.
 */
export function speedsMeant(
  filed: readonly FiledSpeed[],
  mood: string | undefined,
  meterAt: (bar: number) => Meter,
  isPublic: boolean,
): SaidSpeed[] {
  const usual = (words: string, bar: number): number | undefined => {
    const meter = meterAt(bar);
    const tempo = tempoFor(words, meter);
    return tempo && (tempo * beatTicksFor(meter)) / TICKS_PER_QUARTER;
  };
  const place = ({ bar, at }: SaidSpeed) => `${bar} ${Math.round(at)}`;
  const printed = new Set(filed.filter((one) => one.isPrinted).map(place));
  const all = filed
    .filter((one) => one.isPrinted || !printed.has(place(one)))
    .map(({ bar, at, quarters, words = '' }): SaidSpeed => {
      const isNobodys = isPublic && isFilledIn(words, quarters);
      return { bar, at, quarters: (isNobodys ? usual(words, bar) : undefined) ?? quarters };
    })
    .sort((x, y) => x.bar - y.bar || x.at - y.at);
  if (!mood || all.some(({ bar, at }) => bar === 0 && at <= HAIR)) return all;
  const first = usual(mood, 0);
  return first ? [{ bar: 0, at: 0, quarters: first }, ...all] : all;
}
