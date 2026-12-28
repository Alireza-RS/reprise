// Several people who play the same instrument, each alone, beside each other: the three birds in
// Vivaldi's Spring, two soloists of a concerto, the two violins of a quartet. If all of them are
// one set of recordings, begun at the same thousandth of a second, an ear hears one violin with
// too many fingers. What tells real ones apart: each instrument has a wood of its own, which makes
// other partials strong; no two players begin together, or trill equally fast; and they stand in
// different places. All that, and only that, is made up here.
//
// (Two real violinists who play this very piece together, recorded one by one in the University of
// Rochester's dataset: on the same key their partials are 5 to 10 dB apart, and notes that belong
// together begin 28 thousandths of a second apart, sometimes one of them first and sometimes the
// other.)

export interface Own {
  /** Another set of recordings, where there is one: it has this behind its name. */
  file?: '-2';
  /** Otherwise the wood: round so many vibrations a second so many decibels more or less, and how narrowly. */
  wood: readonly (readonly [hz: number, decibels: number, narrow: number])[];
  /** A trill is so many times as fast. */
  quick: number;
  /** Tuned so much higher, in hundredths of a half step. */
  cents: number;
}

/** The first of them is the instrument as it is. A fourth one would be the first again. */
const OWN: readonly [Own, ...Own[]] = [
  { wood: [], quick: 1, cents: 0 },
  { file: '-2', wood: [], quick: 1.1, cents: 3 },
  {
    wood: [
      [617, 5, 2.9],
      [868, -5.5, 3.3],
      [1069, 7.5, 4.3],
      [1331, -6, 3.2],
      [1657, 7.5, 3.4],
      [2957, -7, 3.5],
      [5158, 4.5, 3.1],
    ],
    quick: 0.91,
    cents: -3,
  },
];
export const ownOf = (which: number): Own => OWN[which % OWN.length] ?? OWN[0];

/**
 * How much later than the beat somebody is at a moment, in seconds: a little before it, a little
 * behind it, and never by a jump, so that quick notes stay even. The first one leads.
 */
export function driftOf(which: number, at: number): number {
  if (which === 0) return 0;
  const wave = (every: number, from: number) => Math.sin((2 * Math.PI * at) / every + from * which);
  return 0.016 * wave(3.7, 2.1) + 0.012 * wave(1.3, 5.3);
}
