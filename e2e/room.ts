// A pretend room for the timing tests: the app's own sound leaves its
// "speakers", crosses the room with a delay, and arrives at its
// "microphone", along with whatever a pretend player plays.
//
// Nothing here is in the app. It is put into the page before the app
// starts, by wrapping three things the browser provides: the audio context
// (to find the one the app makes), the connection to the speakers (to hear
// what the app plays), and the microphone (to feed that sound back in).

import type { Page } from '@playwright/test';
import { RATE, sing, type Singer, type SungTone } from '../tests/helpers/voice';

export interface RoomOptions {
  /** How long sound takes from the speakers to the microphone, in milliseconds. */
  delayMs?: number;
  /** How much of the speakers' loudness reaches the microphone, 0 to 1. Zero is headphones. */
  gain?: number;
}

export interface RoomTone {
  /** Start, in seconds on the app's audio clock. */
  at: number;
  hz: number;
  /** Seconds. */
  dur: number;
  gain?: number;
  type?: OscillatorType;
  /** True for a struck sound that dies away; false for a held one. */
  decay?: boolean;
}

export interface RecordedClick {
  /** When it started, in seconds on the app's audio clock. */
  at: number;
  /** Its pitch in hertz, counted from the wave itself. */
  hz: number;
}

/**
 * Builds the room before the page loads, or at once in a page that cannot be
 * loaded again, such as Obsidian's window, where the app has not made a sound yet.
 */
export async function installRoom(
  page: Page,
  options: RoomOptions = {},
  when: 'next load' | 'now' = 'next load',
): Promise<void> {
  const arrive = { delaySeconds: (options.delayMs ?? 60) / 1000, roomGain: options.gain ?? 0.5 };
  if (when === 'now') await page.evaluate(buildRoom, arrive);
  else await page.addInitScript(buildRoom, arrive);
}

