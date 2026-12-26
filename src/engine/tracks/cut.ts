// Where a sound file can be taken apart, so that a stretch of it can be
// unpacked without the rest. Fourteen instruments of a song, unpacked whole,
// take five million bytes for every second of it: a phone has no room for
// that. A few seconds of each at a time it has.
//
// An MP3 file is a row of small frames, 1152 samples each. A frame leans on
// those before it: it may keep some of its bits in them, and its sound is laid
// over the end of theirs. So the unpacking begins some frames early, and what
// comes out before the stretch is thrown away. From there on every sample is
// the one that the whole file would have given.
//
// The sound card may count more samples to a second than the file does. Then
// each sample it gets lies between two of the file's, and two stretches join
// without a seam only where the counts of both agree. All rates in use are
// multiples of 25: so the counts of all of them agree 25 times a second, and
// only there a stretch is begun.

import type { Wave } from '../dsp/wave';

/** How many times a second the counts of all rates agree. */
const AGREE = 25;
/** How long a stretch is, in seconds: 128 of those moments. */
export const STRETCH = 5.12;

export interface Cut {
  /** How many samples the file has to a second. */
  hz: number;
  /** For each stretch: its first byte in the file, the one behind its last, and how many samples come out before it begins. */
  at: [from: number, to: number, lead: number][];
  wave?: Wave;
}

export interface Apart {
  cut: Cut;
  seconds: number;
}

/** How many samples of a file a stretch has. */
const samplesIn = (hz: number): number => Math.round(STRETCH * hz);

// ---- MP3 -----------------------------------------------------------------------------------

