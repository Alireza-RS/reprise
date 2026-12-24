// Measures a song from a sound file on the learner's own device. Nothing of
// the file is kept but the numbers, and nothing leaves the device.

import { songsOn } from '../../engine/listen/side';
import { SLICES, SoundMeter } from '../../engine/listen/sound';
import type { Heard } from '../../engine/listen/verdicts';
import { measured } from './along';

/** The rate at which a file is read: more would only be thrown away. */
const RATE = 24_000;

/** Lets the page draw itself between two pieces of work. */
const breathe = () => new Promise<void>((done) => setTimeout(done));

/** Reads and measures a sound file, telling how far it has got. Throws when the browser cannot read it. */
export async function measureFile(
  file: Blob,
  tell: (share: number) => void,
): Promise<{ heard: Heard | null; seconds: number }> {
  const sound = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await file.arrayBuffer());
  const channels = Array.from({ length: sound.numberOfChannels }, (_, i) =>
    sound.getChannelData(i),
  );
  const meter = new SoundMeter(sound.sampleRate);
  for (let from = 0; from < sound.length; from += RATE) {
    const piece = Float32Array.from({ length: Math.min(RATE, sound.length - from) }, (_, i) =>
      channels.reduce((sum, channel) => sum + channel[from + i]! / channels.length, 0),
    );
    meter.push(piece);
    if ((from / RATE) % 5 === 0) {
      tell(from / sound.length);
      await breathe();
    }
  }
  tell(1);
  await breathe();
  const song = songsOn(meter.loud, SLICES, 1)?.songs[0];
  return { heard: song ? measured(meter, 'file', song) : null, seconds: sound.duration };
}
