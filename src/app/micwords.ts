// What the state of the microphone means, and what to do about it.

import type { MicState } from '../audio/mic';
import type { Both } from './farsi';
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

/** The same on a page that is read in Farsi, for the states in which nothing is heard. */
const IN_FARSI: Partial<Record<MicState, string>> = {
  denied: IN_OBSIDIAN
    ? 'Obsidian اجازهٔ میکروفن ندارد، یا اینجا میکروفنی نیست. در ویندوز از Settings به Privacy & security و بعد به Microphone برو و آن را برای desktop apps روشن کن. در گوشی، در تنظیمات اپ Obsidian به میکروفن اجازه بده. بعد دوباره دکمه را بزن.'
    : 'مرورگر اجازهٔ میکروفن ندارد. کنار آدرس سایت، اجازه‌اش را بده و دوباره دکمه را بزن.',
  unavailable: IN_OBSIDIAN
    ? 'میکروفنی پیدا نشد. ببین وصل و روشن است یا نه.'
    : 'با این مرورگر نمی‌شود از میکروفن استفاده کرد. یک مرورگر دیگر را امتحان کن.',
};

/** Why the microphone hears nothing. */
export const micTrouble = (state: MicState): Both => [
  IN_FARSI[state] ?? 'میکروفن روشن نشد.',
  MIC_TEXT[state],
];
