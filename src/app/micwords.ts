// What the state of the microphone means, and what to do about it.

import type { MicState } from '../audio/mic';
import { HOST } from './host';

const IN_OBSIDIAN = HOST === 'obsidian';

export const MIC_TEXT: Record<MicState, string> = {
  off: 'Not switched on yet.',
  asking: IN_OBSIDIAN
    ? 'Waiting for the microphone. If the device asks, allow it for Obsidian.'
    : 'Waiting for you to allow the microphone in the browser prompt.',
  on: 'Listening.',
  denied: IN_OBSIDIAN
    ? 'This device does not let Obsidian use the microphone, or it has none. On Windows, look in Settings, Privacy & security, Microphone, and allow it for desktop apps. On a phone, look at the permissions of the Obsidian app. Then press the button again.'
    : 'The browser was told not to allow the microphone. Allow it for this site in the address bar, then press the button again.',
  unavailable: IN_OBSIDIAN
    ? 'This device offers Obsidian no microphone. Check that one is plugged in and switched on.'
    : 'This browser or device offers no microphone to web pages.',
  error: 'The microphone could not be started.',
};
