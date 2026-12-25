// What the chords of a song do, seen from its home chord: how far each of them
// lies from there, which ones there are, and from where to where they go.
//
// "How far" is counted and not a matter of taste. A chord has three notes. Each
// of them can walk to the nearest note of the home chord, and all the half steps
// they have to walk are added up: G in C major needs three (B to C one, D to C
// or E two, and G is there already).

import { degreeOf, jobOf, numeral, wayHome, type Degree, type Job } from '../music/degrees';
import type { Key } from '../music/scales';
import { letterOf, type Walk } from '../songs/walks';
import { chartChord, type Span } from './chart';

/** A chord of the song with what it does there. Null where none sounds. */
export interface Stay {
  span: Span;
  does: { degree: Degree; far: number; job: Job; numeral: string } | null;
}

export const farFromHome = (degree: Degree, key: Key): number =>
  wayHome(degree, key).reduce((sum, { by }) => sum + by, 0);

export function staysOf(spans: readonly Span[]): Stay[] {
  const known = new Map<string, Stay['does']>();
  return spans.map((span) => {
    if (span.symbol === null) return { span, does: null };
    const { key, symbol } = span;
    const name = `${symbol} ${key.tonic.letter}${key.tonic.alter}${key.mode}`;
    let does = known.get(name);
    if (does === undefined) {
      const chord = chartChord(symbol);
      if (chord) {
        const degree = degreeOf(chord, key);
        does = {
          degree,
          far: farFromHome(degree, key),
          job: jobOf(degree, key.mode),
          numeral: numeral(degree, key.mode),
        };
      } else does = null;
      known.set(name, does);
    }
    return { span, does };
  });
}

/** One of the chords a song is made of. */
export interface Used {
  degree: Degree;
  numeral: string;
  job: Job;
  /** The name it has most of the time: "D7" where the song has D7 more often than D. */
  symbol: string;
  /** For how much of the time that chords sound, from 0 to 1. */
  share: number;
  /** How often it is gone to. */
  times: number;
}

/** The chords of a song, the one that sounds longest first. Those that differ only by what is put on top are one. */
export function chordsUsed(stays: readonly Stay[]): Used[] {
  const found = new Map<string, Used & { names: Map<string, number> }>();
  let all = 0;
  let before = '';
  for (const { span, does } of stays) {
    if (!does) {
      before = '';
      continue;
    }
    all += span.long;
    const letter = letterOf(does.degree);
    const used = found.get(letter) ?? {
      ...does,
      symbol: '',
      share: 0,
      times: 0,
      names: new Map<string, number>(),
    };
    used.share += span.long;
    if (letter !== before) used.times += 1;
    used.names.set(span.symbol!, (used.names.get(span.symbol!) ?? 0) + span.long);
    found.set(letter, used);
    before = letter;
  }
  return [...found.values()]
    .map(({ names, degree, numeral: name, job, share, times }) => ({
      degree,
      numeral: name,
      job,
      times,
      share: share / all,
      symbol: [...names].reduce((best, one) => (one[1] > best[1] ? one : best))[0],
    }))
    .sort((a, b) => b.share - a.share);
}

/** A way from one chord to the next, and how often the song takes it. */
export interface Going {
  from: Degree;
  to: Degree;
  times: number;
}

export function goings(stays: readonly Stay[]): Going[] {
  const found = new Map<string, Going>();
  let before: Degree | null = null;
  let key: Key | null = null;
  for (const { span, does } of stays) {
    // Into another key the numbers do not go on.
    if (span.key !== key) before = null;
    key = span.key;
    if (does && before && letterOf(before) !== letterOf(does.degree)) {
      const name = letterOf(before) + letterOf(does.degree);
      const going = found.get(name) ?? { from: before, to: does.degree, times: 0 };
      going.times += 1;
      found.set(name, going);
    }
    before = does?.degree ?? null;
  }
  return [...found.values()].sort((a, b) => b.times - a.times);
}

/** A stretch of a song in one key, as the pages about chord patterns compare them, with where each chord is. */
export interface KeyedWalk {
  walk: Walk;
  key: Key;
  spans: Span[];
}

export function walksOf(stays: readonly Stay[]): KeyedWalk[] {
  const out: KeyedWalk[] = [];
  for (const { span, does } of stays) {
    if (!does) continue;
    let last = out.at(-1);
    if (last?.key !== span.key) {
      last = { key: span.key, walk: { mode: span.key.mode, letters: '' }, spans: [] };
      out.push(last);
    }
    const letter = letterOf(does.degree);
    if (last.walk.letters.endsWith(letter)) continue;
    last.walk.letters += letter;
    last.spans.push(span);
  }
  return out.filter(({ spans }) => spans.length > 1);
}
