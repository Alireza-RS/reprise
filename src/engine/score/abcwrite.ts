// Writes ABC notation from a list of notes. The step-entry editor, the
// MusicXML and MIDI importers and the transcription draft all end here, so
// that every score in the app is one kind of text.

import { LETTER_SEMITONES, type Clef, type Letter, type SpelledNote } from '../music/notes';
import {
  keyNameForSignature,
  keySignature,
  signatureLetters,
  spellScale,
  type Key,
} from '../music/scales';
import { TICKS_PER_QUARTER, TICKS_PER_WHOLE } from './score';

const ACCIDENTAL: Record<string, string> = {
  '0': '=',
  '1': '^',
  '-1': '_',
  '2': '^^',
  '-2': '__',
  '0.5': '^/',
  '-0.5': '_/',
};

function letterWithOctave(letter: Letter, octave: number): string {
  if (octave >= 5) return letter.toLowerCase() + "'".repeat(octave - 5);
  return letter + ','.repeat(4 - octave);
}

/** A note as an ABC pitch without a length: C4 is "C", C5 is "c", C3 is "C,", F sharp 4 is "^F". */
export function pitchToAbc(note: SpelledNote, accidental: 'show' | 'hide' = 'show'): string {
  const acc = accidental === 'hide' ? '' : (ACCIDENTAL[String(note.alter)] ?? '');
  return (
    (note.alter === 0 && accidental === 'show' ? '' : acc) +
    letterWithOctave(note.letter, note.octave)
  );
}

/** Spells a MIDI number the way a key would write it: B flat in F major, A sharp in B major. */
export function spellInKey(midi: number, key: Key): SpelledNote {
  const whole = Math.round(midi);
  const pc = ((whole % 12) + 12) % 12;
  const scale = spellScale(key);
  const fromScale = scale.find(
    (n) => (((LETTER_SEMITONES[n.letter] + n.alter) % 12) + 12) % 12 === pc,
  );
  const flats = keySignature(key) < 0;
  const sharpNames: [Letter, number][] = [
    ['C', 0],
    ['C', 1],
    ['D', 0],
    ['D', 1],
    ['E', 0],
    ['F', 0],
    ['F', 1],
    ['G', 0],
    ['G', 1],
    ['A', 0],
    ['A', 1],
    ['B', 0],
  ];
  const flatNames: [Letter, number][] = [
    ['C', 0],
    ['D', -1],
    ['D', 0],
    ['E', -1],
    ['E', 0],
    ['F', 0],
    ['G', -1],
    ['G', 0],
    ['A', -1],
    ['A', 0],
    ['B', -1],
    ['B', 0],
  ];
  const [letter, alter] = fromScale
    ? [fromScale.letter, fromScale.alter]
    : (flats ? flatNames : sharpNames)[pc]!;
  // The octave number belongs to the letter: B sharp 3 sounds as C4, C flat 4 as B3.
  const octave = Math.floor((whole - alter - LETTER_SEMITONES[letter]) / 12) - 1;
  return { letter, alter, octave };
}

export interface WriteNote {
  /** MIDI number, or null for a rest. */
  midi: number | null;
  startTick: number;
  durTicks: number;
  /** Exact spelling, when known. Otherwise the key decides. */
  spelled?: SpelledNote;
  lyric?: string;
}

export interface WriteTune {
  title: string;
  composer?: string;
  meter: { num: number; den: number };
  key: Key;
  tempoBpm?: number;
  clef?: Clef | 'treble-8';
  /** Length of an opening pickup bar in ticks. */
  pickupTicks?: number;
  notes: WriteNote[];
  chords?: { symbol: string; startTick: number }[];
  /** Smallest note the writer will use, as a fraction of a whole note. Default a sixteenth. */
  grid?: number;
  barsPerLine?: number;
}

const SIXTEENTH = TICKS_PER_QUARTER / 4;
/** Lengths that can be written as one note, in sixteenths, longest first. */
const WRITABLE = [32, 24, 16, 12, 8, 6, 4, 3, 2, 1];

function lengthToAbc(sixteenths: number): string {
  // The unit note is an eighth, so two sixteenths are "1" (written as nothing).
  if (sixteenths % 2 === 0) return sixteenths === 2 ? '' : String(sixteenths / 2);
  return sixteenths === 1 ? '/' : `${sixteenths}/`;
}

function splitLength(sixteenths: number): number[] {
  const out: number[] = [];
  let left = sixteenths;
  while (left > 0) {
    const piece = WRITABLE.find((w) => w <= left) ?? 1;
    out.push(piece);
    left -= piece;
  }
  return out;
}

/** Snaps a tick value to the writer's grid. */
export function quantise(tick: number, gridTicks = SIXTEENTH): number {
  return Math.round(tick / gridTicks) * gridTicks;
}

/**
 * Writes a single-line tune as ABC text. Notes are snapped to sixteenths,
 * overlapping notes are trimmed so one sounds at a time, gaps become rests,
 * and notes that cross a bar line are split and tied.
 */
