// Takes a MIDI file apart. It was made for instruments, not for the eye: it
// says which key went down when, and when it came up again. There are no bars
// in it, no shapes and no names of notes, only numbers and times.

import { atHand, type AtHand } from '../score/athand';
import { decodeText } from './xml';

/** The channel on which every note is a drum: the tenth, counted from 0. */
export const DRUM_CHANNEL = 9;

export interface MidiNote {
  channel: number;
  /** The key, counted in half steps: 60 is middle C. */
  midi: number;
  /** In the file's own ticks. */
  start: number;
  end: number;
  /** It belongs to the tune, where somebody knows which notes do. */
  isTune?: boolean;
  /** How hard it was struck, from 1 to 127: kept for drums, whose sound it makes. */
  force?: number;
  /** How it is played on a guitar, where the file says so. */
  atHand?: AtHand;
  /** The signs that its typist put at it, by the names that LilyPond has for them, and "on" where it is slurred to the next one. */
  signs?: string[];
  /** And those that come while it sounds: at its later part, where it is tied. */
  later?: { at: number; sign: string }[];
}

export interface MidiTrack {
  name: string;
  notes: MidiNote[];
  /** The sound each channel is set to, by its number in the list that all instruments share. */
  programs: Map<number, number>;
  words: { at: number; text: string }[];
  /** What its typist wrote beside the notes: letters, wedges, words. Where this is there, all of it is, and nothing is to be guessed. */
  typed?: Remark[];
  /** The words in it are sung to the notes of these tracks. */
  sungBy?: number[];
}

/** What a remark of our own says, and when. */
export interface Remark {
  at: number;
  text: string;
}

export interface MidiFile {
  /** How many ticks a quarter note has. */
  perQuarter: number;
  tracks: MidiTrack[];
  /** In quarter notes a minute. */
  tempos: { at: number; perMinute: number }[];
  meters: { at: number; num: number; den: number }[];
  keys: { at: number; fifths: number; isMinor: boolean }[];
  /** What the typist said for everybody: bar lines, repeats, speeds in words, chords. */
  said: Remark[];
  /** LilyPond wrote it, which has every note exactly where the page has it. */
  isExact?: boolean;
}

export class MidiError extends Error {
  override readonly name = 'MidiError';
}

const nameAt = (data: Uint8Array, at: number) => String.fromCharCode(...data.subarray(at, at + 4));

/** Where the file proper begins: some are wrapped in another kind of file. */
function headAt(data: Uint8Array): number {
  if (nameAt(data, 0) === 'MThd') return 0;
  if (nameAt(data, 0) === 'RIFF' && nameAt(data, 8) === 'RMID')
    for (let at = 12; at < Math.min(data.length - 4, 4096); at += 1)
      if (nameAt(data, at) === 'MThd') return at;
  return -1;
}

export const isMidi = (data: Uint8Array) => headAt(data) >= 0;

export function parseMidi(data: Uint8Array): MidiFile {
  const head = headAt(data);
  if (head < 0) throw new MidiError('This is not a MIDI file.');
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data.length < head + 14) throw new MidiError('The file is cut off at its beginning.');
  const division = view.getUint16(head + 12);
  // Most files count in quarter notes. A few count in frames of a film: then a quarter is taken
  // to last half a second.
  const perQuarter =
    division & 0x8000 ? ((256 - (division >> 8)) * (division & 0xff)) / 2 : division;
  if (!(perQuarter > 0)) throw new MidiError('The file does not say how fast it counts.');
  const out: MidiFile = { perQuarter, tracks: [], tempos: [], meters: [], keys: [], said: [] };
  const taken: { at: number; text: string }[] = [];
  let at = head + 8 + view.getUint32(head + 4);
  while (at + 8 <= data.length) {
    const end = Math.min(data.length, at + 8 + view.getUint32(at + 4));
    if (nameAt(data, at) === 'MTrk')
      out.tracks.push(readTrack(data.subarray(at + 8, end), out, taken));
    at = end;
  }
  const inTime = (a: { at: number }, b: { at: number }) => a.at - b.at;
  for (const list of [out.tempos, out.meters, out.keys, out.said]) list.sort(inTime);
  sayHands(out, taken);
  return out;
}

/** The files that come with the app say of a guitar's note how it is played: a remark of our own, at the time of the note. */
const HAND = /^at hand (\d+) (\d+|-) (\d+|-) (\d+|-)$/;
/** So such a remark begins. */
const OURS = 0x7d;

/** The signs that a file says with how fast a key is let go: a bit for each. */
const LET_GO = ['on', 'staccato', 'staccatissimo', 'tenuto', 'accent', 'marcato', 'portato'];

/** Gives each note the signs that stand at it. What is left stands beside the notes. */
function sayAtNotes(
  { notes }: MidiTrack,
  said: readonly Remark[],
  ends: ReadonlyMap<MidiNote, number>,
): Remark[] {
  const at = new Map<string, MidiNote>();
  for (const note of notes) {
    at.set(`${note.start} ${note.midi}`, note);
    const bits = ends.get(note) ?? 0;
    const signs = LET_GO.filter((_, bit) => bits & (1 << bit));
    if (signs.length > 0) note.signs = signs;
  }
  return said.filter(({ at: time, text }) => {
    const [, what, key, words] = /^(note|held) (\d+) (.*)$/.exec(text) ?? [];
    if (!what) return true;
    const signs = words!.split(' ');
    if (what === 'note') {
      const note = at.get(`${time} ${key}`);
      if (note) note.signs = [...(note.signs ?? []), ...signs];
      return false;
    }
    const note = notes.findLast(
      ({ midi, start, end }) => midi === Number(key) && start < time && time <= end,
    );
    if (note) note.later = [...(note.later ?? []), ...signs.map((sign) => ({ at: time, sign }))];
    return false;
  });
}

