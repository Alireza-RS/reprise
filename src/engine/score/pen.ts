// The pen of the editor: where it stands on the page, and what each thing
// that can be pressed does with it. There are two ways of working. Either the
// pen writes, and whatever is played goes behind the note it has written
// last; or a note has been picked, and whatever is played takes its place.
// All of it is plain data, so that undoing is going back to an older pen.

import type { SpelledNote } from '../music/notes';
import { TICKS_PER_QUARTER, TICKS_PER_WHOLE } from './score';
import {
  barFault,
  barLength,
  barNumber,
  emptySheet,
  hasPickup,
  inForce,
  keyWith,
  meterTicks,
  octaveOf,
  sameKey,
  signatureOf,
  someBars,
  sounding,
  voiceTicks,
  type Base,
  type Meter,
  type Shape,
  type Sheet,
  type SheetEvent,
  type SheetKey,
} from './sheet';
import {
  alter,
  besides,
  endOf,
  eventAt,
  isAtBarLine,
  isInGroup,
  move,
  putBarLine,
  remove,
  rename,
  setPitch,
  setShape,
  takeBarLine,
  toggleDot,
  togglePitch,
  toggleTie,
  toggleTriplet,
  toRest,
  write,
  writeHeld,
  type Place,
} from './edit';
import { spellOne } from './spell';

export interface Pen {
  sheet: Sheet;
  at: Place;
  /** True while notes are written one behind the other; false when the note at `at` is picked to be changed. */
  writes: boolean;
  /** Which note of a chord is picked. The highest, when nothing is said. */
  index?: number;
  /** The shape the next note gets: the one that was used last. */
  shape: Shape;
}

/** A pen at the end of a page, ready to go on. */
export function penAtEnd(sheet: Sheet, voice = 0): Pen {
  const at = endOf(sheet, voice);
  return { sheet, at, writes: true, shape: eventAt(sheet, at)?.shape ?? { base: 4, dots: 0 } };
}

export const blankPen = (title = ''): Pen => penAtEnd({ ...emptySheet(), title });

/** The pen after a change of its page. A note that was picked stays picked. */
const onPage = (pen: Pen, sheet: Sheet): Pen => ({ ...pen, sheet });

/** The pen somewhere else, with no note of a chord singled out. */
function goTo(pen: Pen, sheet: Sheet, at: Place, writes = pen.writes): Pen {
  const { index: _, ...rest } = pen;
  return { ...rest, sheet, at, writes };
}

// ---- going back ----------------------------------------------------------------------

/** The page as it is, everything it was before, and what was taken back and can come again. */
export interface History {
  now: Pen;
  past: readonly Pen[];
  future: readonly Pen[];
}

export const begun = (pen: Pen): History => ({ now: pen, past: [], future: [] });

/** The history after a step. Only a change of the page is one: going about on it is not. */
export function after(history: History, pen: Pen): History {
  if (pen.sheet === history.now.sheet) return { ...history, now: pen };
  return { now: pen, past: [...history.past, history.now], future: [] };
}

/** The history with its last step made a little further: the second key of a chord that is struck at once. */
export const furthered = (history: History, pen: Pen): History => ({ ...history, now: pen });

export function undone({ now, past, future }: History): History {
  const before = past.at(-1);
  return before
    ? { now: before, past: past.slice(0, -1), future: [now, ...future] }
    : { now, past, future };
}

export function redone({ now, past, future }: History): History {
  const [next, ...later] = future;
  return next ? { now: next, past: [...past, now], future: later } : { now, past, future };
}

// ---- playing ------------------------------------------------------------------------

/** How a key of the keyboard is written where the pen stands. */
function nameFor(pen: Pen, midi: number): SpelledNote {
  const { key, clefs } = inForce(pen.sheet)[pen.at.bar]!;
  return spellOne(midi - octaveOf(clefs[pen.at.voice]!), key);
}

/** A key is pressed: the next note is written, or the picked one changed. */
export function press(pen: Pen, midi: number): Pen {
  const pitch = nameFor(pen, midi);
  if (pen.writes) {
    const { sheet, at } = write(pen.sheet, pen.at, { pitches: [pitch], shape: pen.shape });
    return goTo(pen, sheet, at);
  }
  return onPage(pen, setPitch(pen.sheet, pen.at, pitch, pen.index));
}

/** A key is pressed together with the last one: the note becomes a chord, or loses that key again. */
export function pressWith(pen: Pen, midi: number): Pen {
  if (!eventAt(pen.sheet, pen.at)) return press(pen, midi);
  return goTo(pen, togglePitch(pen.sheet, pen.at, nameFor(pen, midi)), pen.at);
}

/** Silence instead of a key. */
export function rest(pen: Pen): Pen {
  if (pen.writes) {
    const { sheet, at } = write(pen.sheet, pen.at, { pitches: [], shape: pen.shape });
    return goTo(pen, sheet, at);
  }
  return goTo(pen, toRest(pen.sheet, pen.at), pen.at);
}

