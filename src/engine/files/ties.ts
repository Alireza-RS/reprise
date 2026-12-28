// A note may be held for longer than its shape says: a curve leads from it to
// the next one at the same height. In a file that next one may stand in another
// voice of the same player, as where a note of a run goes on sounding under
// the rest of the run. The page of a song knows curves within a voice only, and
// a note without one is struck again. So one of the two moves over to the other.

import { spelledToMidi } from '../music/notes';
import { HAIR } from '../score/score';
import { HOLDS_FOR, HOLDS_ON } from '../score/asks';
import { eventTicks, type SheetEvent, type SheetPitch } from '../score/sheet';
import { gap, type Placed } from './filesong';
import type { PartReading, Reading } from './reading';

const isAt = (a: number, b: number) => Math.abs(a - b) <= HAIR;
const isSameKey = (a: SheetPitch, b: SheetPitch) => spelledToMidi(a) === spelledToMidi(b);

/** An event of a voice, and the bar in which it stands. */
interface Stand {
  voice: Reading;
  bar: number;
  placed: Placed;
}

const listOf = (voice: Reading, bar: number): Placed[] => {
  const list = voice.bars.get(bar) ?? [];
  voice.bars.set(bar, list);
  return list;
};

/** Whether a note could stand in a voice from one place to another: the voice rests there, or has a chord just as long. */
function roomFor(voice: Reading, bar: number, at: number, { pitches, ...as }: SheetEvent) {
  const end = at + eventTicks(as);
  const there = (voice.bars.get(bar) ?? []).filter(
    (one) => one.at < end - HAIR && one.at + eventTicks(one.event) > at + HAIR,
  );
  const [one] = there;
  if (!one) return { rest: null, chord: null };
  const from = one.at;
  const to = one.at + eventTicks(one.event);
  const isAsLong = isAt(from, at) && isAt(to, end);
  if (there.length > 1) return null;
  if (one.event.pitches.length > 0)
    return isAsLong && !one.event.pitches.some((p) => isSameKey(p, pitches[0]!))
      ? { rest: null, chord: one }
      : null;
  return isAsLong || (!one.event.tuplet && from <= at + HAIR && to >= end - HAIR)
    ? { rest: one, chord: null }
    : null;
}

/** Puts a note there. What is left of a rest stays. */
function putIn(voice: Reading, bar: number, at: number, event: SheetEvent): boolean {
  const room = roomFor(voice, bar, at, event);
  if (!room) return false;
  const { rest, chord } = room;
  if (chord) {
    const pitches = [...chord.event.pitches, ...event.pitches];
    pitches.sort((a, b) => spelledToMidi(a) - spelledToMidi(b));
    chord.event = { ...chord.event, pitches };
    return true;
  }
  const list = listOf(voice, bar);
  if (rest) {
    list.splice(list.indexOf(rest), 1);
    const left = (from: number, to: number) => {
      let place = from;
      for (const { unseen: _, ...one } of to - from > HAIR ? gap(to - from) : []) {
        list.push({ at: place, event: rest.event.unseen ? { ...one, unseen: true } : one });
        place += eventTicks(one);
      }
    };
    left(rest.at, at);
    left(at + eventTicks(event), rest.at + eventTicks(rest.event));
  }
  const { shape, tuplet, opens } = rest?.event.tuplet ? { ...event, ...rest.event } : event;
  const { pitches } = event;
  list.push({
    at,
    event: { pitches, shape, ...(tuplet ? { tuplet } : {}), ...(opens ? { opens } : {}) },
  });
  list.sort((a, b) => a.at - b.at);
  return true;
}

/** Takes a note out of its chord. Where it was the only one there is a rest that is not printed. */
function takeOut(placed: Placed, pitch: SheetPitch): void {
  const { event } = placed;
  const pitches = event.pitches.filter((p) => p !== pitch);
  const { shape, tuplet, opens } = event;
  placed.event = pitches.length
    ? { ...event, pitches }
    : {
        pitches,
        shape,
        unseen: true,
        ...(tuplet ? { tuplet } : {}),
        ...(opens ? { opens } : {}),
      };
}

