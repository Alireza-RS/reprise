// Sound in: the microphone, a pitch reading about every hundredth of a
// second, and notes recognised from those readings.

import { signal } from '@preact/signals';
import { PitchDetector } from 'pitchy';
import { PitchTracker, rms, type PitchFrame } from '../engine/input/pitchtracker';
import { hzToMidi } from '../engine/music/pitch';
import { notes } from '../input/hub';
import { audio, perfTimeOf } from './engine';

export type MicState = 'off' | 'asking' | 'on' | 'denied' | 'unavailable' | 'error';

export const micState = signal<MicState>('off');
export const micError = signal('');
/** Loudness of the latest block (about a hundredth of a second), 0..1. */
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

export interface MicFrame extends PitchFrame {
  /** Time of the block's end on the audio clock, in seconds. */
  audioTime: number;
  /** The latest 512 samples. */
  samples: Float32Array;
}

const WINDOW = 2048;
const frameListeners = new Set<(frame: MicFrame) => void>();
let stream: MediaStream | null = null;
let node: AudioWorkletNode | null = null;
let source: MediaStreamAudioSourceNode | null = null;
let tracker = new PitchTracker();
let emitNotes = true;

/** Subscribes to every pitch reading. Returns the function that unsubscribes. */
export function onMicFrame(listener: (frame: MicFrame) => void): () => void {
  frameListeners.add(listener);
  return () => frameListeners.delete(listener);
}

/** Turns note recognition on or off. Singing drills read the raw pitch line instead. */
export function setNoteEvents(on: boolean): void {
  emitNotes = on;
  tracker.reset();
}

export function micSampleRate(): number {
  return audio().sampleRate;
}

/** Asks for the microphone and starts listening. Call from a tap or key press. */
export async function startMic(): Promise<boolean> {
  if (micState.value === 'on') return true;
  if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === 'undefined') {
    micState.value = 'unavailable';
    return false;
  }
  micState.value = 'asking';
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
    await ctx.audioWorklet.addModule(new URL('./worklets/capture.js', document.baseURI).href);
    source = ctx.createMediaStreamSource(stream);
    node = new AudioWorkletNode(ctx, 'capture', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
    });
    const silent = ctx.createGain();
    silent.gain.value = 0;
    source.connect(node).connect(silent).connect(ctx.destination);
    const detector = PitchDetector.forFloat32Array(WINDOW);
    const window = new Float32Array(WINDOW);
    tracker = new PitchTracker();
    let fall = 1;
    node.port.onmessage = (message: MessageEvent<{ samples: Float32Array; time: number }>) => {
      const { samples, time } = message.data;
      window.copyWithin(0, samples.length);
      window.set(samples, WINDOW - samples.length);
      const level = rms(samples);
      const [hz, clarity] = detector.findPitch(window, ctx.sampleRate);
      const t = perfTimeOf(time);
      micLevel.value = level;
      if (fall === 1) fall = 0.5 ** (samples.length / ctx.sampleRate / METER_HALF_LIFE);
      const held = micMeter.value * fall;
      micMeter.value = level > held ? level : held < 0.0005 ? 0 : held;
      const clear = clarity >= 0.9 && level >= 0.01 && hz >= 60 && hz <= 2000;
      if (clear) {
        const exact = hzToMidi(hz);
        const midi = Math.round(exact);
        micReading.value = { hz, midi, cents: (exact - midi) * 100, clarity };
      } else if (micReading.value) {
        micReading.value = null;
      }
      const frame: MicFrame = { t, hz, clarity, rms: level, audioTime: time, samples };
      if (emitNotes) {
        const note = tracker.push(frame);
        if (note) {
          notes.emit({
            midi: note.midi,
            t: note.t,
            source: 'mic',
            cents: note.cents,
            ...(note.stage === 'confirm' ? { confirm: true } : {}),
          });
        }
      }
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