/** Runs in the page. */
function buildRoom({ delaySeconds, roomGain }: { delaySeconds: number; roomGain: number }): void {
  const RealContext = window.AudioContext;
  const contexts: AudioContext[] = [];
  const speakerTaps = new WeakMap<BaseAudioContext, GainNode>();
  const realConnect = AudioNode.prototype.connect as (
    this: AudioNode,
    ...args: unknown[]
  ) => unknown;
  /** Everything a context sends to its speakers, as one node that can be listened to. */
  const speakersOf = (ctx: BaseAudioContext): GainNode => {
    let tap = speakerTaps.get(ctx);
    if (!tap) {
      tap = new GainNode(ctx);
      speakerTaps.set(ctx, tap);
    }
    return tap;
  };
  window.AudioContext = class extends RealContext {
    constructor(...args: ConstructorParameters<typeof AudioContext>) {
      super(...args);
      contexts.push(this);
    }
  };
  (AudioNode.prototype as unknown as { connect: unknown }).connect = function (
    this: AudioNode,
    ...args: unknown[]
  ) {
    const result = realConnect.apply(this, args);
    const target = args[0];
    if (target instanceof AudioDestinationNode) realConnect.call(this, speakersOf(target.context));
    return result;
  };

  interface Room {
    input: GainNode;
    fromSpeakers: GainNode;
    delay: DelayNode;
    stream: MediaStream;
  }
  let room: Room | null = null;
  let isAsked = false;
  const theRoom = (): Room => {
    const ctx = contexts[0];
    if (!ctx) throw new Error('The app has not made its sound context yet.');
    if (!room) {
      const input = ctx.createGain();
      const fromSpeakers = ctx.createGain();
      fromSpeakers.gain.value = roomGain;
      const delay = ctx.createDelay(1);
      delay.delayTime.value = delaySeconds;
      const mic = ctx.createMediaStreamDestination();
      realConnect.call(speakersOf(ctx), fromSpeakers);
      realConnect.call(fromSpeakers, input);
      realConnect.call(input, delay);
      realConnect.call(delay, mic);
      room = { input, fromSpeakers, delay, stream: mic.stream };
    }
    return room;
  };
  const isLive = (track: MediaStreamTrack) => track.readyState === 'live';
  navigator.mediaDevices.getUserMedia = async () => {
    const r = theRoom();
    if (!r.stream.getTracks().some(isLive)) {
      // It was let go of before. A real microphone can be had again.
      const mic = contexts[0]!.createMediaStreamDestination();
      realConnect.call(r.delay, mic);
      r.stream = mic.stream;
    }
    isAsked = true;
    return r.stream;
  };

  const w = window as unknown as Record<string, unknown>;
  w.__roomSet = (change: { delaySeconds?: number; gain?: number }) => {
    const r = theRoom();
    if (change.delaySeconds !== undefined) r.delay.delayTime.value = change.delaySeconds;
    if (change.gain !== undefined) r.fromSpeakers.gain.value = change.gain;
  };
  /** A player in the room: tones that reach the microphone by the same path as the speakers' sound. */
  w.__roomPlay = (
    tones: {
      at: number;
      hz: number;
      dur: number;
      gain?: number;
      type?: OscillatorType;
      decay?: boolean;
    }[],
  ) => {
    const ctx = contexts[0]!;
    const r = theRoom();
    for (const tone of tones) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const peak = tone.gain ?? 0.4;
      osc.type = tone.type ?? 'triangle';
      osc.frequency.value = tone.hz;
      env.gain.setValueAtTime(0.0001, tone.at);
      env.gain.exponentialRampToValueAtTime(peak, tone.at + 0.006);
      if (tone.decay !== false) env.gain.exponentialRampToValueAtTime(0.0005, tone.at + tone.dur);
      else {
        env.gain.setValueAtTime(peak, tone.at + Math.max(0.02, tone.dur - 0.03));
        env.gain.linearRampToValueAtTime(0.0001, tone.at + tone.dur);
      }
      realConnect.call(osc, env);
      realConnect.call(env, r.input);
      osc.start(tone.at);
      osc.stop(tone.at + tone.dur + 0.05);
    }
  };
  w.__audioNow = () => contexts[0]?.currentTime ?? null;
  /** What leaves the speakers just now, by when it was made on the audio clock, in seconds. */
  w.__heardNow = () => {
    const { contextTime = 0, performanceTime = 0 } = contexts[0]!.getOutputTimestamp();
    return contextTime + (performance.now() - performanceTime) / 1000;
  };
  w.__isMicOn = () => isAsked && theRoom().stream.getTracks().some(isLive);
  w.__pullOutMic = () => {
    for (const track of theRoom().stream.getTracks()) {
      track.stop();
      track.dispatchEvent(new Event('ended'));
    }
  };
  /** Any sound at all, as samples of sixteen bits written as text. */
  w.__roomSound = (text: string, rate: number, at: number) => {
    const ctx = contexts[0]!;
    const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
    const samples = new Int16Array(bytes.buffer);
    const buffer = ctx.createBuffer(1, samples.length, rate);
    const channel = buffer.getChannelData(0);
    samples.forEach((sample, i) => (channel[i] = sample / 32768));
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    realConnect.call(source, theRoom().input);
    source.start(at);
  };

  // A recorder on the speakers, exact to the sample, for checking what the app really played.
  let blocks: { frame: number; samples: Float32Array }[] = [];
  let recording = false;
  w.__recordStart = async () => {
    const ctx = contexts[0];
    if (!ctx) throw new Error('The app has not made its sound context yet.');
    if (!recording) {
      const code = `registerProcessor('test-recorder', class extends AudioWorkletProcessor {
            process(inputs) {
              const channel = inputs[0] && inputs[0][0];
              // (Now and then the browser gives two blocks in a row the same number.)
              this.at = this.at === undefined ? currentFrame : Math.max(currentFrame, this.at + 128);
              if (channel) this.port.postMessage({ frame: this.at, samples: channel.slice() });
              return true;
            }
          });`;
      await ctx.audioWorklet.addModule(
        URL.createObjectURL(new Blob([code], { type: 'application/javascript' })),
      );
      const node = new AudioWorkletNode(ctx, 'test-recorder', {
        numberOfInputs: 1,
        numberOfOutputs: 0,
      });
      node.port.onmessage = (message: MessageEvent<{ frame: number; samples: Float32Array }>) => {
        blocks.push(message.data);
      };
      realConnect.call(speakersOf(ctx), node);
      recording = true;
    }
    blocks = [];
  };
  /** What was recorded, in one piece. */
  const recorded = () => {
    const rate = contexts[0]!.sampleRate;
    if (blocks.length === 0) return { rate, first: 0, all: new Float32Array(0) };
    const first = blocks[0]!.frame;
    const last = blocks[blocks.length - 1]!;
    const all = new Float32Array(last.frame + last.samples.length - first);
    for (const block of blocks) all.set(block.samples, block.frame - first);
    return { rate, first, all };
  };
  /** How loud the recording gets, and how strong it is at each of the pitches asked for. */
  w.__recordedSound = (pitches: number[]) => {
    const { rate, all } = recorded();
    let peak = 0;
    for (const x of all) peak = Math.max(peak, Math.abs(x));
    const levels = pitches.map((hz) => {
      let [re, im] = [0, 0];
      for (let i = 0; i < all.length; i += 1) {
        // Faded in and out, so that what is cut off at the ends does not smear over other pitches.
        const x = all[i]! * (1 - Math.cos((2 * Math.PI * i) / all.length));
        re += x * Math.cos((2 * Math.PI * hz * i) / rate);
        im += x * Math.sin((2 * Math.PI * hz * i) / rate);
      }
      return (2 * Math.hypot(re, im)) / Math.max(1, all.length);
    });
    return { peak, levels };
  };
  /** All of it, as text that a test can fetch: four bytes a sample. */
  w.__recordedSamples = () => {
    const { rate, first, all } = recorded();
    const bytes = new Uint8Array(all.buffer);
    let text = '';
    for (let i = 0; i < bytes.length; i += 0x8000)
      text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { rate, from: first / rate, packed: btoa(text) };
  };
  /** The starts of the short bursts in what was recorded, with the pitch of each. */
  w.__recordedClicks = () => {
    const { rate, first, all } = recorded();
    const starts: number[] = [];
    let lastLoud = -Infinity;
    for (let i = 0; i < all.length; i += 1) {
      if (Math.abs(all[i]!) > 0.02) {
        if (i - lastLoud > 0.06 * rate) starts.push(i);
        lastLoud = i;
      }
    }
    return starts.map((start) => {
      // Pitch from the wave: count how often it crosses zero in the next fifty-fifth of a second.
      const span = Math.round(0.018 * rate);
      let crossings = 0;
      for (let i = start + 1; i < Math.min(all.length, start + span); i += 1)
        if (all[i - 1]! <= 0 !== all[i]! <= 0) crossings += 1;
      return { at: (first + start) / rate, hz: crossings / 2 / (span / rate) };
    });
  };
}

