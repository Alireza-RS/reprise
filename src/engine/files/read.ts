// Any file somebody may have a song in. What it is, is told from its contents
// and not from its name, for names lie. What Reprise cannot read, it says in
// plain words, with what to do instead.

import { readAbc, tunesIn, writeSheet } from '../score/abc';
import { ScoreError } from '../score/score';
import {
  eventTicks,
  sounding,
  type Sheet,
  type SheetBar,
  type SheetEvent,
  type Sounding,
} from '../score/sheet';
import { NAMED, type SetTurn } from '../score/ways';
import { withNames } from '../score/who';
import { PackError, readPack, type PrivatePack } from '../songs/library';
import { FileTrouble, fitMeters, type FileSong, type Mark, type Part } from './filesong';
import { readMidi, type MidiHints } from './midi';
import { MidiError, isMidi } from './midifile';
import { isMuseScore, readMuseScore } from './musescore';
import { isMusicXml, readMusicXml } from './musicxml';
import { withRoles } from './singers';
import { sending, withItsWays } from './ways';
import { XmlError, decodeText, parseXml } from './xml';
import { ZipError, isZip, openZip } from './zip';

/** What was in a file: songs to choose from, or a pack made for Reprise. */
export type FileContents =
  { kind: 'songs'; songs: FileSong[] } | { kind: 'pack'; pack: PrivatePack; problems: string[] };

/** The kinds of file that can be read, for the box in which a file is chosen. */
export const SONG_FILES =
  '.mid,.midi,.kar,.rmi,.musicxml,.mxl,.xml,.mscz,.mscx,.abc,.txt,.json,audio/midi,application/json';

const LARGEST = 32 * 1024 * 1024;

/** Reads a file. Throws FileTrouble, with words for the learner, when there is no song to be had from it. */
export async function readSongFile(
  data: Uint8Array,
  fileName = '',
  hints: MidiHints = {},
): Promise<FileContents> {
  if (data.length === 0) throw new FileTrouble('This file is empty.');
  if (data.length > LARGEST)
    throw new FileTrouble('This file is far too large to be a page of music.');
  try {
    const contents = await open(data, hints);
    if (contents.kind === 'pack') return contents;
    const { ways = {} } = hints;
    return {
      kind: 'songs',
      songs: contents.songs.map((song, page) => finished(song, fileName, ways[page])),
    };
  } catch (error) {
    if (error instanceof FileTrouble) throw error;
    const isOurs = [ZipError, XmlError, MidiError, ScoreError, PackError].some(
      (kind) => error instanceof kind,
    );
    // Any other mistake is one of this program. It is said as such, with its name for a report.
    throw new FileTrouble(
      isOurs
        ? `This file cannot be read. ${(error as Error).message}`
        : `Reprise stumbled over this file. That is a mistake in Reprise, not in the file. (${String(error)})`,
    );
  }
}

const songs = (...list: FileSong[]): FileContents => ({ kind: 'songs', songs: list });

async function open(data: Uint8Array, hints: MidiHints, depth = 0): Promise<FileContents> {
  if (isMidi(data)) return songs(readMidi(data, hints));
  if (isZip(data)) return unpacked(data, hints, depth);
  const other = otherKind(data);
  if (other) throw new FileTrouble(other);
  const text = decodeText(data);
  const start = text.trimStart();
  if (start.startsWith('<')) return songs(fromXml(text, hints));
  if (start.startsWith('{')) return fromPack(start);
  if (/^X:/m.test(text) || /^K:/m.test(text)) return fromAbc(text);
  if (/\\(version|relative|score|header)\b/.test(text))
    throw new FileTrouble(
      'This is the recipe from which LilyPond prints a page, not the notes themselves. The site it comes from has a MIDI file of the same piece: take that one.',
    );
  throw new FileTrouble(
    'Reprise finds no notes in this file. It reads files from notation programs (MusicXML, MuseScore), MIDI files and ABC.',
  );
}

function fromXml(text: string, { forWhat }: MidiHints): FileSong {
  if (/^\s*(<!doctype html|<html)/i.test(text))
    throw new FileTrouble(
      'This is a web page, not a song. The link you saved probably leads to a page that has the file on it: open it there and press its download button.',
    );
  const root = parseXml(text);
  if (isMusicXml(root)) return readMusicXml(root, forWhat);
  if (isMuseScore(root)) return readMuseScore(root, forWhat);
  throw new FileTrouble('This file is written like a page of music, but holds something else.');
}

/** As many songs of one zip file are looked at. (An opera may have 75 numbers.) */
const MOST_AT_ONCE = 100;

/** "part-2" before "part-10". */
const byNumber = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });

