// Made-up sheets of music, as strange as they can be: every shape, tie,
// triplet, repeat and change of key somewhere among them. No tune in them was
// ever written by anybody.

import { LETTERS, spelledToMidi, type SpelledNote } from '../../src/engine/music/notes';
import { dice } from '../../src/engine/random';
import { HAIR, beatTicksFor } from '../../src/engine/score/score';
import {
  barLength,
  eventTicks,
  keyWith,
  meterTicks,
  shapeTicks,
  voiceTicks,
  type Base,
  type Meter,
  type ModeName,
  type Sheet,
  type SheetBar,
  type SheetClef,
  type SheetEvent,
  type SheetPitch,
  type SheetVoice,
  type Tuplet,
} from '../../src/engine/score/sheet';
import { beatIsThree, shapesFor } from '../../src/engine/score/spell';

const METERS: readonly Meter[] = [
  { num: 4, den: 4 },
  { num: 3, den: 4 },
  { num: 2, den: 4 },
  { num: 6, den: 8 },
  { num: 2, den: 2 },
  { num: 5, den: 4 },
  { num: 12, den: 8 },
  { num: 7, den: 8 },
  { num: 3, den: 8 },
];
const MODES: readonly ModeName[] = [
  'major',
  'minor',
  'dorian',
  'mixolydian',
  'lydian',
  'phrygian',
  'locrian',
];
const TUPLETS: readonly (Tuplet & { base: Base })[] = [
  { n: 3, of: 2, base: 8 },
  { n: 3, of: 2, base: 4 },
  { n: 3, of: 2, base: 16 },
  { n: 5, of: 4, base: 16 },
  { n: 6, of: 4, base: 16 },
  { n: 7, of: 4, base: 16 },
];
const SMALLEST = shapeTicks({ base: 64, dots: 0 });
const WORDS = ['la', 'lo', 'sa', 'mi', 'ru', 'o', 'ben', 'ta'];
const CHORDS = ['C', 'G7', 'Am', 'F', 'Bb', 'D/F#', 'Em7'];

/** What a made-up sheet may have in it. Everything, unless told otherwise. */
export interface Making {
  voices?: number;
  bars?: number;
  /** Triplets and the like only where a beat begins, and none where beats fall into three. */
  onBeat?: boolean;
}