export function writeAbc(tune: WriteTune): string {
  const grid = Math.round(TICKS_PER_WHOLE * (tune.grid ?? 1 / 16));
  const barTicks = Math.round((tune.meter.num * TICKS_PER_WHOLE) / tune.meter.den);
  const pickup = Math.max(0, Math.min(barTicks, quantise(tune.pickupTicks ?? 0, grid)));

  // One note at a time, on the grid.
  const sorted = [...tune.notes]
    .map((n) => {
      const start = quantise(n.startTick, grid);
      const end = Math.max(start + grid, quantise(n.startTick + n.durTicks, grid));
      return { ...n, startTick: start, durTicks: end - start };
    })
    .sort((a, b) => a.startTick - b.startTick);
  const line: WriteNote[] = [];
  let cursor = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const n = sorted[i]!;
    if (n.startTick < cursor) continue; // swallowed by an earlier note at the same instant
    const next = sorted.slice(i + 1).find((m) => m.startTick > n.startTick);
    const end = next
      ? Math.min(n.startTick + n.durTicks, next.startTick)
      : n.startTick + n.durTicks;
    if (n.startTick > cursor)
      line.push({ midi: null, startTick: cursor, durTicks: n.startTick - cursor });
    line.push({ ...n, durTicks: end - n.startTick });
    cursor = end;
  }
  // Pad the last bar with rest.
  const firstBarEnd = pickup > 0 ? pickup : barTicks;
  const barEndAfter = (tick: number) =>
    tick <= firstBarEnd
      ? firstBarEnd
      : firstBarEnd + Math.ceil((tick - firstBarEnd) / barTicks) * barTicks;
  const total = barEndAfter(Math.max(cursor, 1));
  if (cursor < total && !(pickup > 0 && cursor <= pickup && line.length === 0)) {
    line.push({ midi: null, startTick: cursor, durTicks: total - cursor });
  }

  const chords = [...(tune.chords ?? [])]
    .map((c) => ({ ...c, startTick: quantise(c.startTick, grid) }))
    .sort((a, b) => a.startTick - b.startTick);
  let chordIndex = 0;

  const signature = keySignature(tune.key);
  const signed = new Map<Letter, number>();
  for (const letter of signatureLetters(signature)) signed.set(letter, signature > 0 ? 1 : -1);

  const bars: { music: string; lyrics: string[] }[] = [];
  let barStart = 0;
  let barEnd = firstBarEnd;
  let music: string[] = [];
  let lyrics: string[] = [];
  let altered = new Map<string, number>();
  const closeBar = () => {
    bars.push({ music: music.join(' '), lyrics });
    music = [];
    lyrics = [];
    altered = new Map();
    barStart = barEnd;
    barEnd += barTicks;
  };

  for (const n of line) {
    let start = n.startTick;
    let left = n.durTicks;
    let firstPiece = true;
    while (left > 0) {
      if (start >= barEnd) closeBar();
      const inBar = Math.min(left, barEnd - start);
      const pieces = splitLength(Math.round(inBar / SIXTEENTH));
      let at = start;
      pieces.forEach((piece, index) => {
        let text = '';
        while (chordIndex < chords.length && chords[chordIndex]!.startTick <= at) {
          text += `"${chords[chordIndex]!.symbol}"`;
          chordIndex += 1;
        }
        const lastOfNote = index === pieces.length - 1 && inBar === left;
        if (n.midi === null) {
          text += `z${lengthToAbc(piece)}`;
        } else {
          const spelled = n.spelled ?? spellInKey(n.midi, tune.key);
          const slot = `${spelled.letter}${spelled.octave}`;
          const current = altered.has(slot)
            ? altered.get(slot)!
            : (signed.get(spelled.letter) ?? 0);
          const needsMark = current !== spelled.alter;
          if (needsMark) altered.set(slot, spelled.alter);
          const mark = needsMark ? (ACCIDENTAL[String(spelled.alter)] ?? '') : '';
          text += `${mark}${letterWithOctave(spelled.letter, spelled.octave)}${lengthToAbc(piece)}`;
          if (!lastOfNote) text += '-';
          lyrics.push(
            firstPiece ? (n.lyric?.trim() ? n.lyric.trim().replace(/\s+/g, '~') : '*') : '*',
          );
        }
        music.push(text);
        firstPiece = false;
        at += piece * SIXTEENTH;
      });
      start += inBar;
      left -= inBar;
    }
  }
  if (music.length > 0) closeBar();

  const keyName = `${keyNameForSignature(signature, tune.key.mode)}${tune.key.mode === 'minor' ? 'm' : ''}`;
  const header = [
    'X:1',
    `T:${tune.title.replace(/\n/g, ' ') || 'Untitled'}`,
    ...(tune.composer ? [`C:${tune.composer.replace(/\n/g, ' ')}`] : []),
    `M:${tune.meter.num}/${tune.meter.den}`,
    'L:1/8',
    ...(tune.tempoBpm ? [`Q:1/4=${Math.round(tune.tempoBpm)}`] : []),
    `K:${keyName}${tune.clef && tune.clef !== 'treble' ? ` clef=${tune.clef}` : ''}`,
  ];
  const perLine = tune.barsPerLine ?? 4;
  const body: string[] = [];
  const anyLyrics = line.some((n) => n.midi !== null && n.lyric?.trim());
  for (let i = 0; i < bars.length; i += perLine) {
    const group = bars.slice(i, i + perLine);
    const last = i + perLine >= bars.length;
    body.push(`${group.map((b) => b.music).join(' | ')} ${last ? '|]' : '|'}`);
    if (anyLyrics) body.push(`w: ${group.map((b) => b.lyrics.join(' ')).join(' | ')}`);
  }
  return `${[...header, ...body].join('\n')}\n`;
}
