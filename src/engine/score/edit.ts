// Changing a page. Every change takes a sheet and gives a new one, and says
// where the pen stands afterwards. The old sheet stays as it was, so undoing
// is only a matter of going back to it.

import { LETTERS, spelledToMidi, type SpelledNote } from '../music/notes';
import { waysMoved } from './repeats';
import { HAIR, TICKS_PER_WHOLE } from './score';
import {
  barLength,
  eventTicks,
  freshId,
  hasPickup,
  inForce,
  meterTicks,
  sameKey,
  sameMeter,
  shapeTicks,
  signatureOf,
  stepped,
  voiceTicks,
  type Meter,
  type Shape,
  type Sheet,
  type SheetBar,
  type SheetClef,
  type SheetEvent,
  type SheetKey,
  type SheetPitch,
  type Tuplet,
} from './sheet';
import { cutAt, namesFor, placed, shapesFor, spellLine, type Nameless } from './spell';

/** Where the pen stands: on an event of a voice, or with -1 before the first one of a bar. */
export interface Place {
  voice: number;
  bar: number;
  event: number;
}

export interface Edited {
  sheet: Sheet;
  at: Place;
}

const TRIPLET: Tuplet = { n: 3, of: 2 };

// ---- looking ------------------------------------------------------------------------

export function eventAt(sheet: Sheet, at: Place): SheetEvent | null {
  return sheet.bars[at.bar]?.voices[at.voice]?.[at.event] ?? null;
}

/** The last event of a voice, where writing goes on. An empty bar at the end is one to write in. */
export function endOf(sheet: Sheet, voice = 0): Place {
  let bar = sheet.bars.length - 1;
  // Bars in which only the other voices have something are not where this one ends.
  while (bar > 0 && isAbsent(sheet.bars[bar]!.voices[voice]!) && barLength(sheet.bars[bar]!) > 0)
    bar -= 1;
  const events = sheet.bars[bar]!.voices[voice]!;
  return { voice, bar, event: isAbsent(events) ? -1 : events.length - 1 };
}

/** The event after this one in the same voice, or the one before it. Null at the end, or at the beginning. */
export function besides(sheet: Sheet, at: Place, by: 1 | -1): Place | null {
  const there = { ...at, event: at.event + by };
  if (there.event >= 0 && eventAt(sheet, there)) return there;
  for (let bar = at.bar + by; bar >= 0 && bar < sheet.bars.length; bar += by) {
    const events = sheet.bars[bar]!.voices[at.voice]!;
    if (events.length) return { ...at, bar, event: by > 0 ? 0 : events.length - 1 };
  }
  return null;
}

/** When an event begins, counted from the beginning of its bar. */
function startIn(events: readonly SheetEvent[], event: number): number {
  return voiceTicks(events.slice(0, Math.max(0, event)));
}

/** The first and the last event of the group of three (or five...) that an event belongs to. */
export function groupAround(
  events: readonly SheetEvent[],
  event: number,
): { from: number; to: number } | null {
  if (!events[event]?.tuplet) return null;
  let from = event;
  while (from > 0 && !events[from]!.opens && events[from - 1]!.tuplet) from -= 1;
  let to = event;
  while (events[to + 1]?.tuplet && !events[to + 1]!.opens) to += 1;
  return { from, to };
}

/** Whether a group has all its notes: three times some shape, where it is three in the time of two. */
export function isWhole(group: readonly SheetEvent[]): boolean {
  const { n } = group[0]?.tuplet ?? TRIPLET;
  const sum = group.reduce((all, e) => all + shapeTicks(e.shape), 0);
  const units = Math.log2(sum / n / (TICKS_PER_WHOLE / 256));
  return group.length > 1 && Math.abs(units - Math.round(units)) < 0.001;
}

/** Whether notes written next belong to a group that is not whole yet. */
export function isInGroup(sheet: Sheet, at: Place): boolean {
  const events = sheet.bars[at.bar]?.voices[at.voice] ?? [];
  const group = groupAround(events, at.event);
  return !!group && group.to === at.event && !isWhole(events.slice(group.from, group.to + 1));
}

// ---- the small steps all changes are made of ----------------------------------------

function withBar(sheet: Sheet, bar: number, changed: SheetBar): Sheet {
  return { ...sheet, bars: sheet.bars.map((b, i) => (i === bar ? changed : b)) };
}

function withEvents(sheet: Sheet, at: Place, events: readonly SheetEvent[]): Sheet {
  const bar = sheet.bars[at.bar]!;
  const voices = bar.voices.map((v, i) => (i === at.voice ? events : v));
  return withBar(sheet, at.bar, { ...bar, voices });
}

