// Whether the app hears itself. What it plays along with a singer is meant for
// headphones: out of a loudspeaker it goes back in through the microphone, and
// the app would take it for good singing.

import { audio, playNote } from '../../audio/engine';
import { micSampleRate, onMicFrame } from '../../audio/mic';
import { VoiceEar } from '../../engine/voice/ear';

/** How loud a tune is played along with the singer. */
export const ALONG = 0.22;

/** A short note is sounded, as loud as what is to be played, and looked for in what the microphone gives. */
export function hearsItself(midi: number): Promise<boolean> {
  const ear = new VoiceEar(micSampleRate());
  const from = audio().currentTime + 0.3;
  const until = playNote(midi, { when: from, dur: 0.4, voice: 'hum', gain: ALONG });
  let [before, during] = [0, 0];
  return new Promise((tell) => {
    const end = (answer: boolean) => {
      stop();
      window.clearTimeout(patience);
      tell(answer);
    };
    const stop = onMicFrame(({ samples, t, audioTime }) => {
      const isThere = ear.hear(samples, t).fits.some((fit) => Math.abs(fit.midi - midi) < 0.4);
      if (audioTime < from) before += Number(isThere);
      else if (audioTime < until + 0.4) during += Number(isThere);
      else end(before < 3 && during >= 12);
    });
    const patience = window.setTimeout(() => end(false), 3000);
  });
}
