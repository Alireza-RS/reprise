// A song that has been found or opened and is not in the library yet: which
// voice of it is the tune, what comes along, and what becomes of it when it is
// added.

import type { FileSong } from '../files/filesong';
import { partnersOf, songOf } from '../files/filesong';
import { asText } from '../files/read';
import { hasPickup, onlyVoices, someBars, type Sheet, type SheetBar } from '../score/sheet';
import { demandsOf, type Demands } from './demands';

export interface Picked {
  title: string;
  composer: string;
  /** The voice that is the tune, as its place in the file. */
  tune: number;
  /** The other voices that come along. */
  others: readonly number[];
  /** The drums come along, where the file has drums: unless this says no. */
  drums?: boolean;
}

/** What is taken when nobody chooses: the likeliest tune, and what the same player plays besides. */
export const usualPick = (song: FileSong): Picked => ({
  title: song.sheet.title.trim(),
  composer: song.sheet.composer.trim(),
  tune: song.tune,
  others: partnersOf(song),
});

/** The page as it would be in the library. */
export const pageOf = (
  song: FileSong,
  { title, composer, tune, others, drums }: Picked,
): Sheet => ({
  ...withoutWaiting(
    drums === false ? withoutDrums(songOf(song, tune, others)) : songOf(song, tune, others),
  ),
  title: title.trim(),
  composer: composer.trim(),
});

/** The same page with nobody at the drums. */
export const withoutDrums = (sheet: Sheet): Sheet => ({
  ...sheet,
  bars: sheet.bars.map(({ drums: _drums, ...bar }) => bar),
});

/** Everything that is in the file, for the ear: the tune first, and nothing left out. */
export const wholeOf = (song: FileSong, tune = song.tune): Sheet =>
  songOf(
    song,
    tune,
    song.sheet.voices.map((_, v) => v).filter((v) => v !== tune),
  );

/**
 * Leaves out the bars at both ends in which nothing that was taken sounds. A
 * singer waits there for the piano: without the piano there is nothing to wait
 * for. Drums that come along are something to wait for.
 */
function withoutWaiting(sheet: Sheet): Sheet {
  const isEmpty = (bar: SheetBar) =>
    !bar.drums?.length &&
    bar.voices.every((events) => events.every((e) => e.pitches.length === 0 && !e.chord));
  const from = sheet.bars.findIndex((bar) => !isEmpty(bar));
  if (from < 0) return sheet;
  let to = sheet.bars.findLastIndex((bar) => !isEmpty(bar));
  const before = sheet.bars.slice(0, from);
  let after = sheet.bars.slice(to + 1);
  // What is played the second time through stays, though it is silence.
  if (after.some((bar) => bar.ending)) [to, after] = [sheet.bars.length - 1, []];
  if (before.length + after.length === 0) return sheet;
  const cut = someBars(sheet, from, to);
  const bars = [...cut.bars];
  // A repeat that began or ended in one of them begins and ends with what is left.
  if (before.some((bar) => bar.opens)) bars[0] = { ...bars[0]!, opens: true };
  if (after.some((bar) => bar.closes)) bars.push({ ...bars.pop()!, closes: true });
  return { ...cut, bars };
}

/** The tune alone, a few bars from where it begins, to be seen in a list. */
export function tasteOf(page: Sheet, bars: number): Sheet {
  const from = Math.max(
    0,
    page.bars.findIndex((bar) => bar.voices[0]!.some((e) => e.pitches.length > 0)),
  );
  // Notes before the first full bar are not counted.
  const more = from === 0 && hasPickup(page) ? 1 : 0;
  return someBars(onlyVoices(page, [0]), from, from + bars + more - 1);
}

export interface Ready {
  abc: string;
  /** Notes that could not be written down just as they are in the file. */
  lost: number;
  demands: Demands;
}

export function readyToAdd(page: Sheet): Ready {
  return { ...asText(page), demands: demandsOf(page) };
}
