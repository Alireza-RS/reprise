// The cable: Web MIDI. Listens on every input, survives plugging and
// unplugging, and passes on only the keys the learner pressed.

import { signal } from '@preact/signals';
import { describeMidi, isPlayedNote, parseMidi } from '../engine/input/midi';
import { lifts, midiKeys, notes, pedal } from '../input/hub';

export type MidiState = 'off' | 'asking' | 'on' | 'denied' | 'unavailable';

export const midiState = signal<MidiState>('off');
/** Names of the inputs found. */
export const midiInputs = signal<string[]>([]);
/** The last message that was not a timing signal, in words. */
export const midiLast = signal('');
/** How many timing signals (clock, active sensing) have arrived: proof the cable carries data even before a key is pressed. */
export const midiTicks = signal(0);
/** How many notes arrived on channels other than the chosen one (the keyboard's backing band). */
export const midiOtherChannels = signal(0);

let access: MIDIAccess | null = null;
let channel = 1;

export function setMidiChannel(value: number): void {
  channel = Math.min(16, Math.max(1, Math.round(value)));
}

/** The channel the learner's own keys are taken from. */
export function midiChannel(): number {
  return channel;
}

function attach(): void {
  if (!access) return;
  const names: string[] = [];
  access.inputs.forEach((input) => {
    names.push(input.name ?? 'Unnamed input');
    input.onmidimessage = (event: MIDIMessageEvent) => {
      if (!event.data) return;
      const message = parseMidi(event.data);
      if (message.kind === 'realtime') {
        midiTicks.value += 1;
        return;
      }
      midiLast.value = describeMidi(message);
      const t = event.timeStamp || performance.now();
      if (message.kind === 'note-on' && message.channel !== null) {
        midiKeys.emit({
          midi: message.note!,
          channel: message.channel,
          velocity: message.velocity ?? 0,
          t,
        });
      }
      if (isPlayedNote(message, channel)) {
        notes.emit({ midi: message.note!, velocity: message.velocity, t, source: 'midi' });
      } else if (message.kind === 'note-on') {
        midiOtherChannels.value += 1;
      } else if (message.channel === channel) {
        if (message.kind === 'note-off') lifts.emit({ midi: message.note!, t, source: 'midi' });
        // Controller 64 is the pedal that holds notes: down from the middle of its travel on.
        if (message.kind === 'control' && message.controller === 64)
          pedal.emit((message.value ?? 0) >= 64);
      }
    };
  });
  midiInputs.value = names;
}

/** Asks for the cable. Call from a tap or key press: browsers show a permission prompt. */
export async function startMidi(): Promise<boolean> {
  if (midiState.value === 'on') return true;
  if (typeof navigator.requestMIDIAccess !== 'function') {
    midiState.value = 'unavailable';
    return false;
  }
  midiState.value = 'asking';
  try {
    access = await navigator.requestMIDIAccess({ sysex: false });
    access.onstatechange = () => attach();
    attach();
    midiState.value = 'on';
    return true;
  } catch {
    midiState.value = 'denied';
    return false;
  }
}

/** Lets go of the cable, so that another program can use it. */
export function stopMidi(): void {
  if (!access) return;
  access.onstatechange = null;
  access.inputs.forEach((input) => {
    input.onmidimessage = null;
    void input.close();
  });
  access = null;
  midiInputs.value = [];
  midiState.value = 'off';
}

/** Whether the browser already holds permission for MIDI, without asking. */
export async function midiPermission(): Promise<'granted' | 'denied' | 'prompt' | 'unknown'> {
  try {
    const status = await navigator.permissions.query({ name: 'midi' as PermissionName });
    return status.state;
  } catch {
    return 'unknown';
  }
}
