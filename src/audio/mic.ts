// Sound in: the microphone, a pitch reading about every hundredth of a
// second, and notes recognised from those readings.

import { signal } from '@preact/signals';
import { captureWorkletUrl } from '../app/host';
import { Ear, type EarFrame } from '../engine/input/ear';
import { hzToMidi } from '../engine/music/pitch';
import { notes, taps } from '../input/hub';
import { audio, perfTimeOf, soundingOwn } from './engine';

export type MicState = 'off' | 'asking' | 'on' | 'denied' | 'unavailable' | 'error';

export const micState = signal<MicState>('off');
export const micError = signal('');
/** Loudness of the latest block (about a hundredth of a second), 0..1. Everything the microphone picks up counts. */
export const micLevel = signal(0);
/**
 * Loudness for a level bar: it jumps up at once and falls back slowly, as a
 * sound engineer's meter does. A clap lasts a few hundredths of a second;
 * shown raw it would be gone before the eye caught it.
 */
export const micMeter = signal(0);
/** Seconds for the level bar to fall to half once the sound stops. */
const METER_HALF_LIFE = 0.3;
/** The latest clear pitch, or null when there is none. */
export const micReading = signal<{
  hz: number;
  midi: number;
  cents: number;
  clarity: number;
} | null>(null);

export interface MicFrame extends EarFrame {
  /** Time of the block's end on the audio clock, in seconds. */
  audioTime: number;
  /** The latest 512 samples, exactly as the microphone gave them (the metronome's click included). */
  samples: Float32Array;
}

const frameListeners = new Set<(frame: MicFrame) => void>();
let stream: MediaStream | null = null;
let node: AudioWorkletNode | null = null;
let source: MediaStreamAudioSourceNode | null = null;
let ear: Ear | null = null;
let emitNotes = true;
let emitTaps = false;

/** Subscribes to every pitch reading. Returns the function that unsubscribes. */
export function onMicFrame(listener: (frame: MicFrame) => void): () => void {
  frameListeners.add(listener);
  return () => frameListeners.delete(listener);
}

/** Turns note recognition on or off. Singing drills read the raw pitch line instead. */
function setNoteEvents(on: boolean): void {
  emitNotes = on;
  if (ear) {
    ear.tracking = on;
    ear.resetNotes();
  }
}

let holds = 0;

/**
 * Whoever listens to a voice or to a record asks for this: until the function
 * it returns is called, nothing the microphone hears counts as a note played.
 * Several parts of a page may ask at the same time.
 */
export function holdNotes(): () => void {
  if (++holds === 1) setNoteEvents(false);
  let isHeld = true;
  return () => {
    if (!isHeld) return;
    isHeld = false;
    if (--holds === 0) setNoteEvents(true);
  };
}

/**
 * Lets sounds heard by the microphone count as taps: a clap, a tap on the
 * table, a struck note. Off unless a drill asks, because a room is full of
 * sudden sounds that are not the learner.
 */
export function setMicTaps(on: boolean): void {
  emitTaps = on;
}

export function micSampleRate(): number {
  return audio().sampleRate;
}

/** Asks for the microphone and starts listening. Call from a tap or key press. */
export function startMic(): Promise<boolean> {
  // Two parts of the app may ask at the same moment: they share one answer, and one microphone.
  starting ??= openMic().finally(() => (starting = null));
  return starting;
}

let starting: Promise<boolean> | null = null;

async function openMic(): Promise<boolean> {
  if (micState.value === 'on') return true;
  if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === 'undefined') {
    micState.value = 'unavailable';
    return false;
  }
  micState.value = 'asking';
  // Wake the sound clock now, while the tap that asked for the microphone still counts as a tap:
  // a browser may refuse to start sound once a permission prompt has come and gone.
  audio();
  try {
    // Voice processing is switched off: echo cancelling and noise suppression bend musical pitch.
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: 1,
      },
    });
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    micState.value =
      name === 'NotAllowedError' || name === 'SecurityError'
        ? 'denied'
        : name === 'NotFoundError'
          ? 'unavailable'
          : 'error';
    micError.value = error instanceof Error ? error.message : String(error);
    return false;
  }
  try {
    const ctx = audio();
    await ctx.audioWorklet.addModule(captureWorkletUrl());
    source = ctx.createMediaStreamSource(stream);
    node = new AudioWorkletNode(ctx, 'capture', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
    });
    const silent = ctx.createGain();
    silent.gain.value = 0;
    source.connect(node).connect(silent).connect(ctx.destination);
    const listening = new Ear(ctx.sampleRate);
    listening.tracking = emitNotes;
    ear = listening;
    let fall = 1;
    // A note that was the app's own sound coming back: its follow-up is dropped too.
    let echoAt = -1;
    node.port.onmessage = (message: MessageEvent<{ samples: Float32Array; time: number }>) => {
      const { samples, time } = message.data;
      const t = perfTimeOf(time);
      const heard = listening.push(samples, t);
      const { hz, clarity, rms: level, raw } = heard.frame;
      micLevel.value = raw;
      if (fall === 1) fall = 0.5 ** (samples.length / ctx.sampleRate / METER_HALF_LIFE);
      const held = micMeter.value * fall;
      micMeter.value = raw > held ? raw : held < 0.0005 ? 0 : held;
      const clear = clarity >= 0.9 && level >= 0.01 && hz >= 60 && hz <= 2000;
      if (clear) {
        const exact = hzToMidi(hz);
        const midi = Math.round(exact);
        micReading.value = { hz, midi, cents: (exact - midi) * 100, clarity };
      } else if (micReading.value) {
        micReading.value = null;
      }
      // While the app itself is making a note, sudden sounds are most likely that note.
      if (emitTaps && heard.onsets.length > 0 && !soundingOwn(time)) {
        for (const onset of heard.onsets) taps.emit({ t: onset, source: 'mic' });
      }
      const note = heard.note;
      if (note) {
        // The app's own note, out of the speakers and back in: not the learner's playing.
        const echo =
          note.stage === 'confirm'
            ? note.t === echoAt
            : soundingOwn(time, ((note.midi % 12) + 12) % 12);
        if (echo) echoAt = note.t;
        else {
          notes.emit({
            midi: note.midi,
            t: note.t,
            onset: note.onset,
            source: 'mic',
            cents: note.cents,
            ...(note.stage === 'confirm' ? { confirm: true } : {}),
          });
        }
      }
      const frame: MicFrame = { ...heard.frame, t, audioTime: time, samples };
      for (const listener of [...frameListeners]) listener(frame);
    };
    stream.getAudioTracks()[0]?.addEventListener('ended', () => stopMic());
    micState.value = 'on';
    return true;
  } catch (error) {
    micState.value = 'error';
    micError.value = error instanceof Error ? error.message : String(error);
    stopMic(false);
    return false;
  }
}

export function stopMic(resetState = true): void {
  node?.port.close();
  node?.disconnect();
  source?.disconnect();
  stream?.getTracks().forEach((track) => track.stop());
  node = null;
  source = null;
  stream = null;
  ear = null;
  micLevel.value = 0;
  micMeter.value = 0;
  micReading.value = null;
  if (resetState) micState.value = 'off';
}

/** The live stream, for recording. Null when the microphone is off. */
export function micStream(): MediaStream | null {
  return stream;
}

/** Whether the browser already holds permission for the microphone, without asking. */
export async function micPermission(): Promise<'granted' | 'denied' | 'prompt' | 'unknown'> {
  try {
    const status = await navigator.permissions.query({ name: 'microphone' as PermissionName });
    return status.state;
  } catch {
    return 'unknown';
  }
}