/** Changes one event. A tie that leads nowhere afterwards is taken away. */
function change(sheet: Sheet, at: Place, how: (event: SheetEvent) => SheetEvent): Sheet {
  const events = sheet.bars[at.bar]!.voices[at.voice]!;
  return mended(
    withEvents(
      sheet,
      at,
      events.map((e, i) => (i === at.event ? how(e) : e)),
    ),
    at,
  );
}

const samePitch = (a: SpelledNote, b: SpelledNote) => spelledToMidi(a) === spelledToMidi(b);

/** Looks at the ties into an event and out of it, and keeps those that still join two equal notes. */
function mended(sheet: Sheet, at: Place): Sheet {
  let out = sheet;
  for (const place of [besides(sheet, at, -1), at]) {
    const event = place && eventAt(out, place);
    if (!event?.pitches.some((p) => p.tie)) continue;
    const next = besides(out, place!, 1);
    const after = next ? eventAt(out, next)!.pitches : [];
    const pitches = event.pitches.map((p) =>
      p.tie && !after.some((q) => samePitch(p, q)) ? untied(p) : p,
    );
    if (pitches.every((p, i) => p === event.pitches[i])) continue;
    const events = out.bars[place!.bar]!.voices[place!.voice]!;
    out = withEvents(
      out,
      place!,
      events.map((e, i) => (i === place!.event ? { ...e, pitches } : e)),
    );
  }
  return out;
}

function untied({ letter, alter, octave }: SheetPitch): SheetPitch {
  return { letter, alter, octave };
}

const isLower = (a: SpelledNote, b: SpelledNote) => spelledToMidi(a) - spelledToMidi(b);

const isOnLine = (a: SpelledNote, b: SpelledNote) => a.letter === b.letter && a.octave === b.octave;

/**
 * Puts one more note into a chord. Where another one stands on the same line
 * or in the same space, it is written under its other name if that one is free.
 */
function together(others: readonly SheetPitch[], pitch: SheetPitch): SheetPitch[] {
  const rest = others.filter((p) => !samePitch(p, pitch));
  const isFree = (p: SpelledNote) => !rest.some((q) => isOnLine(p, q));
  const other = otherName(pitch);
  const mine = !isFree(pitch) && other && isFree(other) ? { ...pitch, ...other } : pitch;
  return [...rest, mine].sort(isLower);
}

/** Gives the first event of what is left of a group the mark that opens it. */
function opened(events: readonly SheetEvent[]): SheetEvent[] {
  return events.map((e, i) =>
    e.tuplet && !e.opens && !events[i - 1]?.tuplet ? { ...e, opens: true } : e,
  );
}

// ---- writing --------------------------------------------------------------------------

/** How long a bar should be for this voice: as long as the others are, or as the time signature says. */
function roomIn(sheet: Sheet, at: Place, holds = inForce(sheet)): number {
  const others = sheet.bars[at.bar]!.voices.filter((_, v) => v !== at.voice);
  return Math.max(0, ...others.map(voiceTicks)) || meterTicks(holds[at.bar]!.meter);
}

/** Whether a voice has not come in yet: nothing of it is printed. */
const isAbsent = (events: readonly SheetEvent[]) => events.every((e) => e.unseen);

/**
 * Puts a note, a chord or a rest behind the place where the pen stands. When
 * the bar is full, a new one begins. A group of three that is not whole yet
 * goes on.
 */
export function write(
  sheet: Sheet,
  at: Place,
  what: { pitches: readonly SpelledNote[]; shape: Shape },
): Edited {
  const events = sheet.bars[at.bar]!.voices[at.voice]!;
  const goesOn = isInGroup(sheet, at);
  const event: SheetEvent = {
    pitches: what.pitches.map(untied).reduce(together, []),
    shape: what.shape,
    ...(goesOn ? { tuplet: events[at.event]!.tuplet! } : {}),
  };
  const isLast = at.event === events.length - 1;
  const isFull = isLast && events.length > 0 && voiceTicks(events) >= roomIn(sheet, at) - HAIR;
  if (!isFull || goesOn) {
    const after = isAbsent(events) ? [] : events.slice(at.event + 1);
    const all = [...events.slice(0, at.event + 1), event, ...after];
    const place = { ...at, event: at.event + 1 };
    return { sheet: mended(withEvents(sheet, at, opened(all)), place), at: place };
  }
  const place = { ...at, bar: at.bar + 1, event: 0 };
  const next = sheet.bars[place.bar];
  // Into the next bar, where this voice has nothing there so far. Otherwise into a new one.
  const isFree = next && isAbsent(next.voices[at.voice]!);
  const grown = isFree ? sheet : withNewBar(sheet, place.bar);
  return { sheet: mended(withEvents(grown, place, [event]), place), at: place };
}