/** By the version that a frame names: 0 is 2.5, 1 is none, 2 is 2, 3 is 1. */
const RATES = [[11_025, 12_000, 8000], [], [22_050, 24_000, 16_000], [44_100, 48_000, 32_000]];
/** Thousands of bits a second, by the number in the frame, for version 1 and for the others. */
const BITS = [
  [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  [8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
] as const;

interface Frame {
  hz: number;
  samples: number;
  /** How many bytes it has, its own four first ones among them. */
  long: number;
  /** Where a first frame that holds no sound says so. */
  tag: number;
}

function frameAt(bytes: Uint8Array, at: number): Frame | null {
  const [a, b, c, d] = [bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]];
  if (a !== 0xff || b === undefined || c === undefined || d === undefined) return null;
  // Eleven ones, and "layer three", which is what the 3 in MP3 stands for.
  if ((b & 0xe6) !== 0xe2) return null;
  const version = (b >> 3) & 3;
  const hz = RATES[version]![(c >> 2) & 3];
  const kilobits = BITS[version === 3 ? 0 : 1][(c >> 4) - 1];
  if (hz === undefined || kilobits === undefined) return null;
  const samples = version === 3 ? 1152 : 576;
  const isMono = d >> 6 === 3;
  const side = version === 3 ? (isMono ? 17 : 32) : isMono ? 9 : 17;
  return {
    hz,
    samples,
    long: Math.floor((samples * kilobits * 125) / hz) + ((c >> 1) & 1),
    tag: at + 4 + side,
  };
}

const lettersAt = (bytes: Uint8Array, at: number, count = 4): string =>
  String.fromCharCode(...bytes.subarray(at, at + count));

/** Behind the names and pictures that may stand before the sound. */
function behindTags(bytes: Uint8Array): number {
  let at = 0;
  while (lettersAt(bytes, at, 3) === 'ID3') {
    const [flags = 0, a = 0, b = 0, c = 0, d = 0] = bytes.subarray(at + 5, at + 10);
    at += 10 + ((a << 21) | (b << 14) | (c << 7) | d) + (flags & 0x10 ? 10 : 0);
  }
  return at;
}

/** How far a frame is looked for where none begins, in bytes. */
const LOST = 65_536;

/** The next place where a frame begins, and another behind it. */
function nextFrame(bytes: Uint8Array, from: number): number | null {
  for (let at = from; at < Math.min(bytes.length, from + LOST); at += 1) {
    const frame = frameAt(bytes, at);
    if (frame && frameAt(bytes, at + frame.long)?.hz === frame.hz) return at;
  }
  return null;
}

/** What unpacking itself adds in front of the sound, in samples: how an MP3 is made says so. */
const LATE = 529;

/**
 * Whoever made the file put some silence before the sound and behind it, because
 * frames come only whole, and wrote down how much in a first frame without sound.
 * Null where this is no such frame.
 */
function saidSilence(bytes: Uint8Array, { tag }: Frame): { before: number; behind: number } | null {
  if (!['Xing', 'Info'].includes(lettersAt(bytes, tag))) return null;
  const has = bytes[tag + 7]!;
  const at =
    tag + 8 + (has & 1 ? 4 : 0) + (has & 2 ? 4 : 0) + (has & 4 ? 100 : 0) + (has & 8 ? 4 : 0) + 21;
  const [a = 0, b = 0, c = 0] = bytes.subarray(at, at + 3);
  const [before, behind] = [(a << 4) | (b >> 4), ((b & 15) << 8) | c];
  // (Some programs write the frame and leave these two out.)
  if (before === 0) return { before: 0, behind: 0 };
  return { before: before + LATE, behind: Math.max(0, behind - LATE) };
}

/** So many frames before a stretch the unpacking begins at the least. The bits a frame keeps in others lie at most nine back. */
const EARLY = 12;

const sharedBy = (a: number, b: number): number => (b === 0 ? a : sharedBy(b, a % b));

/** Where an MP3 file can be taken apart. Null where it is none. */
export function apartMp3(bytes: Uint8Array): Apart | null {
  let at = nextFrame(bytes, behindTags(bytes));
  if (at === null) return null;
  const first = frameAt(bytes, at)!;
  const { hz, samples } = first;
  const silence = saidSilence(bytes, first);
  if (silence) at += first.long;
  const begins: number[] = [];
  let end = at;
  while (at !== null && at < bytes.length) {
    const frame = frameAt(bytes, at);
    if (frame?.hz === hz && at + frame.long <= bytes.length) {
      begins.push(at);
      at += frame.long;
      end = at;
    } else at = nextFrame(bytes, at + 1);
  }
  const { before, behind } = silence ?? { before: 0, behind: 0 };
  const all = begins.length * samples - before - behind;
  if (all <= 0) return null;
  // A stretch is begun only with a frame at whose beginning the counts of all rates agree.
  const whole = hz / sharedBy(hz, AGREE * samples);
  const each = samplesIn(hz);
  return {
    seconds: all / hz,
    cut: {
      hz,
      at: Array.from({ length: Math.ceil(all / each) }, (_, k) => {
        const from = before + k * each;
        const start = Math.max(0, Math.floor((from / samples - EARLY) / whole) * whole);
        // (One frame more, for what lies between two samples at the very end.)
        const stop = Math.ceil((from + each) / samples) + 1;
        return [begins[start]!, begins[stop] ?? end, from - start * samples];
      }),
    },
  };
}

// ---- WAV -----------------------------------------------------------------------------------

/** What is unpacked before a stretch of bare samples and behind it, in seconds, for what lies between two of them. */
const EDGE = 2 / AGREE;

/**
 * Where a WAV file can be taken apart, by its beginning and by how many bytes
 * it has. Null where it is none, or has its samples packed.
 */
export function apartWav(head: Uint8Array, size: number): Apart | null {
  const kind = lettersAt(head, 0);
  if ((kind !== 'RIFF' && kind !== 'RF64') || lettersAt(head, 8) !== 'WAVE') return null;
  const read = new DataView(head.buffer, head.byteOffset, head.byteLength);
  let wave: (Wave & { hz: number }) | null = null;
  for (let at = 12; at + 8 <= head.length;) {
    const [name, long] = [lettersAt(head, at), read.getUint32(at + 4, true)];
    if (name === 'fmt ' && at + 24 <= head.length) {
      // (In the longer kind of this part the form stands further behind.)
      const form = read.getUint16(at + 8, true);
      const said = form === 0xfffe && at + 34 <= head.length ? read.getUint16(at + 32, true) : form;
      if (said !== 1 && said !== 3) return null;
      wave = {
        form: said,
        channels: read.getUint16(at + 10, true),
        hz: read.getUint32(at + 12, true),
        bits: read.getUint16(at + 22, true),
      };
    }
    if (name === 'data') {
      if (!wave || wave.channels === 0 || wave.bits < 8 || wave.hz % AGREE !== 0) return null;
      const { hz, ...how } = wave;
      const from = at + 8;
      const wide = (how.channels * how.bits) / 8;
      const all = Math.floor(Math.min(long, size - from) / wide);
      if (all <= 0) return null;
      const [each, edge] = [samplesIn(hz), Math.round(EDGE * hz)];
      return {
        seconds: all / hz,
        cut: {
          hz,
          wave: how,
          at: Array.from({ length: Math.ceil(all / each) }, (_, k) => {
            const lead = k === 0 ? 0 : edge;
            const [start, stop] = [k * each - lead, Math.min(all, (k + 1) * each + edge)];
            return [from + start * wide, from + stop * wide, lead];
          }),
        },
      };
    }
    // (Every part begins on an even byte.)
    at += 8 + long + (long & 1);
  }
  return null;
}