/** Brings together what is held from one voice of a part into another. */
export function joinVoices(part: PartReading, lengths: readonly number[]): void {
  const { held } = part;
  const voices = [...part.voices.values()];
  if (held.size === 0 || voices.length < 2) return;
  /** The place at which something ends, and what begins there in a voice. */
  const after = ({ bar, placed }: Omit<Stand, 'voice'>) => {
    const at = placed.at + eventTicks(placed.event);
    return isAt(at, lengths[bar] ?? 0) ? { bar: bar + 1, at: 0 } : { bar, at };
  };
  const begins = (voice: Reading, { bar, at }: { bar: number; at: number }) =>
    voice.bars.get(bar)?.find((one) => isAt(one.at, at));
  const goesOn = (one: Placed | undefined, pitch: SheetPitch) =>
    one?.event.pitches.find((p) => held.has(p) && isSameKey(p, pitch));
  /** The note as it is struck and all that is held onto it up to here, in one voice. */
  const chainTo = (stand: Stand, pitch: SheetPitch) => {
    const chain = [{ ...stand, pitch }];
    while (held.has(chain[0]!.pitch)) {
      const { voice, bar, placed, pitch: now } = chain[0]!;
      const from = placed.at > HAIR ? bar : bar - 1;
      const before = voice.bars
        .get(from)
        ?.find((one) => begins(voice, after({ bar: from, placed: one })) === placed);
      const its = before?.event.pitches.find((p) => p.tie && isSameKey(p, now));
      if (!before || !its) return null;
      chain.unshift({ voice, bar: from, placed: before, pitch: its });
    }
    return chain;
  };
  const last = Math.max(...voices.flatMap(({ bars }) => [...bars.keys()]));
  for (let bar = 0; bar <= last; bar += 1)
    for (const voice of voices)
      // (The list may grow while it is gone through: what is held may be held on.)
      for (const placed of voice.bars.get(bar)?.sort((a, b) => a.at - b.at) ?? [])
        for (const pitch of placed.event.pitches.filter((p) => p.tie)) {
          const next = after({ bar, placed });
          if (goesOn(begins(voice, next), pitch)) continue;
          const other = voices.find((one) => one !== voice && goesOn(begins(one, next), pitch));
          if (!other) continue;
          const there = begins(other, next)!;
          const its = goesOn(there, pitch)!;
          // Its end comes over to where it was struck, if there is room for it.
          const { grace: _g, word: _w, joined: _j, signs: _s, chord: _c, ...bare } = there.event;
          const end = { ...its };
          held.add(end);
          if (putIn(voice, next.bar, next.at, { ...bare, pitches: [end] })) {
            takeOut(there, its);
            continue;
          }
          // Else the voice that holds it strikes it as well.
          const chain = chainTo({ voice, bar, placed }, pitch);
          const isFree = chain?.every((one) =>
            roomFor(other, one.bar, one.placed.at, { ...one.placed.event, pitches: [pitch] }),
          );
          if (!chain || !isFree) continue;
          const isInChords = chain.every((one) => one.placed.event.pitches.length > 1);
          for (const one of chain) {
            const { shape, tuplet } = one.placed.event;
            const copy = { ...one.pitch };
            if (held.has(one.pitch)) held.add(copy);
            const event = { pitches: [copy], shape, ...(tuplet ? { tuplet } : {}) };
            putIn(other, one.bar, one.placed.at, event);
            if (isInChords) takeOut(one.placed, one.pitch);
          }
        }
}