/** The picture of a shape is tapped: the note at the pen gets that length, and so do the next ones. */
export function shapeTo(pen: Pen, base: Base): Pen {
  const shape: Shape = { base, dots: 0 };
  const sheet = eventAt(pen.sheet, pen.at) ? setShape(pen.sheet, pen.at, shape) : pen.sheet;
  return { ...pen, sheet, shape };
}

export function dot(pen: Pen): Pen {
  const event = eventAt(pen.sheet, pen.at);
  if (!event) return { ...pen, shape: { ...pen.shape, dots: pen.shape.dots ? 0 : 1 } };
  const sheet = toggleDot(pen.sheet, pen.at);
  return { ...pen, sheet, shape: eventAt(sheet, pen.at)!.shape };
}

/** Three in the time of two, from this note on. */
export function triplet(pen: Pen): Pen {
  return eventAt(pen.sheet, pen.at) ? onPage(pen, toggleTriplet(pen.sheet, pen.at)) : pen;
}

/** The curve between two equal notes. While writing, it writes the second one. Null when there is none to hold into. */
export function tie(pen: Pen): Pen | null {
  if (!pen.writes) {
    const sheet = toggleTie(pen.sheet, pen.at);
    return sheet && onPage(pen, sheet);
  }
  const next = besides(pen.sheet, pen.at, 1);
  if (next) {
    const sheet = toggleTie(pen.sheet, pen.at);
    if (sheet) return onPage(pen, sheet);
  }
  const held = writeHeld(pen.sheet, pen.at, pen.shape);
  return held && goTo(pen, held.sheet, held.at);
}

// ---- changing -----------------------------------------------------------------------

export function erase(pen: Pen): Pen {
  const { sheet, at } = remove(pen.sheet, pen.at);
  // With nothing left before it there is nothing to pick.
  return goTo(pen, sheet, at, pen.writes || !eventAt(sheet, at));
}

/** Up or down by lines and spaces. */
export function moveBy(pen: Pen, steps: number): Pen | null {
  const moved = move(pen.sheet, pen.at, steps, pen.index);
  if (!moved) return null;
  return { ...pen, sheet: moved.sheet, ...(pen.index === undefined ? {} : { index: moved.index }) };
}

/** The pen after its page was changed in some way that leaves every note where it is. */
export function changed(pen: Pen, how: (sheet: Sheet, at: Place) => Sheet | null): Pen | null {
  const sheet = how(pen.sheet, pen.at);
  return sheet && onPage(pen, sheet);
}

/** Up or down by half a step, with a sharp or a flat. */
export function alterBy(pen: Pen, by: 1 | -1): Pen | null {
  const sheet = alter(pen.sheet, pen.at, by, pen.index);
  return sheet && onPage(pen, sheet);
}

export function otherNameFor(pen: Pen): Pen | null {
  const sheet = rename(pen.sheet, pen.at, pen.index);
  return sheet && onPage(pen, sheet);
}

/** A bar line behind the note at the pen, or none where there was one. Null where it cannot go. */
export function barLine(pen: Pen): Pen | null {
  if (isAtBarLine(pen.sheet, pen.at)) {
    const sheet = takeBarLine(pen.sheet, pen.at.bar);
    return sheet && onPage(pen, sheet);
  }
  const { sheet, at } = putBarLine(pen.sheet, pen.at);
  return sheet === pen.sheet ? null : goTo(pen, sheet, at);
}

// ---- going about --------------------------------------------------------------------

/** Picks a note, to be changed. */
export const pickAt = (pen: Pen, at: Place, index?: number): Pen => ({
  ...goTo(pen, pen.sheet, at, false),
  ...(index === undefined ? {} : { index }),
});

/** Writes on behind the note at the pen. */
export function writeOn(pen: Pen): Pen {
  return {
    ...goTo(pen, pen.sheet, pen.at, true),
    shape: eventAt(pen.sheet, pen.at)?.shape ?? pen.shape,
  };
}

/** Writes on at the end of the page. */
export const writeAtEnd = (pen: Pen): Pen => ({
  ...penAtEnd(pen.sheet, pen.at.voice),
  shape: pen.shape,
});

/** To the note before or after. At the end of the page the pen writes on. */
export function goBy(pen: Pen, by: 1 | -1): Pen {
  const next = besides(pen.sheet, pen.at, by);
  if (next) return pickAt(pen, next);
  return by > 0 && eventAt(pen.sheet, pen.at) ? writeOn(pen) : pen;
}

/** The pen on another page, where the one it stood on has become a different one. */
export function onto(pen: Pen, sheet: Sheet): Pen {
  const at = eventAt(sheet, pen.at)
    ? pen.at
    : endOf(sheet, Math.min(pen.at.voice, sheet.voices.length - 1));
  return goTo(pen, sheet, at, pen.writes || !eventAt(sheet, at));
}

