// The sound in a file, as the numbers it is made of.

import { RATE } from '../engine/transcribe/picture';

/** The file holds no sound that this browser can read, or too much of it. */
export class NoSound extends Error {}

/** So long the browser may take to say how long a recording is, in milliseconds. */
const PATIENCE = 4000;

/**
 * How long a recording is, in seconds, as far as its file says so. Unpacked, sound takes ten times the
 * room and more, so this is asked before. Null when the browser cannot tell.
 */
export function lengthOf(file: Blob): Promise<number | null> {
  return new Promise((resolve) => {
    const player = new Audio();
    const url = URL.createObjectURL(file);
    const tell = (seconds: number | null) => {
      clearTimeout(timer);
      player.onloadedmetadata = null;
      player.onerror = null;
      player.removeAttribute('src');
      player.load();
      URL.revokeObjectURL(url);
      resolve(seconds !== null && Number.isFinite(seconds) ? seconds : null);
    };
    const timer = setTimeout(() => tell(null), PATIENCE);
    player.preload = 'metadata';
    player.onloadedmetadata = () => tell(player.duration);
    player.onerror = () => tell(null);
    player.src = url;
  });
}

/**
 * One channel of a recording, `RATE` samples a second. The browser itself reads
 * whatever it could play: MP3, AAC, FLAC, Ogg, WAV, and the sound of a film.
 */
export async function soundOf(file: Blob): Promise<Float32Array> {
  const data = await file.arrayBuffer();
  // (Nothing is played here. This is only the shortest way to say in which form the sound is wanted.)
  const room = new OfflineAudioContext(1, 1, RATE);
  let read: AudioBuffer;
  try {
    read = await room.decodeAudioData(data);
  } catch {
    throw new NoSound('This file holds no sound that can be read here.');
  }
  // All channels together, in the place of the first one.
  const out = read.getChannelData(0);
  const others = Array.from({ length: read.numberOfChannels - 1 }, (_, i) =>
    read.getChannelData(i + 1),
  );
  if (others.length === 0) return out;
  const share = 1 / read.numberOfChannels;
  for (let i = 0; i < out.length; i += 1) {
    let sum = out[i]!;
    for (const other of others) sum += other[i]!;
    out[i] = sum * share;
  }
  return out;
}
