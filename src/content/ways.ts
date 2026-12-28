// Where the words of some pieces send whoever plays, set by hand. Most pages
// say it well enough for the rules in engine/score/ways: "D.C. al Fine", and a
// "Fine". On these a sign stands in another place than the one it goes for, one
// "D.C." means something else than the next, or a singer's file has the verses
// one after the other. They were read bar by bar, against the printed page
// where the library has it.
//
// By the number of a piece in its library, or its name where that has none, and
// by its page. Bars are counted from 0, so 36 is where the 37th bar begins, and
// 35.25 a quarter of the way through the one before.

import type { SetTurn } from '../engine/score/ways';

type ByPage = Readonly<Record<number, readonly SetTurn[]>>;

const WAYS_BY_HAND: Readonly<Record<string, ByPage>> = {
  // ---- free pieces ----
  51: { 0: [[109, [1, 49]]] },
  225: { 0: [[40, [0, 30]]] },
  251: { 0: [[49, [9, 49]]] },
  276: { 1: [[105 + 2 / 3, [0, 56 + 2 / 3]]] },
  607: { 0: [[25, [4, 25]]] },
  673: { 0: [[40, [0, 16]]] },
  678: {
    0: [
      [18, [0, 9]],
      [27, [0, 9]],
    ],
  },
  825: { 0: [] },
  895: { 0: [[17, null, 34]] },
  1207: { 0: [[46, [0, 35.25]]] },
  1365: { 27: [[97, [0, 75.25]]] },
  1538: { 1: [[61, [0, 33 + 1 / 3]]] },
  1746: { 0: [[36, [0, 18]]] },
  1747: { 0: [[44, [0, 18]]] },
  1751: { 0: [[32, [0, 8]]] },
  1758: { 3: [[51, [0, 30]]] },
  1786: { 1: [[65, [8, 32]]] },
  1880: { 1: [[53, [0, 24]]] },
  1991: {
    0: [
      [97, [2, 38.75], 98],
      [179, [2, 38.75]],
    ],
  },
  // (The sign that ends it sends the singer back to the second verse.)
  2234: { 0: [[30, [3, 30]]] },
  // (Each variation has a "Fin" and a "D.C." of its own.)
  2236: {
    0: [
      [16, [0, 8]],
      [34, [18, 26]],
      [78, [62, 70]],
      [122, [106, 114]],
      [139, [123, 131]],
      [209, [193, 201]],
      [253, [237, 245]],
      [270, [254, 261]],
    ],
  },
  // ---- songs, with all their verses ----
  Boléro: { 0: [[36, [0, 30], 36]] },
  Joshua_Fit_the_Battle_of_Jericho: {
    0: [
      [0, [0, 16]],
      [0, [0, 24]],
      [0, [8, 23]],
      [0, [24, 25], 25],
    ],
  },
  4946378: { 0: [[30, [1, 30]]] },
  4986026: {
    0: [
      [0, [0, 20]],
      [0, [1, 20]],
      [0, [1, 19]],
      [0, [20, 21], 21],
    ],
  },
  4986030: { 0: [[20, [3, 20]]] },
  5133353: { 0: [[40, [0, 9]]] },
  5975897: { 0: [] },
  6609481: {
    0: [
      [40, [0, 40], 40],
      [97, [0, 49]],
    ],
  },
  6613355: { 0: [[60, [2, 24], 60]] },
  6669339: {
    0: [
      [27, [5, 16], 27],
      [41, [8, 16], 41],
      [55, [8, 16], 55],
      [69, [8, 16]],
    ],
  },
  6670960: {
    0: [
      [0, [0, 50]],
      [0, [1, 5]],
      [0, [50, 83]],
      [0, [38, 50]],
      [0, [1, 5]],
      [0, [84, 117]],
      [0, [38, 50]],
      [0, [1, 5]],
      [0, [118, 151]],
      [0, [38, 50]],
      [0, [1, 5]],
      [0, [152, 197], 197],
    ],
  },
  6986302: {
    0: [
      [0, [0, 37]],
      [0, [46, 78]],
      [0, [5, 35]],
      [0, [37, 39]],
      [0, [78, 110]],
      [0, [5, 35]],
      [0, [39, 46], 110],
    ],
  },
  6993176: {
    0: [
      [0, [0, 40]],
      [0, [50, 82]],
      [0, [8, 40]],
      [0, [82, 114]],
      [0, [8, 38]],
      [0, [40, 50], 114],
    ],
  },
};

/** What is set by hand for a piece, by the address of its page in its library. */
export const waysByHand = (url: string): ByPage | undefined =>
  WAYS_BY_HAND[decodeURIComponent(url.replace(/^.*[/=]/, ''))];