/** An empty bar before the bar with this index. */
function withNewBar(sheet: Sheet, index: number): Sheet {
  const bar: SheetBar = { id: freshId(sheet), voices: sheet.voices.map(() => []) };
  return { ...sheet, bars: [...sheet.bars.slice(0, index), bar, ...sheet.bars.slice(index)] };
}

/** Takes an event away, with its time. A bar with nothing left in it goes too. */
export function remove(sheet: Sheet, at: Place): Edited {
  const events = sheet.bars[at.bar]!.voices[at.voice]!;
  if (at.event < 0) return removeEmptyBar(sheet, at);
  const before = besides(sheet, at, -1);
  const left = opened(events.filter((_, i) => i !== at.event));
  const without = withEvents(sheet, at, left);
  const place = { ...at, event: at.event - 1 };
  if (left.length === 0 && barLength(without.bars[at.bar]!) === 0)
    return removeEmptyBar(without, place);
  return { sheet: before ? mended(without, before) : without, at: place };
}

/** Takes an empty bar away, and with it the bar line before it. The only bar of a sheet stays. */
function removeEmptyBar(sheet: Sheet, at: Place): Edited {
  if (sheet.bars.length < 2 || barLength(sheet.bars[at.bar]!) > 0) {
    const before = besides(sheet, at, -1);
    return { sheet, at: before ?? at };
  }
  return takeOutBar(sheet, at);
}

/**
 * Takes a whole bar out, whatever is in it. What held from it on holds from
 * the next one on. The only bar of a sheet is emptied instead.
 */
export function takeOutBar(sheet: Sheet, at: Place): Edited {
  const gone = sheet.bars[at.bar]!;
  if (sheet.bars.length < 2) {
    const empty = { ...gone, voices: gone.voices.map(() => []) };
    return { sheet: { ...sheet, bars: [empty] }, at: { ...at, event: -1 } };
  }
  const bars = sheet.bars.filter((_, i) => i !== at.bar);
  const next = bars[at.bar];
  const isPaced = !!gone.paces?.length;
  if (next)
    bars[at.bar] = {
      ...next,
      ...(gone.key && !next.key ? { key: gone.key } : {}),
      ...(gone.meter && !next.meter ? { meter: gone.meter } : {}),
      ...(gone.clefs && !next.clefs ? { clefs: gone.clefs } : {}),
      ...(isPaced && !next.paces?.some(({ at }) => at <= HAIR)
        ? { paces: [{ at: 0, times: gone.paces!.at(-1)!.times }, ...(next.paces ?? [])] }
        : {}),
    };
  let less: Sheet = { ...sheet, bars };
  const bar = Math.max(0, at.bar - 1);
  // What was held into the bar that is gone may lead nowhere now, in every voice.
  if (at.bar > 0)
    sheet.voices.forEach((_, voice) => {
      const event = less.bars[bar]!.voices[voice]!.length - 1;
      if (event >= 0) less = mended(less, { voice, bar, event });
    });
  const event = at.bar === 0 ? -1 : less.bars[bar]!.voices[at.voice]!.length - 1;
  return { sheet: less, at: { ...at, bar, event } };
}

/** Puts a bar of rests in before a bar, for notes that were left out. */
export function putInBar(sheet: Sheet, at: Place): Edited {
  // It stands before whatever changes at that bar.
  const { meter } = inForce(sheet)[Math.max(0, at.bar - 1)]!;
  const rests = cutAt(0, meterTicks(meter), meter, true).map((shape) => ({ pitches: [], shape }));
  const grown = withNewBar(sheet, at.bar);
  const bar = { ...grown.bars[at.bar]!, voices: sheet.voices.map(() => rests) };
  return { sheet: withBar(grown, at.bar, bar), at: { ...at, event: 0 } };
}

// ---- pitch ----------------------------------------------------------------------------

/** Which note of a chord is meant: the one named, or the highest. */
const pick = (event: SheetEvent, index?: number) => index ?? event.pitches.length - 1;