/** Programs wrap their files in a zip. One that somebody has made himself may hold a song as well. */
async function unpacked(data: Uint8Array, hints: MidiHints, depth: number): Promise<FileContents> {
  const zip = openZip(data);
  const named = (pattern: RegExp) => zip.names.find((name) => pattern.test(name));
  const container = named(/^META-INF\/container\.xml$/i);
  if (container) {
    // It names the file that is the page. MuseScore 4 names everything that lies in the zip, its
    // style sheet first, so only a page counts. In some files the list is damaged, and then the
    // page is easily found.
    const isPage = (name: string) =>
      /\.(musicxml|xml|mscx)$/i.test(name) && !/^META-INF\//i.test(name);
    const list = decodeText(await zip.take(container));
    const page =
      [...list.matchAll(/full-path\s*=\s*["']([^"']+)["']/g)]
        .map((found) => found[1]!)
        .find((name) => isPage(name) && zip.names.includes(name)) ??
      zip.names.find((name) => /\.(musicxml|xml)$/i.test(name) && isPage(name));
    if (page) return songs(fromXml(decodeText(await zip.take(page)), hints));
  }
  // The page itself lies at the top, its separate parts in folders.
  const page = named(/^[^/]+\.mscx$/i) ?? named(/\.mscx$/i);
  if (page) return songs(fromXml(decodeText(await zip.take(page)), hints));
  if (named(/score\.gpif$/i)) throw new FileTrouble(SAVE_AS('Guitar Pro'));
  if (named(/^score\.dat$/i)) throw new FileTrouble(SAVE_AS('Finale'));
  const inside = zip.names.filter(
    (name) =>
      /\.(musicxml|mxl|xml|mscz|mid|midi|kar|abc)$/i.test(name) && !/^(__MACOSX|\.)/.test(name),
  );
  if (depth > 0 || inside.length === 0) throw new FileTrouble('There is no song in this zip file.');
  // The parts of a longer work often lie in one file: each of them is a song to choose.
  const list: FileSong[] = [];
  // The same notes may lie in a zip twice, made for two sizes of paper: nobody should have to
  // choose between them. (Two that their own files call by different names are two.)
  const seen = new Set<string>();
  let trouble: unknown;
  for (const name of inside.sort(byNumber).slice(0, MOST_AT_ONCE)) {
    try {
      // (How a piece begins is known of one that is whole, and who plays of all its parts.)
      const { forWhat } = hints;
      const own = inside.length === 1 ? hints : forWhat ? { forWhat } : {};
      const contents = await open(await zip.take(name), own, depth + 1);
      if (contents.kind === 'pack') return contents;
      for (const song of contents.songs) {
        const written = JSON.stringify(song.sheet);
        if (seen.has(written)) continue;
        seen.add(written);
        const title = song.sheet.title || titleFromName(name);
        list.push({ ...song, sheet: { ...song.sheet, title } });
      }
    } catch (error) {
      trouble ??= error;
    }
  }
  if (list.length === 0) throw trouble;
  return songs(...(list.length > 1 ? withRoles(list) : list));
}

const SAVE_AS = (program: string) =>
  `This file can only be read by ${program}. Open it there and save or export it as MusicXML, then give Reprise that file.`;
const PICTURE =
  'This is a picture of a page, and Reprise cannot read notes from a picture yet. Look the piece up by its name, or put its notes in from the page, one at a time.';
const SOUND =
  'This is a recording and not a page of notes. Open it on the page “A recording into notes”.';

const headOf = (data: Uint8Array) => String.fromCharCode(...data.subarray(0, 64));

/** Whether a file is a recording, told by its first letters: sound, or a film with sound in it. */
export function isRecording(data: Uint8Array): boolean {
  const head = headOf(data);
  if (/^[\s\S]{4}ftyp(heic|heix|mif1|avif)/.test(head)) return false;
  return (
    /^(ID3|OggS|fLaC|\xff[\xfb\xfa\xf3\xf2\xf1\xf9]|RIFF[\s\S]{4}WAVE|FORM[\s\S]{4}AIF)/.test(
      head,
    ) ||
    /^[\s\S]{4}ftyp/.test(head) ||
    /^\x1aE\xdf\xa3/.test(head)
  );
}

/** Kinds of file that hold no notes Reprise could read, told by their first letters. */
function otherKind(data: Uint8Array): string | null {
  const head = headOf(data);
  if (head.startsWith('%PDF')) return PICTURE;
  if (/^(\x89PNG|\xff\xd8\xff|GIF8|BM|II\*\0|MM\0\*)/.test(head)) return PICTURE;
  if (/^RIFF[\s\S]{4}WEBP/.test(head) || /^[\s\S]{4}ftyp(heic|heix|mif1|avif)/.test(head))
    return PICTURE;
  if (isRecording(data)) return SOUND;
  if (head.includes('FICHIER GUITAR PRO') || /^BCF[ZS]/.test(head)) return SAVE_AS('Guitar Pro');
  if (head.includes('SIBELIUS')) return SAVE_AS('Sibelius');
  if (head.includes('ENIGMA BINARY')) return SAVE_AS('Finale');
  return null;
}

function fromPack(text: string): FileContents {
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    throw new FileTrouble('This file is damaged: it breaks off in the middle.');
  }
  return { kind: 'pack', ...readPack(input) };
}

