// The sounds of the beats are fetched when the first beat is wanted. On a web
// page that can fail, and then the page says so.

import { signal } from '@preact/signals';
import { readyBeat, type BeatSaid, type ReadyBeat } from '../../audio/beats';

const isMissing = signal(false);

/** The beat, ready to be played, or nothing where its sounds could not be fetched. */
export async function fetchBeat(said: BeatSaid): Promise<ReadyBeat | null> {
  const beat = await readyBeat(said).catch(() => null);
  isMissing.value = beat === null;
  return beat;
}

/** Says that they are missing, for as long as they are. */
export const NoBeat = () =>
  isMissing.value ? (
    <p class="note-box small" role="alert" data-testid="no-beat">
      The sounds of the beats could not be fetched. Is this device connected? Press the button once
      more, and the app tries again. They are needed only once: from then on the beats play without
      a connection too.
    </p>
  ) : null;
