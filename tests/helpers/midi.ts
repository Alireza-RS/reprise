// Writes MIDI files for the tests: exactly in time, as notation programs do,
// or a little beside it, as hands do.

import { dice } from '../../src/engine/random';
import { TICKS_PER_QUARTER, beatTicksFor } from '../../src/engine/score/score';
import { beatIsThree } from '../../src/engine/score/spell';
import {
  barLength,
  eventTicks,
  hasPickup,
  inForce,
  meterTicks,
  plainMode,
  sameMeter,
  signatureOf,
  sounding,
  type Sheet,
} from '../../src/engine/score/sheet';

export interface Take {
  perQuarter?: number;
  /** How much of its time each note is held. */
  gate?: number;
  /** How far notes stray from their places, as a part of a quarter note (one standard deviation). */
  stray?: number;
  /**
   * How the notes before the first full bar are marked: by a time signature of their own, by rests
   * that fill their bar, or not at all.
   */
  pickup?: 'signature' | 'rests' | 'unsaid';
  /** Bars of silence before it begins. */
  wait?: number;
  /** All voices in one track. */
  oneTrack?: boolean;
  /** Says nothing about the key, or C major as many programs do when nobody has set one. */
  key?: 'unsaid' | 'unset';
  /** Long and short in place of two even halves of a beat. */
  swing?: boolean;
  /** The sound of each voice, by its number. */
  programs?: readonly number[];
  names?: readonly string[];
  seed?: number;
}

const text = (s: string) => [...new TextEncoder().encode(s)];

/** A number in groups of seven bits, the first ones marked. */
export function long(value: number): number[] {
  const out = [value & 127];
  for (let rest = value >> 7; rest > 0; rest >>= 7) out.unshift((rest & 127) | 128);
  return out;
}

export interface Happening {
  at: number;
  bytes: readonly number[];
  /** At the same time: what comes first. */
  rank?: number;
}

export function track(happenings: readonly Happening[]): number[] {
  const sorted = [...happenings].sort((a, b) => a.at - b.at || (a.rank ?? 0) - (b.rank ?? 0));
  let last = 0;
  const inside = sorted.flatMap(({ at, bytes }) => {
    const wait = Math.max(0, Math.round(at) - last);
    last += wait;
    return [...long(wait), ...bytes];
  });
  inside.push(0, 0xff, 0x2f, 0);
  const size = inside.length;
  return [
    ...text('MTrk'),
    size >>> 24,
    (size >> 16) & 255,
    (size >> 8) & 255,
    size & 255,
    ...inside,
  ];
}

export function midiFile(tracks: readonly (readonly number[])[], perQuarter = 480): Uint8Array {
  const head = [0, 0, 0, 6, 0, tracks.length > 1 ? 1 : 0, 0, tracks.length];
  return Uint8Array.from([
    ...text('MThd'),
    ...head,
    perQuarter >> 8,
    perQuarter & 255,
    ...tracks.flat(),
  ]);
}

export const meta = (type: number, inside: readonly number[]) => [
  0xff,
  type,
  ...long(inside.length),
  ...inside,
];
export const named = (name: string) => meta(3, text(name));