/** The last time that a voice struck a key before a moment, if that was not long ago: whether a curve leads on from there, and to where. */
function strokeBefore(voice: Reading, starts: readonly number[], at: number, midi: number) {
  for (let bar = starts.findLastIndex((start) => start < at - HAIR); bar >= 0; bar -= 1) {
    const last = voice.bars
      .get(bar)
      ?.findLast(
        (one) =>
          starts[bar]! + one.at < at - HAIR &&
          one.event.pitches.some((p) => spelledToMidi(p) === midi),
      );
    const begins = starts[bar]! + (last?.at ?? 0);
    if (at - begins > HOLDS_FOR + HAIR) return null;
    if (last)
      return {
        ties: last.event.pitches.some((p) => p.tie && spelledToMidi(p) === midi),
        ends: begins + eventTicks(last.event),
      };
  }
  return null;
}

/**
 * A chord may be broken and held: its notes come one after the other, each goes on sounding, and at last
 * they stand together. Or little notes before it are held into it. Curves lead there over other notes, and
 * no page of a song knows such: the chord gets a sign that says so (HOLDS_ON). Only where that is true of
 * all its notes that came just before.
 */
export function holdBroken({ held, voices }: PartReading, starts: readonly number[]): void {
  const all = [...voices.values()];
  const events = (voice: Reading) =>
    [...voice.bars].flatMap(([bar, list]) =>
      list.sort((a, b) => a.at - b.at).map((placed) => ({ bar, placed })),
    );
  // Where the notes came in another voice of the staff, what is held of the chord goes over to it.
  for (const voice of all)
    for (const { bar, placed } of events(voice))
      for (const pitch of placed.event.pitches.filter((p) => held.has(p))) {
        const [at, midi] = [starts[bar]! + placed.at, spelledToMidi(pitch)];
        const { grace, word: _w, joined: _j, signs: _s, chord: _c, ...bare } = placed.event;
        if (grace?.some((one) => spelledToMidi(one) === midi)) continue;
        if (strokeBefore(voice, starts, at, midi)?.ties) continue;
        const from = all.find(
          (one) =>
            one !== voice && one.staff === voice.staff && strokeBefore(one, starts, at, midi)?.ties,
        );
        const end = { ...pitch };
        if (!from || !putIn(from, bar, placed.at, { ...bare, pitches: [end] })) continue;
        held.add(end);
        takeOut(placed, pitch);
      }
  for (const voice of all)
    for (const { bar, placed } of events(voice)) {
      const { pitches, grace = [], signs = '' } = placed.event;
      const at = starts[bar]! + placed.at;
      const little = new Set(grace.map(spelledToMidi));
      const byLittle = pitches.some((pitch) => little.has(spelledToMidi(pitch)));
      const cameBefore = pitches.flatMap((pitch) => {
        const midi = spelledToMidi(pitch);
        const last = strokeBefore(voice, starts, at, midi);
        if (last?.ties && isAt(last.ends, at)) return [];
        if (byLittle) return little.has(midi) ? [held.has(pitch)] : [];
        return last ? [last.ties && held.has(pitch)] : [];
      });
      if (cameBefore.length > 0 && cameBefore.every(Boolean))
        placed.event = { ...placed.event, signs: `${HOLDS_ON}${signs}` };
    }
}

/**
 * Takes away a curve that begins at a note but does not end at the next. Some
 * files have such: then the next note is struck again although it is the same.
 */
export function closeCurves(voice: Reading, held: ReadonlySet<SheetPitch>): void {
  const line = [...voice.bars.keys()]
    .sort((a, b) => a - b)
    .flatMap((b) => voice.bars.get(b)!.sort((x, y) => x.at - y.at));
  line.forEach((placed, i) => {
    const next = line[i + 1]?.event.pitches ?? [];
    const leads = (p: SheetPitch) =>
      next.some((n) => spelledToMidi(n) === spelledToMidi(p) && held.has(n));
    if (placed.event.pitches.some((p) => p.tie && !leads(p)))
      placed.event = {
        ...placed.event,
        pitches: placed.event.pitches.map((p) => {
          const { tie: _tie, ...struck } = p;
          return p.tie && !leads(p) ? struck : p;
        }),
      };
  });
}