// ---- ABC ------------------------------------------------------------------------

function fromAbc(text: string): FileContents {
  const list: FileSong[] = [];
  let trouble: unknown;
  for (const tune of tunesIn(text)) {
    try {
      list.push(songFromAbc(tune));
    } catch (error) {
      trouble = error;
    }
  }
  if (list.length === 0) throw trouble;
  return songs(...list);
}

/** A tune written as ABC, which somebody may have typed in himself. */
export function songFromAbc(abc: string): FileSong {
  const read = readAbc(abc);
  const marks: Mark[] = [];
  // Chord letters belong to the whole page, whichever voice becomes the tune. So does what sends whoever plays elsewhere.
  const lifted = (
    { chord, signs = '', says = '', ...plain }: SheetEvent,
    bar: number,
    at: number,
  ) => {
    // (Some typists write such words where a chord letter stands.)
    const word = chord && sending(chord);
    if (chord) marks.push({ bar, at, ...(word || { chord }) });
    const own = signs.replace(/!([^!]+)!/g, (sign, name: string) => {
      const isSign = name === 'segno' || name === 'coda';
      if (!isSign && !NAMED[name]) return sign;
      marks.push({ bar, at, ...(isSign ? { signs: sign } : { says: NAMED[name]! }) });
      return '';
    });
    const left = says.split(', ').filter((one) => {
      const its = sending(one);
      if (its) marks.push({ bar, at, ...its });
      return !its;
    });
    return {
      ...plain,
      ...(own ? { signs: own } : {}),
      ...(left.join() ? { says: left.join(', ') } : {}),
    };
  };
  const bars = read.bars.map((bar, b): SheetBar => ({
    ...bar,
    voices: bar.voices.map((events) => {
      let at = 0;
      return events.map((event) => {
        const plain = lifted(event, b, at);
        at += eventTicks(event);
        return plain;
      });
    }),
  }));
  // A part is what a brace holds together, or a staff, unless each of its voices has a name of its own.
  const parts: Part[] = [];
  read.voices.forEach((voice, v) => {
    const last = read.voices[v - 1];
    const isSame =
      last &&
      (voice.brace === undefined
        ? last.staff === voice.staff && (!voice.name || voice.name === last.name)
        : last.brace === voice.brace);
    if (isSame) parts.at(-1)!.voices.push(v);
    else parts.push({ name: voice.name, voices: [v] });
  });
  return { sheet: { ...read, bars }, parts, marks, tune: 0, remarks: [] };
}

// ---- what every song goes through --------------------------------------------------

function finished(read: FileSong, fileName: string, turns?: readonly SetTurn[]): FileSong {
  const fitted = fitMeters(read.sheet);
  const song = withItsWays({ ...read, sheet: fitted.sheet }, turns);
  const { sheet } = song;
  const parts = song.parts.map((part, i) => ({
    ...part,
    name: part.name.trim() || (song.parts.length > 1 ? `Part ${i + 1}` : ''),
  }));
  return {
    ...song,
    sheet: withNames({ ...sheet, title: sheet.title || titleFromName(fileName) }),
    parts,
    remarks: [...song.remarks, ...fitted.remarks],
  };
}

/** What a file is called, as a title: "clair_de-lune.mid" becomes "Clair de lune". */
export function titleFromName(fileName: string): string {
  const bare = fileName
    .replace(/^.*[\\/]/, '')
    .replace(/\.[a-z0-9]{2,8}$/i, '')
    .replace(/%20/g, ' ')
    .replace(/[_+]+/g, ' ')
    // A dash between two words stands for a space, unless there are spaces already.
    .replace(/-+/g, (dash, _at, all: string) => (/\s/.test(all.trim()) ? dash : ' '))
    .replace(/\s+/g, ' ')
    .trim();
  return bare.charAt(0).toUpperCase() + bare.slice(1);
}

/** What the file of a recording says about its song: "03 - Fly me.mp3" is "Fly me". */
export const nameOfFile = (fileName: string): string =>
  titleFromName(fileName.replace(/^\d{1,3}[\s._-]+(?=\D)/, ''));

/** A sixty-fourth of a quarter note: too little to hear or to print. */
const SAME_TIME = 315;

/**
 * A sheet as the text it is kept as, and how many of its notes that text does
 * not give back as they were. Nothing is added to the library unread.
 */
export function asText(sheet: Sheet): { abc: string; lost: number } {
  const { abc } = writeSheet(sheet);
  const id = (n: Sounding) => `${n.voice} ${n.midi}`;
  const back = new Map<string, Sounding[]>();
  for (const n of sounding(readAbc(abc))) back.set(id(n), [...(back.get(id(n)) ?? []), n]);
  const isNear = (a: number, b: number) => Math.abs(a - b) <= SAME_TIME;
  const isBack = (n: Sounding) =>
    !!back.get(id(n))?.some((m) => isNear(m.start, n.start) && isNear(m.dur, n.dur));
  return { abc, lost: sounding(sheet).filter((n) => !isBack(n)).length };
}