/** A sheet decided by chance, the same one for the same seed. */
export function madeUpSheet(seed: number, making: Making = {}): Sheet {
  const roll = dice(seed);
  const upTo = (n: number) => Math.floor(roll() * n);
  const pick = <T>(list: readonly T[]) => list[upTo(list.length)]!;
  const chance = (p: number) => roll() < p;
  const key = () => keyWith(upTo(15) - 7, pick(MODES));
  const count = making.voices ?? 1 + (chance(0.5) ? upTo(4) : 0);
  const staves = count === 1 ? 1 : 1 + upTo(Math.min(2, count));
  const voices: SheetVoice[] = Array.from({ length: count }, (_, v) => {
    const staff = v % staves;
    return { staff, clef: pick<SheetClef>(['treble', 'bass', 'treble-8']), name: '' };
  }).sort((a, b) => a.staff - b.staff);
  // Voices on one staff are read in the clef of the first of them.
  for (const voice of voices) voice.clef = voices.find((v) => v.staff === voice.staff)!.clef;

  const meter = pick(METERS);
  let now = meter;
  const bars: SheetBar[] = [];
  const length = making.bars ?? 1 + upTo(9);
  const pickup = length > 1 && chance(0.3);
  const note = (clef: SheetClef): SheetPitch => ({
    letter: pick(LETTERS),
    alter: chance(0.75) ? 0 : pick([-1, 1, -1, 1, 0, 2, -2]),
    octave: (clef === 'bass' ? 2 : 4) + upTo(3) - (chance(0.1) ? 1 : 0),
  });

  for (let b = 0; b < length; b += 1) {
    const change = b > 0 && chance(0.12) ? pick(METERS) : null;
    if (change) now = change;
    const full = meterTicks(now);
    const ticks = b === 0 && pickup ? full / 2 : full;
    const lines = voices.map((voice, v) => {
      const events: SheetEvent[] = [];
      let left = ticks;
      // A voice below the first may leave the page before the bar is over.
      const stops = v > 0 && chance(0.2) ? ticks / 2 : 0;
      while (left > stops + HAIR) {
        const wanted = chance(0.15) ? pick(TUPLETS) : null;
        const group = !wanted || !making.onBeat || startsBeat(ticks - left, wanted) ? wanted : null;
        const span = group
          ? eventTicks({ shape: { base: group.base, dots: 0 }, tuplet: group }) * group.n
          : 0;
        if (group && span <= left + HAIR) {
          for (let n = 0; n < group.n; n += 1) {
            const { base, n: many, of } = group;
            const long = n + 1 < group.n && chance(0.2);
            events.push({
              ...oneOf(voice.clef),
              shape: { base: long ? ((base / 2) as Base) : base, dots: 0 },
              tuplet: { n: many, of },
              ...(n === 0 ? { opens: true } : {}),
            });
            if (long) n += 1;
          }
          left -= span;
          continue;
        }
        const shape = chance(0.05)
          ? shapesFor(left)[0]!
          : {
              base: pick<Base>([1, 2, 4, 4, 4, 8, 8, 8, 16, 32]),
              dots: chance(0.2) ? (1 as const) : chance(0.03) ? (2 as const) : (0 as const),
            };
        // What is left of the bar has to be something that can be written.
        const after = (left - eventTicks({ shape })) / SMALLEST;
        if (after < -0.01 || Math.abs(after - Math.round(after)) > 0.01) continue;
        events.push({ ...oneOf(voice.clef), shape });
        left -= eventTicks({ shape });
      }
      return events;
    });
    bars.push({ id: b, voices: lines, ...(change ? { meter: change } : {}) });
  }

  /** Whether a group that begins at this place of the bar begins with a beat, or a long one with every second beat. */
  function startsBeat(at: number, group: Tuplet & { base: Base }): boolean {
    if (beatIsThree(now)) return false;
    const full = meterTicks(now);
    const beat = beatTicksFor(now) * (group.base === 4 ? 2 : 1);
    const times = (bars.length === 0 && pickup ? full / 2 + at : at) / beat;
    return Math.abs(times - Math.round(times)) < 0.001;
  }

  function oneOf(clef: SheetClef): Pick<SheetEvent, 'pitches' | 'unseen'> {
    if (chance(0.12)) return { pitches: [], ...(chance(0.2) ? { unseen: true } : {}) };
    const many = chance(0.25) ? 2 + upTo(3) : 1;
    const pitches: SheetPitch[] = [];
    for (let i = 0; i < many; i += 1) {
      const next = note(clef);
      const midi = spelledToMidi(next);
      // One key once, and one place on the staff once.
      const same = (p: SpelledNote) =>
        spelledToMidi(p) === midi || (p.letter === next.letter && p.octave === next.octave);
      if (!pitches.some(same)) pitches.push(next);
    }
    return { pitches: pitches.sort((a, z) => spelledToMidi(a) - spelledToMidi(z)) };
  }

  // Ties, words, chord letters, little notes and signs, over the whole length of a voice.
  const dressed = bars.map((bar) => ({ ...bar, voices: bar.voices.map((v) => [...v]) }));
  voices.forEach((voice, v) => {
    const wordy = chance(0.4);
    const flat = dressed.flatMap((bar, b) => bar.voices[v]!.map((_, e) => [b, e] as const));
    flat.forEach(([b, e], i) => {
      const line = dressed[b]!.voices[v]!;
      const after = flat[i + 1];
      const event = line[e]!;
      const extra: { -readonly [K in keyof SheetEvent]?: SheetEvent[K] } = {};
      if (v === 0 && chance(0.2)) extra.chord = pick(CHORDS);
      if (event.pitches.length > 0) {
        if (wordy && chance(0.8)) {
          extra.word = pick(WORDS);
          if (after && chance(0.3)) extra.joined = true;
        }
        if (chance(0.05)) extra.grace = [note(voice.clef)];
        if (chance(0.05))
          extra.signs = pick(['!trill!', '!fermata!', '!accent!', '.', '!3!', '.!accent!']);
        // Some of its notes are held into the next one, which then has to have them.
        const next = after && dressed[after[0]]!.voices[v]![after[1]]!;
        const leaves = after && after[0] !== b && voiceTicks(line) < barLength(dressed[b]!) - HAIR;
        if (next && next.pitches.length > 0 && !leaves && chance(0.2)) {
          const held = event.pitches.filter(() => chance(0.6));
          const rest = next.pitches.filter(
            (p) =>
              !held.some(
                (h) =>
                  spelledToMidi(h) === spelledToMidi(p) ||
                  (h.letter === p.letter && h.octave === p.octave),
              ),
          );
          const kept = held.map(({ tie: _tie, ...p }) => p);
          dressed[after![0]]!.voices[v]![after![1]] = {
            ...next,
            pitches: [...kept, ...rest].sort((a, z) => spelledToMidi(a) - spelledToMidi(z)),
          };
          extra.pitches = event.pitches.map((p) => (held.includes(p) ? { ...p, tie: true } : p));
        } else if (!leaves && chance(0.05)) {
          // A curve that leads to nothing, as files have it now and then.
          extra.pitches = event.pitches.map((p, n) => (n === 0 ? { ...p, tie: true } : p));
        }
      }
      line[e] = { ...line[e]!, ...extra };
    });
  });

  // Repeats: a section that opens and closes, and now and then two endings.
  const last = dressed.length - 1;
  if (last >= 3 && chance(0.5)) {
    const closes = 1 + upTo(last - 1);
    dressed[closes] = { ...dressed[closes]!, closes: true };
    const opens = upTo(closes + 1);
    if (opens > 0 || chance(0.5)) dressed[opens] = { ...dressed[opens]!, opens: true };
    if (closes < last && opens < closes && chance(0.6)) {
      dressed[closes] = { ...dressed[closes]!, ending: '1' };
      dressed[closes + 1] = { ...dressed[closes + 1]!, ending: '2' };
      if (closes + 1 < last) dressed[closes + 1] = { ...dressed[closes + 1]!, double: true };
    }
  }
  for (let b = 1; b <= last; b += 1) {
    if (chance(0.08)) dressed[b] = { ...dressed[b]!, key: key() };
    if (b < last && !dressed[b]!.closes && !dressed[b + 1]!.opens && chance(0.06))
      dressed[b] = { ...dressed[b]!, double: true };
  }
  if (staves === count && last > 0 && chance(0.4)) {
    const at = 1 + upTo(last);
    const which = upTo(count);
    const other: SheetClef = voices[which]!.clef === 'bass' ? 'treble' : 'bass';
    dressed[at] = {
      ...dressed[at]!,
      clefs: voices.map((_, v) => (v === which ? other : undefined)),
    };
  }
  return {
    title: `Made up ${seed}`,
    composer: chance(0.5) ? 'Chance' : '',
    meter,
    key: key(),
    ...(chance(0.5) ? { tempo: 40 + upTo(160) } : {}),
    voices,
    bars: dressed,
  };
}