/** Gives a note another pitch. A rest becomes a note. */
export function setPitch(sheet: Sheet, at: Place, pitch: SpelledNote, index?: number): Sheet {
  return change(sheet, at, (event) => {
    const k = pick(event, index);
    const old = event.pitches[k];
    const mine: SheetPitch = old?.tie ? { ...untied(pitch), tie: true } : untied(pitch);
    const others = event.pitches.filter((_, i) => i !== k);
    return { ...without(event, 'unseen'), pitches: together(others, mine) };
  });
}

/**
 * Moves a note along the lines and spaces, with whatever sign the key gives
 * the new place. Says which note of a chord it is now.
 */
export function move(
  sheet: Sheet,
  at: Place,
  steps: number,
  index?: number,
): { sheet: Sheet; index: number } | null {
  const event = eventAt(sheet, at);
  const old = event?.pitches[event ? pick(event, index) : 0];
  if (!event || !old || steps === 0) return null;
  const pitch = stepped(old, steps, inForce(sheet)[at.bar]!.key);
  if (pitch.octave < 0 || pitch.octave > 8) return null;
  const moved = setPitch(sheet, at, pitch, pick(event, index));
  const pitches = eventAt(moved, at)!.pitches;
  return { sheet: moved, index: pitches.findIndex((p) => samePitch(p, pitch)) };
}

/** A half step up or down: a sharp, a flat, or the sign taken away. The note stays on its line or space. */
export function alter(sheet: Sheet, at: Place, by: 1 | -1, index?: number): Sheet | null {
  const event = eventAt(sheet, at);
  const old = event?.pitches[event ? pick(event, index) : 0];
  if (!event || !old || Math.abs(old.alter + by) > 2) return null;
  return setPitch(sheet, at, { ...old, alter: old.alter + by }, pick(event, index));
}

/** Another name for the same key of the keyboard, on the next line or space: G sharp or A flat. */
export function otherName(pitch: SpelledNote): SpelledNote | null {
  const midi = spelledToMidi(pitch);
  const names = [1, -1].flatMap((step) => {
    const index = pitch.octave * 7 + LETTERS.indexOf(pitch.letter) + step;
    const letter = LETTERS[((index % 7) + 7) % 7]!;
    const plain = { letter, alter: 0, octave: Math.floor(index / 7) };
    const sign = midi - spelledToMidi(plain);
    return Math.abs(sign) <= 1 ? [{ ...plain, alter: sign }] : [];
  });
  return names[0] ?? null;
}

/** Writes a note under its other name. */
export function rename(sheet: Sheet, at: Place, index?: number): Sheet | null {
  const event = eventAt(sheet, at);
  const old = event?.pitches[event ? pick(event, index) : 0];
  const other = old && otherName(old);
  if (!event || !other) return null;
  const k = pick(event, index);
  if (event.pitches.some((p, i) => i !== k && isOnLine(p, other))) return null;
  return withEvents(
    sheet,
    at,
    sheet.bars[at.bar]!.voices[at.voice]!.map((e, i) =>
      i === at.event
        ? {
            ...e,
            pitches: e.pitches.map((p, j) =>
              j === k ? (p.tie ? { ...other, tie: true } : other) : p,
            ),
          }
        : e,
    ),
  );
}

/** Adds a note to those that sound at the same time, or takes it away when it is there already. */
export function togglePitch(sheet: Sheet, at: Place, pitch: SpelledNote): Sheet {
  return change(sheet, at, (event) => {
    const others = event.pitches.filter((p) => !samePitch(p, pitch));
    if (others.length < event.pitches.length && others.length > 0)
      return { ...event, pitches: others };
    return { ...without(event, 'unseen'), pitches: together(others, untied(pitch)) };
  });
}

/** Makes a note a rest of the same length. Its chord letter stays, its word goes. */
export function toRest(sheet: Sheet, at: Place): Sheet {
  return change(sheet, at, (event) => ({
    pitches: [],
    shape: event.shape,
    ...(event.tuplet ? { tuplet: event.tuplet } : {}),
    ...(event.opens ? { opens: true } : {}),
    ...(event.chord ? { chord: event.chord } : {}),
  }));
}

/**
 * Holds a note on into the next one of the same pitch, or lets go of it
 * again. Null when the next note is another one.
 */
export function toggleTie(sheet: Sheet, at: Place): Sheet | null {
  const event = eventAt(sheet, at);
  if (!event?.pitches.length) return null;
  if (event.pitches.some((p) => p.tie))
    return change(sheet, at, (e) => ({ ...e, pitches: e.pitches.map(untied) }));
  const next = besides(sheet, at, 1);
  const after = next ? eventAt(sheet, next)!.pitches : [];
  const meets = (p: SheetPitch) => after.some((q) => samePitch(p, q));
  if (!event.pitches.some(meets)) return null;
  return change(sheet, at, (e) => ({
    ...e,
    pitches: e.pitches.map((p) => (meets(p) ? { ...p, tie: true } : p)),
  }));
}

