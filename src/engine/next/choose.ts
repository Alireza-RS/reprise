// Which songs to put forward. Of five, four are the app's best guesses, and one
// is a question: a song of which it knows least whether it will be liked, and
// from whose verdict it therefore learns most. Somebody who hears only what
// fits so far never finds out what else they would like.

import { shuffled } from '../random';
import { isSameTitle } from '../taste/years';
import { guess, isPutForward, isSameName, type Guess, type Known, type Model } from './model';

export interface Candidate extends Known {
  id: string;
  /** In how many Wikipedias it has a page. */
  fame: number;
}

export interface Pick extends Guess {
  song: Candidate;
  isQuestion: boolean;
}

export const HOW_MANY = 5;

/** A song is well known from so many Wikipedias on. */
export const WELL_KNOWN = 8;
/** Of a song that hardly anybody knows a streaming service may have no recording. */
export const LEAST_KNOWN = 2;

/** Songs that share a writer, or where nobody knows the writers a singer. */
const areAlike = (a: Known, b: Known): boolean => {
  const share = (kind: 'writers' | 'singers') =>
    a[kind].some((one) => b[kind].some((other) => isSameName(one, other)));
  return share('writers') || (a.writers.length + b.writers.length === 0 && share('singers'));
};

const oddsOf = ({ chance }: Guess) => Math.log(chance / (1 - chance));

/**
 * Chooses the next songs. Twice as many Wikipedias weigh as much as a small
 * step in the odds, so that of two songs by one writer the better known comes
 * first. `seed` decides in which order they stand, so that nobody can tell the
 * question by its place.
 */
export function chooseNext(
  model: Model,
  candidates: readonly Candidate[],
  { seed, howMany = HOW_MANY }: { seed: number; howMany?: number },
): Pick[] {
  const all = candidates.map((song): Pick => ({ song, isQuestion: false, ...guess(model, song) }));
  const known = ({ song }: Pick) => Math.log2(Math.max(1, song.fame));
  const best = all
    .filter((one) => isPutForward(model, one))
    .sort((a, b) => oddsOf(b) + 0.15 * known(b) - (oddsOf(a) + 0.15 * known(a)));
  const taken: Pick[] = [];
  const take = (from: readonly Pick[], until: number, isFit: (one: Pick) => boolean) => {
    for (const one of from) {
      if (taken.length >= until) return;
      const isTaken = taken.some(({ song }) => isSameTitle(song.title, one.song.title));
      if (!isTaken && isFit(one)) taken.push(one);
    }
  };
  // One song of each writer. Only where there are too few writers does one of them come twice.
  take(best, howMany - 1, (one) => !taken.some(({ song }) => areAlike(song, one.song)));
  take(best, howMany - 1, () => true);
  const open = all
    .filter((one) => !taken.includes(one) && one.ties.length > 0)
    .sort((a, b) => b.doubt - a.doubt || known(b) - known(a));
  const guesses = taken.length;
  take(open, howMany, (one) => !taken.some(({ song }) => areAlike(song, one.song)));
  take(open, howMany, () => true);
  return shuffled(taken.length, seed).map((i) => ({ ...taken[i]!, isQuestion: i >= guesses }));
}