export function roomSet(page: Page, change: { delayMs?: number; gain?: number }): Promise<void> {
  return page.evaluate(
    (c) =>
      (window as unknown as { __roomSet: (c: unknown) => void }).__roomSet({
        ...(c.delayMs !== undefined ? { delaySeconds: c.delayMs / 1000 } : {}),
        ...(c.gain !== undefined ? { gain: c.gain } : {}),
      }),
    change,
  );
}

export function roomPlay(page: Page, tones: RoomTone[]): Promise<void> {
  return page.evaluate(
    (t) => (window as unknown as { __roomPlay: (t: unknown) => void }).__roomPlay(t),
    tones,
  );
}

/** Whether the app holds the microphone just now. */
export const isMicOn = (page: Page): Promise<boolean> =>
  page.evaluate(() => (window as unknown as { __isMicOn: () => boolean }).__isMicOn());

/** The microphone is pulled out, or another program takes it. */
export const pullOutMic = (page: Page): Promise<void> =>
  page.evaluate(() => (window as unknown as { __pullOutMic: () => void }).__pullOutMic());

/** The app's audio clock, in seconds. The app must have made its sound context first. */
export function audioNow(page: Page): Promise<number> {
  return page.evaluate(
    () => (window as unknown as { __audioNow: () => number | null }).__audioNow() ?? 0,
  );
}

/**
 * Somebody sings in the room: a made-up voice, breath and all, that reaches
 * the microphone by the same path as the speakers' sound. The tones count
 * from `at`, in seconds on the app's audio clock.
 */
export function roomSing(
  page: Page,
  at: number,
  tones: readonly SungTone[],
  singer: Singer = {},
): Promise<void> {
  const seconds = Math.max(...tones.map((t) => t.at + t.dur)) + 0.1;
  return roomSound(page, at, sing(tones, seconds, singer));
}

/**
 * Any sound in the room, such as a made-up guitar: samples between -1 and 1,
 * heard from `at`, in seconds on the app's audio clock.
 */
export function roomSound(
  page: Page,
  at: number,
  sound: Float32Array,
  rate: number = RATE,
): Promise<void> {
  const samples = Int16Array.from(sound, (x) => 32767 * Math.max(-1, Math.min(1, x)));
  const text = Buffer.from(samples.buffer).toString('base64');
  return page.evaluate(
    ([sound, rate, from]) =>
      (
        window as unknown as { __roomSound: (text: string, rate: number, at: number) => void }
      ).__roomSound(sound, rate, from),
    [text, rate, at] as const,
  );
}

/** Starts (or restarts) recording what the app sends to its speakers. The app must have made a sound first. */
export function recordStart(page: Page): Promise<void> {
  return page.evaluate(() =>
    (window as unknown as { __recordStart: () => Promise<void> }).__recordStart(),
  );
}

export function recordedClicks(page: Page): Promise<RecordedClick[]> {
  return page.evaluate(() =>
    (window as unknown as { __recordedClicks: () => RecordedClick[] }).__recordedClicks(),
  );
}

/** How loud the recording gets, from 0 to 1, and how strong it is at each of the given pitches in hertz. */
export function recordedSound(
  page: Page,
  pitches: readonly number[] = [],
): Promise<{ peak: number; levels: number[] }> {
  return page.evaluate(
    (p) =>
      (
        window as unknown as {
          __recordedSound: (p: readonly number[]) => { peak: number; levels: number[] };
        }
      ).__recordedSound(p),
    pitches,
  );
}

export interface Recording {
  /** Samples a second, and when the first of them came, on the audio clock. */
  rate: number;
  from: number;
  samples: Float32Array;
}

/** Everything that was recorded, to be looked at sample by sample. */
export async function recordedSamples(page: Page): Promise<Recording> {
  const { rate, from, packed } = await page.evaluate(() =>
    (
      window as unknown as {
        __recordedSamples: () => { rate: number; from: number; packed: string };
      }
    ).__recordedSamples(),
  );
  const bytes = Uint8Array.from(Buffer.from(packed, 'base64'));
  return { rate, from, samples: new Float32Array(bytes.buffer) };
}