/** A sheet as a file, played as `take` says. */
export function midiOf(sheet: Sheet, take: Take = {}): Uint8Array {
  const perQuarter = take.perQuarter ?? 480;
  const roll = dice(take.seed ?? 1);
  const bell = () => Math.sqrt(-2 * Math.log(1 - roll())) * Math.cos(2 * Math.PI * roll());
  const holds = inForce(sheet);
  const starts: number[] = [];
  let sum = 0;
  for (const bar of sheet.bars) {
    starts.push(sum);
    sum += barLength(bar);
  }
  const full = meterTicks(sheet.meter);
  const short = hasPickup(sheet) ? barLength(sheet.bars[0]!) : 0;
  const pickup = take.pickup ?? 'signature';
  const lead = (take.wait ?? 0) * full + (short && pickup === 'rests' ? full - short : 0);
  const ticks = (at: number) => ((at + lead) * perQuarter) / TICKS_PER_QUARTER;
  const beat = beatTicksFor(sheet.meter);
  const swung = (at: number) => {
    if (!take.swing || beatIsThree(sheet.meter)) return at;
    // Counted from the first bar line on, which the notes before it lead up to.
    const place = (at - short) / TICKS_PER_QUARTER;
    const part = place - Math.floor(place);
    const late = part < 0.5 ? part * (4 / 3) : 2 / 3 + (part - 0.5) * (2 / 3);
    return at + (late - part) * TICKS_PER_QUARTER;
  };

  const head: Happening[] = [{ at: 0, bytes: named(sheet.title) }];
  const speed = (at: number, times: number) => {
    const micros = Math.round(60e6 / (((sheet.tempo ?? 90) * times * beat) / TICKS_PER_QUARTER));
    head.push({ at, bytes: meta(0x51, [micros >> 16, (micros >> 8) & 255, micros & 255]) });
  };
  speed(0, 1);
  sheet.bars.forEach((bar, b) =>
    bar.paces?.forEach(({ at, times }) => speed(ticks(starts[b]! + at), times)),
  );
  const signature = (at: number, num: number, den: number) =>
    head.push({ at, bytes: meta(0x58, [num, Math.log2(den), 24, 8]) });
  if (short && pickup === 'signature') {
    signature(0, short / (TICKS_PER_QUARTER / 4), 16);
    signature(ticks(short), sheet.meter.num, sheet.meter.den);
  } else signature(0, sheet.meter.num, sheet.meter.den);
  holds.forEach(({ meter, key }, b) => {
    const before = holds[b - 1];
    const at = b === 0 ? 0 : ticks(starts[b]!);
    if (before && !sameMeter(before.meter, meter)) signature(at, meter.num, meter.den);
    const sharps = signatureOf(key);
    if (!take.key && (!before || signatureOf(before.key) !== sharps))
      head.push({
        at,
        bytes: meta(0x59, [(sharps + 256) % 256, plainMode(key.mode) === 'minor' ? 1 : 0]),
      });
  });

  if (take.key === 'unset') head.push({ at: 0, bytes: meta(0x59, [0, 0]) });

  const channelOf = (v: number) => (v >= 9 ? v + 1 : v) % 16;
  const lines: Happening[][] = sheet.voices.map((voice, v) => [
    { at: 0, bytes: named(take.names?.[v] ?? voice.name) },
    { at: 0, bytes: [0xc0 | channelOf(v), take.programs?.[v] ?? 0] },
  ]);
  for (const note of sounding(sheet)) {
    const from = swung(note.start);
    const to = swung(note.start + note.dur);
    const at = Math.max(0, ticks(from) + bell() * (take.stray ?? 0) * perQuarter);
    const held = ((to - from) * (take.gate ?? 1) * perQuarter) / TICKS_PER_QUARTER;
    const end = Math.max(at + 1, at + held + bell() * (take.stray ?? 0) * perQuarter);
    const channel = channelOf(note.voice);
    lines[note.voice]!.push(
      { at, bytes: [0x90 | channel, note.midi, 80], rank: 2 },
      { at: end, bytes: [0x80 | channel, note.midi, 0], rank: 1 },
    );
  }
  sheet.bars.forEach((bar, b) =>
    bar.voices.forEach((events, v) => {
      let at = starts[b]!;
      for (const event of events) {
        if (event.word)
          lines[v]!.push({
            at: ticks(swung(at)),
            bytes: meta(5, text(`${event.word}${event.joined ? '-' : ''}`)),
            rank: 0,
          });
        at += eventTicks(event);
      }
    }),
  );
  return take.oneTrack
    ? midiFile([track([...head, ...lines.flatMap((line) => line.slice(1))])], perQuarter)
    : midiFile([track(head), ...lines.map(track)], perQuarter);
}