// ---- what a bar holds ----------------------------------------------------------------

export interface Count {
  /** The bar's number, 0 for the notes before the first full one. */
  bar: number;
  /** How many beats are there, and how many there should be. */
  has: number;
  of: number;
  /** What is counted: quarter notes are beats, and so are half notes in 2/2; the rest are named. */
  unit: 'beat' | 'eighth';
}

/** The beats of the bar the pen stands in, by what its own voice has written there. */
export function countAt(pen: Pen): Count {
  const { sheet, at } = pen;
  const { meter } = inForce(sheet)[at.bar]!;
  const unit = unitOf(meter);
  const own = voiceTicks(sheet.bars[at.bar]!.voices[at.voice]!);
  return {
    // While a tune is being begun nobody knows yet whether its first bar will be a full one.
    bar: hasPickup(sheet) ? at.bar : at.bar + 1,
    has: Math.round((own / unit) * 100) / 100,
    of: Math.round((meterTicks(meter) / unit) * 100) / 100,
    unit: meter.den >= 8 ? 'eighth' : 'beat',
  };
}

const unitOf = (meter: Meter) =>
  meter.den >= 8 ? TICKS_PER_QUARTER / 2 : TICKS_PER_WHOLE / meter.den;

/** Whether the pen stands in a group of three that wants more notes. */
export const isMidGroup = (pen: Pen): boolean => isInGroup(pen.sheet, pen.at);

// ---- playing it back ------------------------------------------------------------------

export interface Heard {
  /** When and how long, in quarter notes from the bar the playing began at. */
  at: number;
  dur: number;
  midi: number[];
  place: Place;
  /** The little notes before it. */
  little?: readonly number[];
  /** Some of these are these very notes, and are held into them. */
  isLittleHeld?: true;
  /** A curved line leads on to the next note. */
  over?: boolean;
}

/** What a page sounds like from a bar on, straight through, with all its voices. Notes tied together sound once. */
export function heard(sheet: Sheet, fromBar = 0): Heard[] {
  const out = new Map<string, Heard>();
  for (const note of sounding(someBars(sheet, fromBar, sheet.bars.length - 1))) {
    const place: Place = { voice: note.voice, bar: note.bar + fromBar, event: note.event };
    // The notes of a chord sound as one, but for those that are held for longer.
    const id = `${note.voice} ${note.start} ${note.dur} ${note.isLittleHeld ?? ''}`;
    const one = out.get(id);
    if (one) one.midi.push(note.midi);
    else
      out.set(id, {
        at: note.start / TICKS_PER_QUARTER,
        dur: note.dur / TICKS_PER_QUARTER,
        midi: [note.midi],
        place,
        ...(note.little ? { little: note.little } : {}),
        ...(note.isLittleHeld ? { isLittleHeld: true } : {}),
        ...(note.over ? { over: true } : {}),
      });
  }
  return [...out.values()].sort((a, b) => a.at - b.at || a.place.voice - b.place.voice);
}

/** The bars that do not add up, by their number, and by how many beats. A short first or last bar is in order. */
export function unevenBars(sheet: Sheet): { bar: number; by: number }[] {
  const holds = inForce(sheet);
  return sheet.bars.flatMap((_, index) => {
    const fault = barFault(sheet, index, holds);
    if (!fault) return [];
    const by = fault.by / unitOf(holds[index]!.meter);
    return [{ bar: barNumber(sheet, index), by: fault.kind === 'long' ? by : -by }];
  });
}

/** The page without the empty bars at its end, where the next note would have gone. */
export function finished(sheet: Sheet): Sheet {
  const bars = [...sheet.bars];
  while (bars.length > 1 && barLength(bars.at(-1)!) === 0) bars.pop();
  return bars.length === sheet.bars.length ? sheet : { ...sheet, bars };
}

/**
 * The key a page is in, major or minor. Paper shows how many sharps or flats
 * there are, but not which of the two keys that have them is meant. Most tunes
 * end on their home note, so the last one says it.
 */
export function keyByLastNote(sheet: Sheet): SheetKey {
  const key = inForce(sheet).at(-1)!.key;
  if (!sameKey(key, sheet.key)) return sheet.key;
  const last = sheet.bars
    .flatMap((bar) => bar.voices[0]!)
    .findLast((event) => event.pitches.length > 0)
    ?.pitches.at(-1);
  const minor = keyWith(signatureOf(key), 'minor');
  const isMinor = last?.letter === minor.tonic.letter && last.alter === minor.tonic.alter;
  return isMinor ? minor : keyWith(signatureOf(key), 'major');
}

/** Whether a page has a note on it. */
export const hasNotes = (sheet: Sheet): boolean =>
  sheet.bars.some((bar) =>
    bar.voices.some((events: readonly SheetEvent[]) => events.some((e) => e.pitches.length > 0)),
  );