/** Gives each such remark to its note. */
function sayHands({ tracks }: MidiFile, taken: readonly { at: number; text: string }[]): void {
  if (taken.length === 0) return;
  const nameOf = (at: number, midi: number) => at * 128 + midi;
  const struck = new Map<number, MidiNote>();
  for (const { notes } of tracks)
    for (const note of notes) struck.set(nameOf(note.start, note.midi), note);
  for (const { at, text } of taken) {
    const [midi, ...said] = HAND.exec(text)!
      .slice(1)
      .map((v) => (v === '-' ? undefined : +v));
    const note = struck.get(nameOf(at, midi!));
    const hand = atHand(...(said as [number?, number?, number?]));
    // (Two voices may say something of the same note.)
    if (note && hand) note.atHand = { ...hand, ...note.atHand };
  }
}

const TEXT = 0x01;
const NAME = 0x03;
const LYRIC = 0x05;
const TEMPO = 0x51;
const METER = 0x58;
const KEY = 0x59;
/** What only one program understands. */
const OWN = 0x7f;

function readTrack(
  data: Uint8Array,
  file: MidiFile,
  taken: { at: number; text: string }[],
): MidiTrack {
  const track: MidiTrack = { name: '', notes: [], programs: new Map(), words: [] };
  const said: Remark[] = [];
  let isTyped = false;
  /** How fast each key was let go, where the file says so. */
  const ends = new Map<MidiNote, number>();
  const texts: { at: number; text: string }[] = [];
  /** Keys that are down, the one pressed first in front. */
  const down = new Map<number, MidiNote[]>();
  let at = 0;
  let time = 0;
  let status = 0;
  const byte = () => data[at++] ?? 0;
  const long = () => {
    let value = 0;
    for (let i = 0; i < 4; i += 1) {
      const next = byte();
      value = value * 128 + (next & 0x7f);
      if (!(next & 0x80)) break;
    }
    return value;
  };
  const up = (channel: number, midi: number, fast: number) => {
    const note = down.get(channel * 128 + midi)?.shift();
    if (!note) return;
    note.end = time;
    if (fast > 0) ends.set(note, fast);
  };
  while (at < data.length) {
    time += long();
    if (at >= data.length) break;
    // A command may be left out when it is the same as the one before.
    if (data[at]! & 0x80) status = byte();
    const kind = status >> 4;
    const channel = status & 15;
    if (status === 0xff) {
      const type = byte();
      const size = long();
      const inside = data.subarray(at, at + size);
      at += size;
      if (type === 0x2f) break;
      about(type, inside);
    } else if (status === 0xf0 || status === 0xf7) {
      const size = long();
      at += size;
    } else if (kind === 9 || kind === 8) {
      const midi = byte() & 0x7f;
      const force = byte();
      if (kind === 9 && force > 0) {
        const note: MidiNote = {
          channel,
          midi,
          start: time,
          end: time,
          force,
        };
        track.notes.push(note);
        const id = channel * 128 + midi;
        down.set(id, [...(down.get(id) ?? []), note]);
      } else up(channel, midi, force);
    } else if (kind === 12) {
      const program = byte() & 0x7f;
      // Set while notes sound already, it is a change on the way: the first one counts.
      if (!track.programs.has(channel)) track.programs.set(channel, program);
    } else if (kind === 13) at += 1;
    else if (kind === 10 || kind === 11 || kind === 14) at += 2;
    else throw new MidiError('The file is damaged: there is a command in it that does not exist.');
  }
  // Keys that never came up again sound to the end.
  for (const notes of down.values()) for (const note of notes) note.end = time;
  track.notes = track.notes.filter((note) => note.end > note.start);
  // Files for singing along have their words as plain texts, others as words proper. What else
  // stands at the very beginning is about the song.
  const sung = texts.filter(({ at, text }) => /^[\\/]/.test(text) || (at > 0 && !/^@/.test(text)));
  if (track.words.length === 0 && sung.length > 3) track.words = sung;
  if (isTyped) track.typed = sayAtNotes(track, said, ends);
  else
    for (const one of said) {
      const by = /^sung by ([\d ]+)$/.exec(one.text)?.[1];
      if (by) track.sungBy = by.split(' ').map(Number);
      else file.said.push(one);
    }
  return track;

  function about(type: number, inside: Uint8Array): void {
    if (type === NAME && !track.name) track.name = decodeText(inside).trim();
    else if (type === LYRIC) track.words.push({ at: time, text: decodeText(inside) });
    else if (type === TEXT) {
      const text = decodeText(inside);
      texts.push({ at: time, text });
      if (/^(GNU )?LilyPond \d/.test(text)) file.isExact = true;
    } else if (type === OWN && inside[0] === OURS) {
      const text = decodeText(inside.subarray(1));
      if (HAND.test(text)) taken.push({ at: time, text });
      else if (text === 'typed') isTyped = true;
      else said.push({ at: time, text });
    } else if (type === TEMPO && inside.length >= 3) {
      const micros = inside[0]! * 65536 + inside[1]! * 256 + inside[2]!;
      if (micros > 0) file.tempos.push({ at: time, perMinute: 60e6 / micros });
    } else if (type === METER && inside.length >= 2 && inside[0]! > 0 && inside[1]! < 7)
      file.meters.push({ at: time, num: inside[0]!, den: 2 ** inside[1]! });
    else if (type === KEY && inside.length >= 2) {
      const fifths = inside[0]! > 127 ? inside[0]! - 256 : inside[0]!;
      if (Math.abs(fifths) <= 7) file.keys.push({ at: time, fifths, isMinor: inside[1] === 1 });
    }
  }
}
