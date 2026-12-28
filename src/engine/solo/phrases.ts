// Where a singer breathes: that cuts a solo into its phrases.
//
// This music has no bars. What it has is breath: a phrase is what is sung on
// one of them, or what lies between two rests. The voice stops there for a
// good part of a second, where a consonant stops it for a tenth of one. In a
// large room the last note goes on ringing into the rest. It is heard as a
// voice, but it only fades: so a rest is also where the sound has sunk far
// below what is sung near by.

import { lengthOf, stretches, type VoicePoint } from '../voice/line';

/** A stretch of a recording, in seconds where nothing else is said. */
export type Span = [from: number, to: number];

/** So long nothing is sung where somebody breathes, in ms. */
export const BREATH = 280;
/** What is fainter than this share of the loudest near by only rings, or is a breath. Near by: within so many ms. */
const FAINT = 0.12;
const NEAR = 900;
/** What is shorter than this, in ms, is no phrase: it goes with its neighbour where that is near, and otherwise it is dropped. */
const SHORT = 700;
const BESIDE = 900;
const NOTHING = 180;
/** So much of the sound around a phrase is played with it, in seconds: the consonant before the first vowel, and the end of the last. */
const BEFORE = 0.12;
const AFTER = 0.22;

/** The points at which somebody sings, and not only the room. */
function sungOf(line: readonly VoicePoint[]): VoicePoint[] {
  let from = 0;
  let to = 0;
  return line.filter(({ ms, level }) => {
    while (to < line.length && line[to]!.ms <= ms + NEAR) to += 1;
    while (line[from]!.ms < ms - NEAR) from += 1;
    let most = 0;
    for (let i = from; i < to; i += 6) most = Math.max(most, line[i]!.level);
    return level >= FAINT * most;
  });
}

/** Everything that is sung on one breath, from its first sound to its last, in ms. */
export function breathsOf(line: readonly VoicePoint[]): Span[] {
  const found: Span[] = [];
  for (const points of stretches(sungOf(line), BREATH)) {
    const [from, to] = [points[0]!.ms, points.at(-1)!.ms];
    const last = found.at(-1);
    const isShort = to - from < SHORT || (last && last[1] - last[0] < SHORT);
    if (last && isShort && from - last[1] < BESIDE) last[1] = to;
    else if (to - from >= NOTHING) found.push([from, to]);
  }
  return found;
}

/** The phrases of a recording that is `seconds` long, with a little room around each. */
export function phrasesOf(line: readonly VoicePoint[], seconds: number): Span[] {
  const found = breathsOf(line);
  return found.map(([from, to], i) => {
    const before = i > 0 ? (found[i - 1]![1] + from) / 2 : 0;
    const after = i < found.length - 1 ? (to + found[i + 1]![0]) / 2 : seconds * 1000;
    return [
      Math.max(before, from - BEFORE * 1000) / 1000,
      Math.min(after, to + AFTER * 1000) / 1000,
    ];
  });
}

/** The points of a line that lie in a stretch of it. */
export const within = (line: readonly VoicePoint[], [from, to]: Span): VoicePoint[] =>
  line.filter(({ ms }) => ms >= from * 1000 && ms <= to * 1000);

/** A phrase shorter than this is not cut any more, in seconds. */
const LEAST_CUT = 1.6;

/**
 * The best place to cut a long phrase in two, in seconds: where the voice stops
 * for a moment, or else where it is faintest, and rather in the middle than near an end.
 * Neither part becomes shorter than `least` seconds.
 */
export function cutPlace(
  line: readonly VoicePoint[],
  [from, to]: Span,
  least = LEAST_CUT / 4,
): number | null {
  const long = to - from;
  if (long < LEAST_CUT) return null;
  const points = within(line, [from, to]);
  const most = Math.max(...points.map(({ level }) => level));
  let best: { at: number; worth: number } | null = null;
  const try_ = (at: number, worth: number) => {
    const side = Math.min(at - from, to - at);
    if (side < least) return;
    const all = worth + side / long;
    if (!best || all > best.worth) best = { at, worth: all };
  };
  for (let i = 1; i < points.length; i += 1) {
    const [a, b] = [points[i - 1]!, points[i]!];
    const gap = b.ms - a.ms;
    if (gap > 25) try_((a.ms + b.ms) / 2000, Math.min(1, gap / 120));
    else if (i % 4 === 0) try_(b.ms / 1000, 0.4 * (1 - b.level / most));
  }
  return (best as { at: number } | null)?.at ?? (from + to) / 2;
}

/** A phrase longer than this is hard to keep in mind at one hearing, and neither part of it is to be shorter than this, in seconds. */
const LONG = 8;
const LEAST_PART = 2.5;

function inParts(points: readonly VoicePoint[], span: Span): Span[] {
  const [from, to] = span;
  const at = to - from > LONG ? cutPlace(points, span, LEAST_PART) : null;
  return at === null
    ? [span]
    : [[from, at] as Span, [at, to] as Span].flatMap((part) => inParts(within(points, part), part));
}

/** The phrases of a recording as they are learned: a long one is cut in two. */
export const shortPhrasesOf = (line: readonly VoicePoint[], seconds: number): Span[] =>
  phrasesOf(line, seconds).flatMap((span) => inParts(within(line, span), span));

/** How long is sung in a stretch of a line, in ms. */
export const sungIn = (points: readonly VoicePoint[]): number =>
  stretches(points).reduce((sum, one) => sum + lengthOf(one), 0);
