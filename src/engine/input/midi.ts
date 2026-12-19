// Reads raw MIDI bytes. The Web MIDI API hands over each message as a few
// bytes: a status byte (what kind of message, and on which of 16 channels)
// and up to two data bytes.

import { noteName } from '../music/notes';

export interface MidiMessage {
  kind:
    | 'note-on'
    | 'note-off'
    | 'control'
    | 'program'
    | 'bend'
    | 'pressure'
    | 'realtime'
    | 'system'
    | 'unknown';
  /** 1 to 16, or null for messages that have no channel. */
  channel: number | null;
  note?: number;
  velocity?: number;
  /** Controller number and value, for control changes. */
  controller?: number;
  value?: number;
}

export function parseMidi(bytes: ArrayLike<number>): MidiMessage {
  const status = bytes[0] ?? 0;
  if (status >= 0xf8) return { kind: 'realtime', channel: null }; // clock, active sensing: sent constantly, carry no notes
  if (status >= 0xf0) return { kind: 'system', channel: null };
  if (status < 0x80) return { kind: 'unknown', channel: null };
  const channel = (status & 0x0f) + 1;
  const a = bytes[1] ?? 0;
  const b = bytes[2] ?? 0;
  switch (status & 0xf0) {
    case 0x90:
      // A note-on with velocity 0 is the common way of sending a note-off.
      return b > 0
        ? { kind: 'note-on', channel, note: a, velocity: b }
        : { kind: 'note-off', channel, note: a, velocity: 0 };
    case 0x80:
      return { kind: 'note-off', channel, note: a, velocity: b };
    case 0xb0:
      return { kind: 'control', channel, controller: a, value: b };
    case 0xc0:
      return { kind: 'program', channel, value: a };
    case 0xe0:
      return { kind: 'bend', channel, value: (b << 7) | a };
    default:
      return { kind: 'pressure', channel };
  }
}

/** A sentence for the set-up screen: "Channel 1, note C4 (60), velocity 64". */
export function describeMidi(message: MidiMessage): string {
  switch (message.kind) {
    case 'note-on':
      return `Channel ${message.channel}, note ${noteName(message.note ?? 0)} (${message.note}), velocity ${message.velocity}`;
    case 'note-off':
      return `Channel ${message.channel}, ${noteName(message.note ?? 0)} released`;
    case 'control':
      return `Channel ${message.channel}, controller ${message.controller} set to ${message.value}`;
    case 'program':
      return `Channel ${message.channel}, voice changed to number ${(message.value ?? 0) + 1}`;
    case 'bend':
      return `Channel ${message.channel}, pitch bend`;
    case 'pressure':
      return `Channel ${message.channel}, key pressure`;
    case 'realtime':
      return 'Timing signal (ignored)';
    case 'system':
      return 'System message (ignored)';
    default:
      return 'Unrecognised message';
  }
}

/**
 * Whether a message is a key the learner pressed. Home keyboards with
 * automatic accompaniment send the played keys on channel 1 and the backing
 * band on other channels (commonly bass on 2, chords on 3 and drums on 10),
 * so only the chosen channel counts.
 */
export function isPlayedNote(message: MidiMessage, channel = 1): boolean {
  return message.kind === 'note-on' && message.channel === channel;
}