/** Writes the same note once more and holds the first into it: a tie, as it is copied from paper. */
export function writeHeld(sheet: Sheet, at: Place, shape: Shape): Edited | null {
  const event = eventAt(sheet, at);
  if (!event?.pitches.length) return null;
  const more = write(sheet, at, { pitches: event.pitches, shape });
  const tied = toggleTie(more.sheet, at);
  return tied && { sheet: tied, at: more.at };
}

// ---- length ---------------------------------------------------------------------------

/** Another length. A whole note is no part of a triplet: it leaves the group it was in. */
export function setShape(sheet: Sheet, at: Place, shape: Shape): Sheet {
  const isOut = shape.base < 2 && !!eventAt(sheet, at)?.tuplet;
  const changed = change(sheet, at, (event) => ({
    ...(isOut ? without(event, 'tuplet', 'opens') : event),
    shape,
  }));
  return isOut ? withEvents(changed, at, opened(changed.bars[at.bar]!.voices[at.voice]!)) : changed;
}

/** A dot, which makes a note half as long again, or no dot. */
export function toggleDot(sheet: Sheet, at: Place): Sheet {
  return change(sheet, at, (event) => ({
    ...event,
    shape: { base: event.shape.base, dots: event.shape.dots ? 0 : 1 },
  }));
}

/**
 * Makes three notes in a row a triplet: this one and the two after it. When
 * they are not there yet, the group is opened and the notes written next go
 * into it. On a note of a group, the group is taken apart.
 */
export function toggleTriplet(sheet: Sheet, at: Place): Sheet {
  const events = sheet.bars[at.bar]!.voices[at.voice]!;
  const group = groupAround(events, at.event);
  if (group)
    return withEvents(
      sheet,
      at,
      events.map((e, i) => {
        if (i < group.from || i > group.to) return e;
        const { tuplet: _, opens: __, ...plain } = e;
        return plain;
      }),
    );
  let to = at.event;
  const mine = () => events.slice(at.event, to + 1).map((e) => ({ ...e, tuplet: TRIPLET }));
  while (!isWhole(mine()) && to + 1 < events.length && !events[to + 1]!.tuplet) to += 1;
  if (!isWhole(mine())) to = at.event;
  return withEvents(
    sheet,
    at,
    events.map((e, i) =>
      i < at.event || i > to
        ? e
        : { ...e, tuplet: TRIPLET, ...(i === at.event ? { opens: true } : {}) },
    ),
  );
}

// ---- letters and words ------------------------------------------------------------------

function without<K extends keyof SheetEvent>(event: SheetEvent, ...keys: K[]): SheetEvent {
  const out = { ...event };
  for (const key of keys) delete out[key];
  return out;
}

/** The chord letter above a note. Empty text takes it away. */
export function setChord(sheet: Sheet, at: Place, chord: string): Sheet {
  return change(sheet, at, (e) => (chord ? { ...e, chord } : without(e, 'chord')));
}

/** The syllable under a note, and whether its word goes on in the next one. */
export function setWord(sheet: Sheet, at: Place, word: string, joined = false): Sheet {
  return change(sheet, at, (e) => {
    const bare = without(e, 'word', 'joined');
    return word ? { ...bare, word, ...(joined ? { joined } : {}) } : bare;
  });
}

/** The signs that say how to play a note, in ABC writing: "!p!", "." and the like. */
export function setSigns(sheet: Sheet, at: Place, signs: string): Sheet {
  return change(sheet, at, (e) => ({ ...without(e, 'signs'), ...(signs ? { signs } : {}) }));
}

// ---- bar lines -----------------------------------------------------------------------------

/** Whether a bar line stands right behind an event. */
export function isAtBarLine(sheet: Sheet, at: Place): boolean {
  const events = sheet.bars[at.bar]!.voices[at.voice]!;
  return at.event === events.length - 1 && at.bar < sheet.bars.length - 1;
}

/** What stands at the beginning of a note, and not at what it is held on into. */
const AT_THE_FIRST = ['chord', 'word', 'joined', 'grace', 'signs', 'says'] as const;

