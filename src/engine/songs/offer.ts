// A song that has been found or opened and is not in the library yet: which
// voice of it is learned, who plays with it, and what becomes of it when it is
// added.

import type { FileSong } from '../files/filesong';
import type { Place } from '../score/edit';
import { partnersOf, songOf } from '../files/filesong';
import { asText } from '../files/read';
import { hasPickup, someBars, type Sheet, type SheetBar } from '../score/sheet';
import { demandsOf, type Demands } from './demands';

export interface Picked {
  title: string;
  composer: string;
  /** The voice that is learned, as its place in the file. */
  tune: number;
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

/** Everything that is in the file, for the ear: the tune first, and nothing left out. */
export const wholeOf = (song: FileSong, tune = song.tune): Sheet =>
  songOf(song, tune, allBut(song, tune));

/** Finds the places of one page on another. What is not on that one has none. */
export type Finder = (place: Place) => Place | null;

/**
 * Where on the page that was picked (see pageOf) a place stands that is known
 * from all of the file (see wholeOf), or from the voices of it that are named.
 */
export function placesOn(song: FileSong, pick: Picked, heard?: readonly number[]): Finder {
  const from = heard ?? [pick.tune, ...allBut(song, pick.tune)];
  const onto = printed(song, pick);
  const waits = waitsFor(pickedOf(song, pick));
  return ({ voice, bar, event }) => {
    const its = onto.indexOf(from[voice]!);
    return its < 0 || bar < waits ? null : { voice: its, bar: bar - waits, event };
  };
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
  return { ...cut, bars };
}

/** So many bars of a page that are looked at together: the first of them and the last. */
export type Few = readonly [from: number, to: number];

/** The first bars of a page: from where its tune begins, if the tune is all that is looked at. */
export function firstBars(page: Sheet, count: number, isTune = false): Few {
  const begins = page.bars.findIndex((bar) => bar.voices[0]!.some((e) => e.pitches.length > 0));
  const from = isTune ? Math.max(0, begins) : 0;
  // Notes before the first full bar are not counted.
  const more = from === 0 && hasPickup(page) ? 1 : 0;
  return [from, Math.min(page.bars.length, from + count + more) - 1];
}

/** The bars that are looked at while one of them sounds: the first ones, and then so many at a time as a page is turned. */
export function barsAround(page: Sheet, first: Few, bar: number, count: number): Few {
  const [, to] = first;
  if (bar <= to || bar >= page.bars.length) return first;
  const turned = to + 1 + Math.floor((bar - to - 1) / count) * count;
  return [turned, Math.min(page.bars.length, turned + count) - 1];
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
