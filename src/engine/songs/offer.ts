// A song that has been found or opened and is not in the library yet: which
// voice of it is learned, who plays with it, and what becomes of it when it is
// added.

import type { FileSong } from '../files/filesong';
import { partnersOf, songOf } from '../files/filesong';
import { asText } from '../files/read';
import type { KeptSeats } from '../player/stage';
import { waysWithin } from '../score/repeats';
import { someBars, staffByStaff, type Sheet, type SheetBar } from '../score/sheet';
import { demandsOf, type Demands } from './demands';

export interface Picked {
  title: string;
  composer: string;
  /** The voice that is learned, as its place in the file. */
  tune: number;
  /** Who has been given another seat on its stage. */
  seats?: KeptSeats;
}

/** What is taken when nobody chooses: the likeliest tune. */
export const usualPick = (song: FileSong): Picked => ({
  title: song.sheet.title.trim(),
  composer: song.sheet.composer.trim(),
  tune: song.tune,
});

/** The voices that go onto the page: the one that is learned, and what the same player plays besides. */
const printed = (song: FileSong, { tune }: Pick<Picked, 'tune'>): number[] => [
  tune,
  ...partnersOf(song, tune),
];

/** What was picked of a file, before the bars go in which it waits. */
const pickedOf = (song: FileSong, pick: Pick<Picked, 'tune'>): Sheet =>
  songOf(song, pick.tune, partnersOf(song, pick.tune));

/** The page as it would be in the library. */
export const pageOf = (song: FileSong, pick: Picked): Sheet => ({
  ...withoutWaiting(pickedOf(song, pick)),
  title: pick.title.trim(),
  composer: pick.composer.trim(),
});

/** A song as it goes into the library: the page that is learned, and everybody else who plays in it. */
export interface ToKeep {
  page: Sheet;
  /** On a page with all its bars, and how many of those go before and behind the other one's. Null where nobody else plays. */
  others: { page: Sheet; before: number; after: number } | null;
}

export function toKeep(song: FileSong, pick: Picked): ToKeep {
  const page = pageOf(song, pick);
  const mine = printed(song, pick);
  const [first, ...more] = song.sheet.voices.map((_, v) => v).filter((v) => !mine.includes(v));
  if (first === undefined) return { page, others: null };
  const others = songOf(song, first, more);
  const before = waitsFor(pickedOf(song, pick));
  // (The drums stand with the part that is learned: they keep the beat for whoever practises it.)
  const bars = others.bars.map(({ drums: _drums, ...bar }) => bar);
  return {
    page,
    others: {
      page: { ...others, bars },
      before,
      after: bars.length - before - page.bars.length,
    },
  };
}

const allBut = (song: FileSong, tune: number): number[] =>
  song.sheet.voices.map((_, v) => v).filter((v) => v !== tune);

/** Everything that is in the file, for the ear: the likeliest tune first, and nothing left out. */
export const wholeOf = (song: FileSong): Sheet => songOf(song, song.tune, allBut(song, song.tune));

/** Which voice of the file each voice of that page is. */
export const orderOf = (song: FileSong): number[] =>
  staffByStaff(song.sheet, [song.tune, ...allBut(song, song.tune)]);

/** Where the voices of the page that is learned stand among all of them. */
export function voicesOnPage(song: FileSong, pick: Pick<Picked, 'tune'>): number[] {
  const page = printed(song, pick);
  return orderOf(song).flatMap((v, at) => (page.includes(v) ? [at] : []));
}

/** Whether nothing sounds in a bar, not even a drum. */
const isEmpty = (bar: SheetBar) =>
  !bar.drums?.length &&
  bar.voices.every((events) => events.every((e) => e.pitches.length === 0 && !e.chord));

/** How many bars at the beginning nothing sounds in. A page without any note is all of it. */
const waitsFor = (sheet: Sheet): number =>
  Math.max(
    0,
    sheet.bars.findIndex((bar) => !isEmpty(bar)),
  );

/**
 * Leaves out the bars at both ends in which nothing that was taken sounds. A
 * singer waits there for the piano: without the piano there is nothing to wait
 * for. Drums are something to wait for.
 */
function withoutWaiting(sheet: Sheet): Sheet {
  if (sheet.bars.every(isEmpty)) return sheet;
  const from = waitsFor(sheet);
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
  return { ...cut, bars, ...waysWithin(sheet, from, { ...cut, bars }) };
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