/** Cuts the events of a voice at a time. A note that sounds across it is held on into the second part. */
function cutVoice(
  events: readonly SheetEvent[],
  time: number,
  meter: Meter,
): [SheetEvent[], SheetEvent[]] {
  const first: SheetEvent[] = [];
  const second: SheetEvent[] = [];
  let start = 0;
  for (const event of events) {
    const ticks = eventTicks(event);
    const end = start + ticks;
    if (end <= time + HAIR) first.push(event);
    else if (start >= time - HAIR) second.push(event);
    else {
      const [a, b] = [
        piecesOf(event, start, time - start, meter),
        piecesOf(event, 0, end - time, meter),
      ];
      const isNote = event.pitches.length > 0;
      const held = (e: SheetEvent) =>
        isNote ? { ...e, pitches: e.pitches.map((p) => ({ ...p, tie: true })) } : e;
      first.push(...a.map((e, i) => (i ? without(held(e), ...AT_THE_FIRST) : held(e))));
      second.push(
        ...b.map((e, i) => {
          const later = without(e, ...AT_THE_FIRST);
          return i < b.length - 1 ? held(later) : later;
        }),
      );
    }
    start = end;
  }
  return [first, opened(second)];
}

/** An event as long as it is given time, in as many shapes as that takes. */
function piecesOf(event: SheetEvent, from: number, ticks: number, meter: Meter): SheetEvent[] {
  const { tuplet } = event;
  const shapes = tuplet
    ? shapesFor((ticks * tuplet.n) / tuplet.of)
    : cutAt(from, ticks, meter, event.pitches.length === 0);
  return shapes.map((shape, i) => ({
    ...without(event, 'opens'),
    shape,
    ...(event.opens && i === 0 ? { opens: true } : {}),
  }));
}

/**
 * What is heard of some bars and not printed, their drums and where they go
 * faster or slower, when the bar lines are set anew: one entry for each of
 * them. Both lists of places are counted in ticks from the same beginning.
 */
function unprintedIn(
  bars: readonly SheetBar[],
  starts: readonly number[],
  lines: readonly number[],
): Pick<SheetBar, 'drums' | 'paces'>[] {
  const inTime = <T extends { at: number }>(of: (bar: SheetBar) => readonly T[] | undefined) => {
    const all = bars.flatMap((bar, b) =>
      (of(bar) ?? []).flatMap((one) =>
        one.at < barLength(bar) ? [{ ...one, at: one.at + starts[b]! }] : [],
      ),
    );
    return (from: number, to: number) =>
      all.filter(({ at }) => at >= from && at < to).map((one) => ({ ...one, at: one.at - from }));
  };
  const drumsIn = inTime((bar) => bar.drums);
  const pacesIn = inTime((bar) => bar.paces);
  return lines.map((from, i) => {
    const to = lines[i + 1] ?? Infinity;
    const [drums, paces] = [drumsIn(from, to), pacesIn(from, to)];
    return { ...(drums.length > 0 ? { drums } : {}), ...(paces.length > 0 ? { paces } : {}) };
  });
}

/**
 * Puts a bar line behind the event where the pen stands. At the end of the
 * last bar this begins a new one, which is how the short bar at the beginning
 * of a tune is closed.
 */
export function putBarLine(sheet: Sheet, at: Place): Edited {
  const bar = sheet.bars[at.bar]!;
  const events = bar.voices[at.voice]!;
  const time = startIn(events, at.event + 1);
  if (time <= HAIR || isAtBarLine(sheet, at)) return { sheet, at };
  if (time >= barLength(bar) - HAIR) {
    const grown = withNewBar(sheet, at.bar + 1);
    return { sheet: grown, at: { ...at, bar: at.bar + 1, event: -1 } };
  }
  return { sheet: cutBar(sheet, at.bar, time), at };
}

const same = (id: number) => id;

/** A page with one more bar line: a bar becomes two at a time inside it. */
export function cutBar(sheet: Sheet, index: number, time: number): Sheet {
  const bar = sheet.bars[index]!;
  const { meter } = inForce(sheet)[index]!;
  const parts = bar.voices.map((voice) => cutVoice(voice, time, meter));
  const { closes, double, drums: _drums, paces: _paces, ...opening } = bar;
  const [before, behind] = unprintedIn([bar], [0], [0, time]);
  const first: SheetBar = { ...opening, voices: parts.map(([a]) => a), ...before };
  const second: SheetBar = {
    id: freshId(sheet),
    voices: parts.map(([, b]) => b),
    ...behind,
    ...(closes ? { closes } : {}),
    ...(double ? { double } : {}),
  };
  return {
    ...sheet,
    bars: [...sheet.bars.slice(0, index), first, second, ...sheet.bars.slice(index + 1)],
    ...waysMoved(sheet, same, (id) => (id === bar.id ? second.id : id)),
  };
}

