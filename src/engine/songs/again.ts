// A piece that is read a second time. The app learns to read the free pieces
// and the learner's files better, so by then its notes may be others: some put
// right, some an octave lower, the bar lines moved. The song that was made of
// it before is still the same page. Here is told which page of a find that is:
// the one whose tune is closest to the song's.

import type { FileSong } from '../files/filesong';
import { sounding } from '../score/sheet';
import type { Song } from './library';

/** So many notes in a row are compared at a time. */
const RUN = 4;

/** With less of its tune than this, a page is another one. */
const SAME_TUNE = 0.6;

interface Tone {
  midi: number;
  ticks: number;
}

/** How often each run of notes comes, by what `nameOf` calls a note. */
function runsOf(tune: readonly Tone[], nameOf: (tone: Tone) => string): Map<string, number> {
  const names = tune.map(nameOf);
  const out = new Map<string, number>();
  for (let i = RUN; i <= names.length; i += 1) {
    const run = names.slice(i - RUN, i).join(' ');
    out.set(run, (out.get(run) ?? 0) + 1);
  }
  return out;
}

/** The share of their runs that two tunes have in common, from 0 to 1. */
function inCommon(a: readonly Tone[], b: readonly Tone[], nameOf: (tone: Tone) => string): number {
  const runs = Math.max(a.length, b.length) - RUN + 1;
  if (runs < 1) return 0;
  const other = runsOf(b, nameOf);
  let both = 0;
  for (const [run, times] of runsOf(a, nameOf)) both += Math.min(times, other.get(run) ?? 0);
  return both / runs;
}

/** What a voice plays as a tune: where several notes begin together, the highest. */
function tunesOf({ sheet }: FileSong): Tone[][] {
  const tunes = sheet.voices.map(() => new Map<number, Tone>());
  // (Of notes that begin together the highest comes last.)
  for (const { voice, start, midi, dur } of sounding(sheet))
    tunes[voice]!.set(start, { midi, ticks: dur });
  return tunes.map((tune) => [...tune.values()]);
}

/** A page of a find, and which of its voices is learned. */
export interface PageOfFind {
  page: FileSong;
  tune: number;
}

/**
 * The page of a find that a song was once made of, or null where none is like it. All that is
 * played on every page of that name is looked at: a canon has one tune in every voice, and a suite
 * may be there twice, an octave higher for another instrument.
 */
export function pageLike(song: Song, find: readonly FileSong[]): PageOfFind | null {
  const its = song.score.melody.map(({ midi, durTicks }) => ({ midi, ticks: durTicks }));
  const named = find.filter(({ sheet }) => sheet.title.trim() === song.title.trim());
  const likely = (named.length > 0 ? named : find)
    .flatMap((page) =>
      tunesOf(page).map((other, tune) => {
        // (Octaves aside: it may have been read an octave too high.)
        const notes = inCommon(its, other, ({ midi }) => `${midi % 12}`);
        const timed = inCommon(its, other, ({ midi, ticks }) => `${midi % 12}:${ticks}`);
        const likeness = notes + timed + inCommon(its, other, ({ midi }) => `${midi}`);
        return { page, tune, notes, likeness, isUsual: tune === page.tune };
      }),
    )
    .filter(({ notes }) => notes >= SAME_TUNE);
  // Of voices that play the same, the one that is usually learned.
  likely.sort((a, b) => b.likeness - a.likeness || Number(b.isUsual) - Number(a.isUsual));
  return likely[0] ?? null;
}
