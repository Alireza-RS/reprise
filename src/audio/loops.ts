// A beat that is a recording (see engine/flow/loops), ready to be played round
// and round. Its sound is fetched and unpacked when it is first wanted.

import type { ReadyBeat } from './beats';
import { audio } from './engine';
import { latenessOf } from './instruments';

/** Where the sound of a loop comes from, and which stretch of it is the loop. */
export interface LoopSource {
  /** What the sound is kept under while it is in memory. */
  key: string;
  file: () => Promise<ArrayBuffer>;
  /**
   * Whether the file begins with one sample that stands alone in silence (see
   * scripts/beats.py). Decoders put a moment of silence before everything, and
   * not all of them the same: by that sample the shift is found.
   */
  marked: boolean;
  /** Where the loop begins in the file as it was made, and how long it is, in seconds. */
  from: number;
  long: number;
  /** How many bars that is. */
  bars: number;
}

interface Sound {
  buffer: AudioBuffer;
  late: number;
}

/**
 * The sounds that were unpacked last. Unpacked, a second of sound in two
 * channels takes 380,000 bytes: an instrumental of four minutes is ninety
 * million. So only two are kept, the one that plays and the one before it.
 */
const sounds = new Map<string, Promise<Sound>>();
const KEPT = 2;

async function unpack(source: LoopSource): Promise<Sound> {
  const file = await source.file();
  // This kind of context may work before anybody has touched the page. It unpacks to the
  // sound card's own number of samples a second, so that nothing is converted twice.
  const context = new OfflineAudioContext(2, 1, audio().sampleRate);
  // (Unpacking takes the bytes away from whoever holds them, hence the copy.)
  const buffer = await context.decodeAudioData(file.slice(0));
  const late = source.marked ? latenessOf(buffer.getChannelData(0), buffer.sampleRate) : 0;
  return { buffer, late };
}

/** The sound of a loop, unpacked, or found again. */
function soundOfLoop(source: LoopSource): Promise<Sound> {
  const known = sounds.get(source.key);
  // The one that was wanted last is forgotten last.
  sounds.delete(source.key);
  const sound = known ?? unpack(source);
  sounds.set(source.key, sound);
  sound.catch(() => {
    if (sounds.get(source.key) === sound) sounds.delete(source.key);
  });
  for (const old of [...sounds.keys()].slice(0, -KEPT)) sounds.delete(old);
  return sound;
}

/** Lets go of a sound: its file is gone, or another one is kept under its name. */
export const forgetLoop = (key: string): void => void sounds.delete(key);

/**
 * A loop, ready to be played `rate` times as fast as it was recorded, its
 * round counted as so many bars. Faster or slower it is also higher or lower,
 * as a record is on a turntable that runs at another speed: nothing is
 * stretched, so nothing is smeared.
 *
 * The round begins on a whole sample and is a whole number of samples long.
 * That moves a bar line by a hundred-thousandth of a second at the most, and
 * it is what lets the sound card hand the recording on untouched: from a place
 * between two samples it would have to make every sample anew out of its two
 * neighbours, and that takes the shine off cymbals.
 */
export async function readyLoop(
  source: LoopSource,
  { rate, bars }: { rate: number; bars: number } = { rate: 1, bars: source.bars },
): Promise<ReadyBeat> {
  const sound = soundOfLoop(source);
  const { buffer, late } = await sound;
  const hz = buffer.sampleRate;
  const lead = Math.round(Math.min(source.from + late, Math.max(0, buffer.duration - 0.1)) * hz);
  // A file may end a hair before its last bar does.
  const long = Math.min(Math.round(source.long * hz), buffer.length - lead) / hz;
  return { buffer, seconds: long / rate, bar: long / rate / bars, lead: lead / hz, rate };
}