/** Takes away the bar line behind a bar. Null where something changes at it that a bar cannot change in its middle. */
export function takeBarLine(sheet: Sheet, index: number): Sheet | null {
  const bar = sheet.bars[index];
  const next = sheet.bars[index + 1];
  if (!bar || !next || next.key || next.meter || next.clefs || next.opens || next.ending)
    return null;
  if (bar.closes || bar.double) return null;
  const length = barLength(bar);
  const { meter } = inForce(sheet)[index]!;
  const joined: SheetBar = {
    ...bar,
    voices: bar.voices.map((voice, v) => {
      const after = next.voices[v]!;
      const missing = length - voiceTicks(voice);
      if (missing <= HAIR || after.length === 0) return [...voice, ...after];
      const rests = cutAt(length - missing, missing, meter, true);
      const isHidden = voice.length === 0 || voice.some((e) => e.unseen);
      return [
        ...voice,
        ...rests.map((shape) => ({ pitches: [], shape, ...(isHidden ? { unseen: true } : {}) })),
        ...after,
      ];
    }),
    ...unprintedIn([bar, next], [0, length], [0])[0],
    ...(next.closes ? { closes: true } : {}),
    ...(next.double ? { double: true } : {}),
  };
  const now = (id: number) => (id === next.id ? bar.id : id);
  return {
    ...sheet,
    bars: [...sheet.bars.slice(0, index), joined, ...sheet.bars.slice(index + 2)],
    ...waysMoved(sheet, now, now),
  };
}

/** Begins or ends a repeated passage at a bar, or takes the sign away. */
export function toggleRepeat(sheet: Sheet, index: number, side: 'opens' | 'closes'): Sheet {
  const { [side]: had, ...bar } = sheet.bars[index]!;
  return withBar(sheet, index, had ? bar : { ...bar, [side]: true });
}

/** The bracket that says which time through a bar is played: "1", "2", or none. */
export function setEnding(sheet: Sheet, index: number, ending: string): Sheet {
  const { ending: _, ...bar } = sheet.bars[index]!;
  return withBar(sheet, index, ending ? { ...bar, ending } : bar);
}

// ---- the head of the page --------------------------------------------------------------------

/** Another time signature. Where all bars kept to the old one, the bar lines are set anew. */
export function setMeter(sheet: Sheet, meter: Meter): Sheet {
  if (sameMeter(sheet.meter, meter)) return sheet;
  const full = meterTicks(sheet.meter);
  const inner = sheet.bars.slice(hasPickup(sheet) ? 1 : 0, -1);
  const isRegular =
    sheet.bars.every((bar) => !bar.meter) &&
    inner.every((bar) => Math.abs(barLength(bar) - full) <= HAIR);
  const next = { ...sheet, meter };
  if (!isRegular) return next;
  const isShort = sheet.bars.length > 1 && hasPickup(sheet);
  return barsAnew(next, isShort ? barLength(sheet.bars[0]!) % meterTicks(meter) : 0);
}

/**
 * Sets all bar lines anew: the first after `pickup`, the others each a bar
 * further on. Notes across a new line are held into the next bar. Repeat signs
 * and other marks go to the line that is nearest.
 */
export function barsAnew(sheet: Sheet, pickup: number): Sheet {
  const full = meterTicks(sheet.meter);
  const starts: number[] = [];
  let total = 0;
  for (const bar of sheet.bars) {
    starts.push(total);
    total += barLength(bar);
  }
  if (total <= HAIR) return sheet;
  const lines = [0];
  for (let at = pickup > HAIR ? pickup : full; at < total - HAIR; at += full) lines.push(at);
  /** Every voice in one piece, with rests where it is silent. */
  const whole = sheet.voices.map((_, v) =>
    sheet.bars.flatMap((bar) => {
      const events = bar.voices[v]!;
      const missing = barLength(bar) - voiceTicks(events);
      if (missing <= HAIR) return events;
      return [
        ...events,
        ...cutAt(voiceTicks(events), missing, sheet.meter, true).map((shape) => ({
          pitches: [],
          shape,
          unseen: true,
        })),
      ];
    }),
  );
  const cut = whole.map((events) => {
    const bars: SheetEvent[][] = [];
    let rest: SheetEvent[] = events;
    for (let i = 1; i < lines.length; i += 1) {
      const [first, second] = cutVoice(rest, lines[i]! - lines[i - 1]!, sheet.meter);
      bars.push(first);
      rest = second;
    }
    return [...bars, rest];
  });
  const id = freshId(sheet);
  const unprinted = unprintedIn(sheet.bars, starts, lines);
  const bars: SheetBar[] = lines.map((_, b) => ({
    id: id + b,
    voices: cut.map((voice) => voice[b]!),
    ...unprinted[b],
  }));
  const nearest = (at: number, list: readonly number[]) =>
    list.reduce((best, x, i) => (Math.abs(x - at) < Math.abs(list[best]! - at) ? i : best), 0);
  const ends = [...lines.slice(1), total];
  const firsts = new Map<number, number>();
  const lasts = new Map<number, number>();
  sheet.bars.forEach((bar, b) => {
    const { opens, closes, ending, double, key, clefs } = bar;
    const first = nearest(starts[b]!, lines);
    const last = nearest(starts[b]! + barLength(bar), ends);
    firsts.set(bar.id, id + first);
    lasts.set(bar.id, id + last);
    bars[first] = {
      ...bars[first]!,
      ...(opens ? { opens } : {}),
      ...(ending ? { ending } : {}),
      ...(key ? { key } : {}),
      ...(clefs ? { clefs } : {}),
    };
    bars[last] = { ...bars[last]!, ...(closes ? { closes } : {}), ...(double ? { double } : {}) };
  });
  const moved = waysMoved(
    sheet,
    (one) => firsts.get(one) ?? one,
    (one) => lasts.get(one) ?? one,
  );
  return { ...sheet, bars, ...moved };
}

/** Another key. What sounds stays, and gets the names that the new key gives it. */
export function setKey(sheet: Sheet, key: SheetKey): Sheet {
  if (sameKey(sheet.key, key)) return sheet;
  const isSame = signatureOf(sheet.key) === signatureOf(key);
  const next = { ...sheet, key };
  return isSame ? next : named(next);
}

/** Names all notes of a sheet anew, by the keys that are in force. */
export function named(sheet: Sheet): Sheet {
  const holds = inForce(sheet);
  const all: Nameless[] = [];
  const mine = new Map<SheetPitch, Nameless>();
  let start = 0;
  const last = sheet.voices.map((): Nameless[] => []);
  sheet.bars.forEach((bar, b) => {
    bar.voices.forEach((events, v) => {
      let at = start;
      for (const event of events) {
        const end = at + eventTicks(event);
        const notes = event.pitches.map((pitch): Nameless => {
          const note = { midi: spelledToMidi(pitch), start: at, end, key: holds[b]!.key };
          mine.set(pitch, note);
          return note;
        });
        for (const before of last[v]!) {
          const [next] = [...notes].sort(
            (x, y) => Math.abs(x.midi - before.midi) - Math.abs(y.midi - before.midi),
          );
          if (next) before.next = next;
        }
        if (notes.length) last[v] = notes;
        all.push(...notes);
        at = end;
      }
    });
    start += barLength(bar);
  });
  const names = namesFor(all);
  return {
    ...sheet,
    bars: sheet.bars.map((bar, b) => ({
      ...bar,
      voices: bar.voices.map((events) =>
        events.map((event) => ({
          ...event,
          pitches: event.pitches
            .map((pitch): SheetPitch => {
              const note = mine.get(pitch)!;
              const name = placed(note.midi, names.get(note)!);
              return pitch.tie ? { ...name, tie: true } : name;
            })
            .reduce<SheetPitch[]>(together, []),
          ...(event.grace
            ? { grace: spellLine(event.grace.map(spelledToMidi), holds[b]!.key) }
            : {}),
        })),
      ),
    })),
  };
}

/** The clef of a voice from the beginning on. The notes keep their sound. */
export function setClef(sheet: Sheet, voice: number, clef: SheetClef): Sheet {
  const { staff } = sheet.voices[voice]!;
  const old = sheet.voices[voice]!.clef;
  if (old === clef) return sheet;
  const up = (clef === 'treble-8' ? 1 : 0) - (old === 'treble-8' ? 1 : 0);
  const isHere = (v: number) => sheet.voices[v]!.staff === staff;
  return {
    ...sheet,
    voices: sheet.voices.map((v, i) => (isHere(i) ? { ...v, clef } : v)),
    bars: up
      ? sheet.bars.map((bar) => ({
          ...bar,
          voices: bar.voices.map((events, v) =>
            isHere(v)
              ? events.map((e) => ({
                  ...e,
                  pitches: e.pitches.map((p) => ({ ...p, octave: p.octave + up })),
                }))
              : events,
          ),
        }))
      : sheet.bars,
  };
}
