// Sound out: one audio context, a piano (see piano.ts), a small synthesiser and a
// click. Notes are the piano's. What is made from oscillators here is for lessons
// in which a tone itself is the subject, for singers, and for as long as the piano
// is not there yet.

import { signal } from '@preact/signals';
import { hzToMidi, midiToHz } from '../engine/music/pitch';
import { CLICK_ACCENT_HZ, CLICK_HZ, CLICK_SECONDS, clickEnvelope } from '../engine/time/clicksound';
import type { Instrument } from '../engine/score/players';
import type { Shift, Step } from '../engine/player/piece';
import type { Swell } from '../engine/score/playing';
import { vowelLevels } from '../engine/voice/vowels';
import { holdInstrument, soundInstrument, type HeldNote, type Sounded } from './instruments';
import { holdPiano, strikePiano } from './piano';
import { holdAt, pianoIn, placeInto, type Place } from './seats';

let context: AudioContext | null = null;
/** Everything the app sounds passes through here: it is turned down for a moment when a tune is stopped. */
let master: GainNode | null = null;
/** After it, the loudness the learner has chosen. */
let loudness: GainNode | null = null;
/** And last a door, which is shut while the sound is held. */
let door: GainNode | null = null;

/** The app's own full loudness: a little under the most the sound card takes, so that several notes at once do not crackle. */
const FULL = 0.9;

/** What the learner has chosen about sound. */
const chosen = { loudness: 1, voice: 'keys' as Voice, chime: true };

/** Tells the sound engine what the learner has chosen: at once, also for what is sounding now. */
export function setSound(next: { loudness: number; voice: Voice; chime: boolean }): void {
  Object.assign(chosen, next);
  if (!loudness || !context) return;
  // Over a few hundredths of a second: a sudden step would be heard as a crack.
  const t = context.currentTime;
  loudness.gain.cancelScheduledValues(t);
  loudness.gain.setValueAtTime(loudness.gain.value, t);
  loudness.gain.linearRampToValueAtTime(level(), t + 0.04);
}

const level = () => FULL * Math.min(1, Math.max(0, chosen.loudness));

/**
 * The notes the app itself is sounding, so that the microphone code can tell
 * the app's own voice from the learner's playing. Each entry is a note name
 * (0 for C to 11 for B, or null for a drum, which might be taken for any of
 * them) and the stretch of audio-clock time it sounds for.
 */
const ownSounds: {
  pc: number | null;
  from: number;
  until: number;
  into: AudioNode | undefined;
}[] = [];
/** How long after one of its own notes ends the app still expects to hear it ring in the room and come back through the microphone, in seconds. */
const OWN_SOUND_TAIL = 0.5;

/** Notes down that the app sounds something, at a frequency or, for a drum, at none that could be named. */
export function noteOwnSound(
  hz: number | null,
  from: number,
  until: number,
  into?: AudioNode,
): void {
  const now = context?.currentTime ?? 0;
  while (ownSounds.length > 0 && ownSounds[0]!.until + OWN_SOUND_TAIL < now - 1) ownSounds.shift();
  const pc = hz === null ? null : ((Math.round(hzToMidi(hz)) % 12) + 12) % 12;
  ownSounds.push({ pc, from, until, into });
}

/** Sounds that were on their way through here have been cut off: from now on they are not the app's any more. */
export function endOwnSounds(into: AudioNode, at: number): void {
  for (const sound of ownSounds) {
    if (sound.into !== into) continue;
    sound.until = Math.min(sound.until, at);
    // What had not begun yet will never be heard.
    if (sound.from > at) sound.from = Infinity;
  }
}

/**
 * Whether the app itself is sounding a note of this name at a moment on the
 * audio clock (or was, within the last half second). With no note name:
 * whether it is sounding anything at all.
 */
export function soundingOwn(audioSeconds: number, pc?: number, tail = OWN_SOUND_TAIL): boolean {
  return ownSounds.some(
    (s) =>
      (pc === undefined || s.pc === null || s.pc === pc) &&
      audioSeconds >= s.from - 0.02 &&
      audioSeconds <= s.until + tail,
  );
}

/** What goes on for longer than one note, through its rests too: a row of notes, a metronome, a tone that is held. */
const going = new Set<{ into: AudioNode; until: number }>();

/** Notes down that something goes on through here, to its end or until it is ended. Returns how to say that it is over. */
export function goesOn(into: AudioNode, until = Infinity): () => void {
  const now = soundTime();
  for (const one of going) if (one.until < now) going.delete(one);
  const one = { into, until };
  going.add(one);
  return () => void going.delete(one);
}

/** Where a way that something sounds through leads, and those that were shut for good. */
const leadsTo = new WeakMap<AudioNode, AudioNode>();
const shut = new WeakSet<AudioNode>();
const isOpen = (way: AudioNode | undefined): boolean =>
  !way || (!shut.has(way) && isOpen(leadsTo.get(way)));

/** Ends whatever goes through here, now and later. */
export function shutWay(way: GainNode): void {
  shut.add(way);
  way.gain.setTargetAtTime(0, soundTime(), 0.01);
  window.setTimeout(() => way.disconnect(), 120);
}

/** What is over so soon is not worth holding, in seconds. */
const NEARLY_OVER = 0.3;

/** Whether anything plays that could be held. */
export function isSounding(): boolean {
  const soon = soundTime() + NEARLY_OVER;
  return [...going, ...ownSounds].some(({ into, until }) => until > soon && isOpen(into));
}

/** Up to this share of the most a sound card takes, sound passes untouched. */
export const UNBENT = 0.8;
/** The loudest that may come in, as a multiple of the most a sound card takes. */
const REACH = 2;

/**
 * What a sound card does with more than it takes is to cut it off, which
 * crackles. Several notes struck at once can be that much. So the last thing
 * before the loudspeaker is a bend: nothing happens to what is quieter than
 * `UNBENT`, and what is louder is rounded off instead of cut. It takes no time,
 * which a hand that turns the sound down would.
 */
export function bentAt(x: number): number {
  const over = Math.abs(x) - UNBENT;
  if (over <= 0) return x;
  return Math.sign(x) * (UNBENT + (1 - UNBENT) * Math.tanh(over / (1 - UNBENT)));
}

function bent(): Float32Array<ArrayBuffer> {
  const points = 8193;
  const curve = new Float32Array(points);
  for (let i = 0; i < points; i += 1)
    curve[i] = bentAt(((2 * i) / (points - 1) - 1) * REACH) / REACH;
  return curve;
}

/** The shared audio context. Browsers only let sound start after a tap or key press, so call this from one. */
export function audio(): AudioContext {
  if (!context) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    context = new Ctor({ latencyHint: 'interactive' });
    master = context.createGain();
    loudness = context.createGain();
    loudness.gain.value = level();
    // Sounds are counted in halves on their way through the bend, which knows nothing above one.
    const halved = context.createGain();
    halved.gain.value = 1 / REACH;
    const bend = context.createWaveShaper();
    bend.curve = bent();
    const whole = context.createGain();
    whole.gain.value = REACH;
    door = context.createGain();
    master.connect(halved).connect(bend).connect(whole).connect(loudness);
    loudness.connect(door).connect(context.destination);
    // (Chrome passes over whatever nothing goes through, and what the door was told to do in that time would
    // be lost: it would stay shut. A silence that never ends keeps it awake.)
    const silence = context.createConstantSource();
    silence.offset.value = 0;
    silence.connect(door);
    silence.start();
  }
  // (Whoever asks for it wants something to be heard. What is held then is over, or goes on beside it.)
  if (isHeld.peek()) letGo(true);
  else if (context.state === 'suspended') void context.resume();
  return context;
}

/** What the sound card's clock says, in seconds. Asking wakes nothing. */
export const soundTime = (): number => context?.currentTime ?? 0;

/** Lets the sound card rest while the app is out of sight. The next sound wakes it. */
export function restAudio(): void {
  // (Whatever was held has been ended by now.)
  letGo();
  void context?.suspend();
}

/** Gives the sound card back for good. */
export function endAudio(): void {
  void context?.close();
  context = null;
  master = null;
  loudness = null;
  door = null;
  ownSounds.length = 0;
  going.clear();
  for (const { timer } of dues) window.clearTimeout(timer);
  dues.clear();
  window.clearTimeout(stopping);
  stops.length = 0;
  goingSince = 0;
  isHeld.value = false;
}

export function output(): AudioNode {
  audio();
  return master!;
}

/**
 * Resolves once the audio clock is running. A browser keeps a new audio
 * context asleep until the page has been tapped or a key pressed, and waking
 * it takes a moment; anything that must be timed waits for this first.
 */
export async function audioReady(): Promise<AudioContext> {
  const ctx = audio();
  if (ctx.state !== 'running') {
    try {
      await ctx.resume();
    } catch {
      // Still asleep: sounds will simply start when it wakes.
    }
  }
  return ctx;
}

// Two clocks, and the bridge between them.
//
// The audio clock counts the samples the app has made. A sample made "now"
// is heard a little later: it still has to travel through the sound card.
// The browser reports, as a pair, which sample is leaving the speakers right
// now and what the page's clock said at that instant. The two functions
// below use that pair, so "the page-clock time of an audio time" means the
// moment that sound is heard, as far as the browser can tell, and not the
// moment it was made.

/** The delay from making a sample to hearing it, as the browser reports it, in seconds. */
function outputDelay(ctx: AudioContext): number {
  return ctx.outputLatency || ctx.baseLatency || 0;
}

/** That delay, for a page that tells it. Nothing before the first sound: until then there is no sound card to ask. */
export function heardAfter(): number {
  return context ? outputDelay(context) : 0;
}

/** A moment as both clocks tell it: the audio clock in seconds, the page's in ms. */
interface Moment {
  audio: number;
  perf: number;
}

/** Where the audio clock was stopped (see `hold`), and since when it has been going again, by the page's clock. */
const stops: Moment[] = [];
let goingSince = 0;

function thisMoment(): Moment {
  const ctx = context ?? audio();
  const perf = performance.now();
  if (goingSince === Infinity) return { audio: stops.at(-1)!.audio, perf };
  const pair = ctx.getOutputTimestamp?.();
  // (For an instant after a stop the browser still reports the pair from before it.)
  if (pair?.contextTime && pair.performanceTime && pair.performanceTime > goingSince)
    return { audio: pair.contextTime, perf: pair.performanceTime };
  // No pair yet (the first instants of a context): work it out from the reported delay.
  return { audio: ctx.currentTime - outputDelay(ctx), perf };
}

/** Seconds on the audio clock for a moment given on the page's clock (performance.now, in ms). */
export function audioTimeOf(perfMs: number): number {
  const now = thisMoment();
  let at = now.audio + (perfMs - now.perf) / 1000;
  // What was before a stop is as far from it on both clocks.
  for (const stop of stops.toReversed()) {
    if (at >= stop.audio) break;
    at = Math.min(stop.audio, stop.audio + (perfMs - stop.perf) / 1000);
  }
  return at;
}

/** The page-clock time (ms) at which a moment on the audio clock is heard. */
export function perfTimeOf(audioSeconds: number): number {
  const now = thisMoment();
  const from = stops.find(({ audio: stopped }) => audioSeconds < stopped) ?? now;
  return from.perf + (audioSeconds - from.audio) * 1000;
}

// All that sounds has been handed to the sound card together with the moments at which it begins
// and ends, and those are moments of the audio clock. So everything is held by stopping that one
// clock, and it goes on from the very spot when the clock goes on. What the page does along with
// the sound, such as lighting up a note, has to wait for the same clock.

/** Whether what plays is held at its spot. */
export const isHeld = signal(false);

/** What is to be done at some moment of the audio clock. */
interface Due {
  at: number;
  then: () => void;
  timer: number;
}
const dues = new Set<Due>();

function waitFor(due: Due): void {
  window.clearTimeout(due.timer);
  due.timer = window.setTimeout(
    () => {
      dues.delete(due);
      due.then();
    },
    Math.max(0, (due.at - soundTime()) * 1000),
  );
}

/** Does something so many seconds from now, counted by the audio clock. Returns how to call it off. */
export function after(seconds: number, then: () => void): () => void {
  const due: Due = { at: soundTime() + seconds, then, timer: 0 };
  dues.add(due);
  if (!isHeld.peek()) waitFor(due);
  return () => {
    dues.delete(due);
    window.clearTimeout(due.timer);
  };
}

/** What is to be done later by one who may have to call all of it off. */
export class Later {
  private readonly all = new Set<() => void>();

  in(seconds: number, then: () => void): void {
    const callOff = after(seconds, () => {
      this.all.delete(callOff);
      then();
    });
    this.all.add(callOff);
  }

  callOff(): void {
    for (const one of this.all) one();
    this.all.clear();
  }
}

/** Does something every so many ms, except while all is held. Returns how to end it. */
export function every(ms: number, then: () => void): () => void {
  const timer = window.setInterval(() => {
    if (!isHeld.peek()) then();
  }, ms);
  return () => window.clearInterval(timer);
}

/** The door shuts and opens in so many seconds: a wave that is cut off in its middle is heard as a crack. */
const SHUTS_IN = 0.012;
/** So much later it opens for something new. By then what is ended for it has died away. */
const MAKES_WAY = 0.04;
let stopping = 0;

/** Holds everything that plays at its spot, until it is let go on or something else is to be heard. */
export function hold(): void {
  if (!context || !door || isHeld.peek()) return;
  isHeld.value = true;
  for (const { timer } of dues) window.clearTimeout(timer);
  const t = context.currentTime;
  door.gain.cancelScheduledValues(t);
  door.gain.setValueAtTime(door.gain.value, t);
  door.gain.linearRampToValueAtTime(0, t + SHUTS_IN);
  stopping = window.setTimeout(
    () => {
      const perf = performance.now();
      stops.push({ audio: audioTimeOf(perf), perf });
      goingSince = Infinity;
      void context?.suspend();
    },
    1000 * SHUTS_IN + 10,
  );
}

/** Lets everything go on from the spot where it was held. */
export function letGo(isForNew = false): void {
  if (!context || !door || !isHeld.peek()) return;
  isHeld.value = false;
  window.clearTimeout(stopping);
  if (goingSince === Infinity) goingSince = performance.now();
  const t = context.currentTime;
  const opens = t + (isForNew ? MAKES_WAY : 0);
  door.gain.cancelScheduledValues(t);
  door.gain.setValueAtTime(isForNew ? 0 : door.gain.value, t);
  if (isForNew) door.gain.setValueAtTime(0, opens);
  door.gain.linearRampToValueAtTime(1, opens + SHUTS_IN);
  void context.resume().then(() => {
    // (It may be held again already.)
    if (!isHeld.peek()) dues.forEach(waitFor);
  });
}

export type Voice = 'keys' | 'pluck' | 'sine' | 'hum' | 'bright';

export interface PlayOptions {
  /** Start, in seconds on the audio clock. Default: now. */
  when?: number;
  /** Length in seconds. Default 0.6. */
  dur?: number;
  gain?: number;
  /** Default: the one the learner has chosen. */
  voice?: Voice;
  /** Low-pass cutoff in hertz, for the "bright" voice. */
  cutoff?: number;
  /** The frequency the tone glides to while it lasts, in hertz. It rests a moment on either end. */
  glideTo?: number;
  /** Where the sound goes. Default: straight to the speakers. */
  target?: AudioNode;
  /** The recorded instrument that plays it (see instruments.ts). Until its recordings are there, the voice above does. */
  as?: Instrument;
  /** How it grows and fades while it sounds. Only an instrument that holds its tone can do that. */
  swell?: Swell;
  /** It takes over from the note before it, or it sways after a moment (see instruments.ts). */
  isJoined?: boolean;
  sways?: boolean;
  /** It was begun so many seconds before and goes on from there, without a stroke. */
  already?: number;
  /** For a note that stands on a page, and for one in an orchestra (see instruments.ts). */
  stroke?: number;
  phrased?: Sounded['phrased'];
  loud?: number;
  desks?: Sounded['desks'];
  sung?: Sounded['sung'];
}

/** How loud a struck string of the app's own tones still is after a quarter of a second. */
const RINGS = 0.35;

/** Plays one tone at a frequency. Returns the time it ends. */
export function playHz(hz: number, options: PlayOptions = {}): number {
  const ctx = audio();
  const when = Math.max(ctx.currentTime, options.when ?? ctx.currentTime);
  const dur = options.dur ?? 0.6;
  const { gain = 0.28, already = 0 } = options;
  const voice = options.voice ?? chosen.voice;
  if (options.as && !options.glideTo) {
    const target = options.target ?? output();
    const { swell, stroke, phrased, loud, desks, sung } = options;
    const { isJoined = false, sways = false } = options;
    // (Whoever sings is in the middle of a breath: what is late begins as far in as the others are.)
    const late = sung ? when - (options.when ?? when) : 0;
    const until = soundInstrument(ctx, options.as, hz, {
      ...{ when, gain, target, isJoined, sways },
      ...{ dur: dur - late, already: already + late },
      ...(sung ? { sung } : {}),
      ...(swell ? { swell } : {}),
      ...(stroke === undefined ? {} : { stroke }),
      ...(phrased ? { phrased } : {}),
      ...(loud === undefined ? {} : { loud }),
      ...(desks ? { desks } : {}),
    });
    if (until !== null) {
      noteOwnSound(hz, when, until, options.target);
      return when + dur;
    }
  }
  const out = options.target ?? output();
  const into = options.desks ? pianoIn(out) : out;
  if (voice === 'keys' && !options.glideTo) {
    const until = strikePiano(ctx, hz, { when, dur, gain, target: into, already });
    if (until !== null) {
      noteOwnSound(hz, when, until, options.target);
      return when + dur;
    }
  }
  const dies = voice === 'keys' || voice === 'pluck';
  const peak = dies && already > 0 ? gain * RINGS : gain;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, when);
  env.gain.exponentialRampToValueAtTime(peak, when + 0.008);
  let tail = 0.08;
  if (dies) {
    // A struck or plucked string: loud at once, then dying away.
    env.gain.exponentialRampToValueAtTime(peak * RINGS, when + Math.min(dur, 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.25);
    tail = 0.3;
  } else {
    env.gain.setValueAtTime(peak, when + Math.max(0.01, dur - 0.03));
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.05);
  }
  let target: AudioNode = env;
  if (voice === 'bright' || voice === 'pluck') {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = options.cutoff ?? (voice === 'pluck' ? Math.min(6000, hz * 6) : 2000);
    filter.connect(env);
    target = filter;
  }
  env.connect(into);
  const partials: [OscillatorType, number, number][] =
    voice === 'sine'
      ? [['sine', 1, 1]]
      : voice === 'hum'
        ? [
            ['sine', 1, 1],
            ['sine', 2, 0.25],
          ]
        : voice === 'bright' || voice === 'pluck'
          ? [['sawtooth', 1, 0.8]]
          : [
              ['triangle', 1, 1],
              ['sine', 2, 0.35],
              ['sine', 3, 0.12],
            ];
  for (const [type, multiple, level] of partials) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = hz * multiple;
    if (options.glideTo) {
      osc.frequency.setValueAtTime(hz * multiple, when + dur * 0.2);
      osc.frequency.exponentialRampToValueAtTime(options.glideTo * multiple, when + dur * 0.8);
    }
    const g = ctx.createGain();
    g.gain.value = level;
    osc.connect(g).connect(target);
    osc.start(when);
    osc.stop(when + dur + tail + 0.05);
  }
  noteOwnSound(hz, when, when + dur + tail, options.target);
  return when + dur;
}

/**
 * Begins a note on the recorded piano or another recorded instrument, for as
 * long as somebody holds a key down. Gives back nothing where its recordings
 * are not there (yet), or do not reach so far.
 */
export function holdHz(
  hz: number,
  as: Instrument | 'piano',
  options: Pick<PlayOptions, 'gain' | 'swell' | 'target' | 'isJoined' | 'sways'> = {},
): { letGo: () => void; louder: (times: number) => void } | null {
  const ctx = audio();
  const how = { gain: options.gain ?? 0.28, target: options.target ?? output() };
  const { swell, isJoined, sways } = options;
  const begin = (): HeldNote | null => {
    if (as !== 'piano') return holdInstrument(ctx, as, hz, { ...how, swell, isJoined, sways });
    const damp = holdPiano(ctx, hz, how);
    return damp && { letGo: damp, louder: () => undefined };
  };
  const held = begin();
  if (!held) return null;
  // Nobody knows yet when it ends: it is the app's own until it is let go.
  const sound = {
    pc: ((Math.round(hzToMidi(hz)) % 12) + 12) % 12,
    from: ctx.currentTime,
    until: Infinity,
    into: options.target,
  };
  ownSounds.push(sound);
  return {
    letGo() {
      if (sound.until === Infinity) sound.until = held.letGo();
    },
    louder: (times) => held.louder(times),
  };
}

/**
 * Plays one steady tone built from given harmonics: `levels[0]` is the
 * strength of the lowest vibration, `levels[1]` of the one at twice its
 * rate, and so on. Mixtures come out about equally loud whatever is in them,
 * so that a change of colour is not heard as a change of loudness.
 */
export function playHarmonics(
  hz: number,
  levels: readonly number[],
  options: PlayOptions & {
    /** How far the pitch wavers to each side, as a share of it. */
    waver?: number;
  } = {},
): number {
  const ctx = audio();
  const when = Math.max(ctx.currentTime, options.when ?? ctx.currentTime);
  const dur = options.dur ?? 1.2;
  const power = Math.sqrt(levels.reduce((sum, a) => sum + a * a, 0));
  if (!(power > 0)) return when;
  const sine = new Float32Array(levels.length + 1);
  levels.forEach((a, i) => (sine[i + 1] = a / power));
  const osc = ctx.createOscillator();
  osc.setPeriodicWave(
    ctx.createPeriodicWave(new Float32Array(sine.length), sine, { disableNormalization: true }),
  );
  osc.frequency.value = hz;
  const env = ctx.createGain();
  const peak = options.gain ?? 0.2;
  env.gain.setValueAtTime(0, when);
  env.gain.linearRampToValueAtTime(peak, when + 0.03);
  env.gain.setValueAtTime(peak, when + Math.max(0.04, dur - 0.08));
  env.gain.linearRampToValueAtTime(0, when + dur);
  osc.connect(env).connect(options.target ?? output());
  osc.start(when);
  osc.stop(when + dur + 0.02);
  if (options.waver) {
    // The small, slow waver of a sung note: without it a vowel sounds like a buzzer.
    const waver = ctx.createOscillator();
    const depth = ctx.createGain();
    waver.frequency.value = 5.2;
    depth.gain.value = hz * options.waver;
    waver.connect(depth).connect(osc.frequency);
    waver.start(when);
    waver.stop(when + dur + 0.02);
  }
  noteOwnSound(hz, when, when + dur, options.target);
  return when + dur;
}

/**
 * Sounds a note as a voice would, on an "ah", for somebody who is to sing it.
 * It wavers by five cents, too little to be in doubt about where it is.
 */
export function playSung(midi: number, options: PlayOptions = {}): number {
  const hz = midiToHz(midi);
  return playHarmonics(hz, vowelLevels(hz), { waver: 0.003, ...options });
}

/** Plays samples made by the app itself. Returns the time they end. */
export function playSamples(
  samples: Float32Array,
  sampleRate: number,
  options: Pick<PlayOptions, 'when' | 'gain' | 'target'> = {},
): number {
  const ctx = audio();
  const when = Math.max(ctx.currentTime, options.when ?? ctx.currentTime + 0.03);
  const buffer = ctx.createBuffer(1, samples.length, sampleRate);
  buffer.getChannelData(0).set(samples);
  const source = ctx.createBufferSource();
  const level = ctx.createGain();
  source.buffer = buffer;
  level.gain.value = options.gain ?? 0.6;
  source.connect(level).connect(options.target ?? output());
  source.start(when);
  goesOn(options.target ?? output(), when + samples.length / sampleRate);
  return when + samples.length / sampleRate;
}

export interface Playing {
  /** How far into the recording the sound is, in ms, as heard: now, or at another moment of the page's clock. */
  position(when?: number): number;
  stop(): void;
}

/** The loudest a quiet recording is raised, as a factor. */
const MOST_GAIN = 20;

/** Plays a recording, a quiet one raised to an ordinary loudness. `onEnd` is called when it has run out, not when it is stopped. */
export async function playRecording(recording: Blob, onEnd: () => void): Promise<Playing> {
  makeWay();
  const ctx = await audioReady();
  const buffer = await ctx.decodeAudioData(await recording.arrayBuffer());
  return playRecorded(buffer, ctx.currentTime + 0.05, onEnd);
}

/** The same from a moment of the sound card's clock on, for what is there already. */
export function playRecorded(
  buffer: AudioBuffer,
  from: number,
  onEnd: () => void,
  /** After so many seconds nothing is heard in it any more. */
  sounds = buffer.duration,
  /** As loud as this beside a loud one, 0 to 1. */
  share = 1,
  /** Begins so many seconds into it. */
  into = 0,
): Playing {
  makeWay();
  const ctx = audio();
  let peak = 0;
  for (const sample of buffer.getChannelData(0)) peak = Math.max(peak, Math.abs(sample));
  const source = ctx.createBufferSource();
  const level = ctx.createGain();
  source.buffer = buffer;
  const loud = share * Math.min(MOST_GAIN, 0.7 / Math.max(peak, 1e-4));
  level.gain.value = loud;
  if (into > 0) {
    // (Begun in the middle of a loud voice it would click.)
    level.gain.setValueAtTime(0, from);
    level.gain.linearRampToValueAtTime(loud, from + 0.012);
  }
  source.connect(level).connect(output());
  source.onended = onEnd;
  source.start(from, into);
  noteOwnSound(null, from, from + Math.max(0, sounds - into), level);
  return {
    position: (when = performance.now()) => (audioTimeOf(when) - from + into) * 1000,
    stop() {
      source.onended = null;
      // (Cut off in the middle of a loud voice it would click.)
      level.gain.setTargetAtTime(0, ctx.currentTime, 0.008);
      source.stop(ctx.currentTime + 0.05);
      endOwnSounds(level, ctx.currentTime);
    },
  };
}

/** Plays a note by its MIDI number. */
export function playNote(midi: number, options: PlayOptions = {}): number {
  return playHz(midiToHz(midi), options);
}

/** Plays several notes together. */
export function playChord(midis: readonly number[], options: PlayOptions = {}): number {
  const gain = (options.gain ?? 0.28) / Math.sqrt(Math.max(1, midis.length));
  let end = 0;
  for (const midi of midis) end = playNote(midi, { ...options, gain });
  return end;
}

/**
 * A metronome click: a very short, high beep, higher still on the first beat
 * of a bar. It sits far above the notes the app listens for, so the
 * microphone code can ignore it (see engine/time/clicksound).
 * Returns the audio-clock time it sounds at.
 */
export function click(
  when?: number,
  accent = false,
  gain = 0.5,
  target: AudioNode = output(),
): number {
  const ctx = audio();
  const t = Math.max(ctx.currentTime, when ?? ctx.currentTime);
  if (!(gain > 0)) return t;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.frequency.value = accent ? CLICK_ACCENT_HZ : CLICK_HZ;
  env.gain.value = 0;
  env.gain.setValueCurveAtTime(clickEnvelope(256, gain), t, CLICK_SECONDS);
  osc.connect(env).connect(target);
  osc.start(t);
  osc.stop(t + CLICK_SECONDS + 0.01);
  goesOn(target, t);
  return t;
}

/** A soft two-note chime for a right answer, a low thud for a wrong one. Kept short and quiet, and left out for a learner who wants none. */
export function feedbackSound(right: boolean): void {
  if (!chosen.chime) return;
  const ctx = audio();
  if (right) {
    playHz(880, { dur: 0.08, gain: 0.08, voice: 'sine' });
    playHz(1318.5, { when: ctx.currentTime + 0.08, dur: 0.12, gain: 0.08, voice: 'sine' });
  } else {
    playHz(196, { dur: 0.18, gain: 0.1, voice: 'sine' });
  }
}

export interface Sequence {
  stop(): void;
  /** Audio-clock time of its beginning, and at which it ends. */
  start: number;
  end: number;
  /** Lets everything that belongs to one lane be heard, or not, while all of it goes on. */
  turn(lane: number, isOn: boolean): void;
  /** Lets a lane step back, and come forward again. */
  fade(lane: number, steps: readonly Step[]): void;
  /** Lets a lane be heard from another place on the stage, and with null from its own again. */
  seat(lane: number, shift: Shift | null): void;
}

export interface SequenceEvent {
  /** Seconds from the beginning. */
  at: number;
  dur: number;
  /** One key or several at once. None at all where only a click is meant. */
  midi: number | readonly number[];
  /** How this one sounds, where it is not like the others. */
  how?: PlayOptions & { harmonics?: readonly number[] };
  /** A click of the metronome at this moment. */
  click?: 'first' | 'other';
  /** Something else than a tone: it is told when to begin, on the audio clock, and where its sound goes. */
  play?: (when: number, into: AudioNode) => void;
  /** Which lane it belongs to, where some of what plays can be switched off while the rest goes on. */
  lane?: number;
}

/**
 * Every note that waits in the sound card costs it work all the time it waits. A song of six
 * minutes handed over at once keeps it so busy that the sound breaks up. So no more than this many
 * wait there, and whatever happens the next two seconds do: a page that is hidden is still woken
 * about once a second. Anything short is handed over whole, and then nothing can hold it up. (Each
 * player in an orchestra puts a note together out of up to three stretches of a recording, and so
 * counts for three. What is sung is made at that moment, and must not be much at once.)
 */
const WAITING = 160;
const workOf = ({ how }: SequenceEvent): number =>
  how?.sung ? SUNG : how?.desks ? 3 * how.desks.length : 1;
const SUNG = 8;
const LOOK_AHEAD = 2;
/** How often the page looks whether there is room for more, in ms. */
const LOOK_EVERY_MS = 300;
/** A note that is this late, because the page stood still, is left out: it would sound together with the ones after it. */
const TOO_LATE = 0.25;

/** Whoever plays whole pieces makes way when something else is to be heard: a second sound on top of it would spoil both. */
let makeWay: () => void = () => undefined;
export const onOtherSound = (how: () => void): void => void (makeWay = how);

/** How fast something is switched on or off, in seconds: at once for an ear, and slowly enough not to crack. */
const SWITCHED_IN = 0.012;
/** And how fast it steps back, or comes forward. */
const STEPPED_IN = 0.04;

/** The way that the sound of one part goes: a switch, and behind it a hand that turns it down and up. */
export interface Way {
  into: AudioNode;
  turn(isOn: boolean): void;
  fade(steps: readonly Step[]): void;
}

export function wayInto(target: AudioNode, isOn: boolean): Way {
  const ctx = audio();
  const [open, hand] = [ctx.createGain(), ctx.createGain()];
  open.gain.value = isOn ? 1 : 0;
  open.connect(hand).connect(target);
  leadsTo.set(open, target);
  return {
    into: open,
    turn(opens) {
      const t = ctx.currentTime;
      holdAt(open.gain, t);
      open.gain.linearRampToValueAtTime(opens ? 1 : 0, t + SWITCHED_IN);
    },
    fade(steps) {
      const t = ctx.currentTime;
      holdAt(hand.gain, t);
      let level = steps.findLast(({ at }) => at <= t + STEPPED_IN)?.level ?? 1;
      hand.gain.linearRampToValueAtTime(level, t + STEPPED_IN);
      for (const step of steps) {
        if (step.at <= t + STEPPED_IN) continue;
        // (It is there when the moment comes: what begins at a bar line begins as loud as it is to be.)
        hand.gain.setValueAtTime(level, Math.max(t + STEPPED_IN, step.at - STEPPED_IN));
        ({ level } = step);
        hand.gain.linearRampToValueAtTime(level, step.at);
      }
    },
  };
}

/**
 * Plays a list of timed notes, however long. Times are in seconds from `startIn`
 * seconds ahead, or from the exact audio-clock time `startAt` when the notes must
 * line up with a metronome. `onNote` is called (roughly on time) as each
 * note sounds, for moving a cursor.
 */
export function playSequence(
  events: readonly SequenceEvent[],
  options: PlayOptions & {
    startIn?: number;
    startAt?: number;
    onNote?: (index: number) => void;
    onEnd?: () => void;
    /** A whole piece, which has the page's bar to itself. Anything else makes such a piece pause. */
    isPiece?: boolean;
    /** The lanes that are not heard at first. */
    without?: ReadonlySet<number>;
    /** Those that are heard from elsewhere than their own place on the stage, and what is around it (see ./seats). */
    seats?: ReadonlyMap<number, Shift>;
    around?: () => AudioNode;
    isInHall?: boolean;
  } = {},
): Sequence {
  if (!options.isPiece) makeWay();
  const ctx = audio();
  const start = options.startAt ?? ctx.currentTime + (options.startIn ?? 0.08);
  const later = new Later();
  // Notes given to the audio clock cannot be called back one by one. So they all go through one
  // tap, which is closed when the tune is stopped, and nothing else that sounds is touched by it.
  const tap = ctx.createGain();
  const target = options.target ?? output();
  tap.connect(target);
  leadsTo.set(tap, target);
  /** What goes to the walls of a hall alone has one of its own, as soon as somebody needs it. */
  let behind: GainNode | null = null;
  const around = () => {
    if (!behind) {
      behind = ctx.createGain();
      if (options.around) behind.connect(options.around());
    }
    return behind;
  };
  /** The ways of the lanes into those, and which of them are closed. */
  const lanes = new Map<number, Way & Pick<Place, 'move'>>();
  const closed = new Set(options.without);
  const wayOf = (lane: number) => {
    const made = lanes.get(lane);
    if (made) return made;
    const { as, desks } = events.find((e) => e.lane === lane)?.how ?? {};
    const about = { around, isInHall: options.isInHall === true, ...(as ? { name: as } : {}) };
    const { into, move } = placeInto(tap, about, () => (desks ? way.into : null));
    leadsTo.set(into, tap);
    const way = { ...wayInto(into, !closed.has(lane)), move };
    const shift = options.seats?.get(lane);
    if (shift) move(shift, true);
    lanes.set(lane, way);
    return way;
  };
  const end = events.reduce((last, e) => Math.max(last, start + e.at + e.dur), start);
  const inOrder = events.map((_, index) => index).sort((a, b) => events[a]!.at - events[b]!.at);
  const startOf = (place: number) => start + events[inOrder[place]!]!.at;
  /** How many have been handed over, how many of those have begun, and how much work the others are. */
  let next = 0;
  let begun = 0;
  let waiting = 0;

  /** What was left out, because its lane was closed when its turn came: nothing is made that nobody hears. */
  let leftOut: number[] = [];

  const sound = (index: number) => {
    const e = events[index]!;
    if (e.lane !== undefined && closed.has(e.lane)) return void leftOut.push(index);
    const when = start + e.at;
    if (when < ctx.currentTime - TOO_LATE) return;
    const midis = typeof e.midi === 'number' ? [e.midi] : e.midi;
    const into = e.lane === undefined ? tap : wayOf(e.lane).into;
    const how = { ...options, ...e.how, when, dur: e.dur, target: into };
    if (e.click) click(when, e.click === 'first', 0.35, into);
    e.play?.(when, into);
    if (e.how?.harmonics)
      for (const midi of midis) playHarmonics(midiToHz(midi), e.how.harmonics, how);
    else if (midis.length > 1) playChord(midis, how);
    else if (midis.length === 1) playNote(midis[0]!, how);
  };
  const pump = () => {
    for (; begun < next && startOf(begun) <= ctx.currentTime; begun += 1)
      waiting -= workOf(events[inOrder[begun]!]!);
    while (next < inOrder.length) {
      if (waiting >= WAITING && startOf(next) > ctx.currentTime + LOOK_AHEAD) return;
      const index = inOrder[next]!;
      if (options.onNote) later.in(startOf(next) - ctx.currentTime, () => options.onNote!(index));
      sound(index);
      waiting += workOf(events[index]!);
      next += 1;
    }
    rest();
    if (options.onEnd) later.in(end - ctx.currentTime + 0.06, options.onEnd);
  };
  const rest = every(LOOK_EVERY_MS, pump);
  pump();
  const isOver = goesOn(tap, end);
  let stopped = false;
  return {
    start,
    end,
    fade: (lane, steps) => wayOf(lane).fade(steps),
    seat(lane, shift) {
      if (!stopped) wayOf(lane).move(shift);
    },
    turn(lane, isOn) {
      wayOf(lane).turn(isOn);
      if (!isOn) return void closed.add(lane);
      // Whoever comes back comes in with the next note.
      closed.delete(lane);
      const its = leftOut.filter((index) => events[index]!.lane === lane);
      leftOut = leftOut.filter((index) => events[index]!.lane !== lane);
      for (const index of its) if (start + events[index]!.at > ctx.currentTime) sound(index);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      rest();
      later.callOff();
      isOver();
      const t = ctx.currentTime;
      const taps = behind ? [tap, behind] : [tap];
      for (const { gain } of taps) {
        gain.setValueAtTime(1, t);
        gain.linearRampToValueAtTime(0, t + 0.03);
      }
      for (const way of [tap, ...Array.from(lanes.values(), ({ into }) => into)])
        endOwnSounds(way, t + 0.03);
      window.setTimeout(() => taps.forEach((one) => one.disconnect()), 100);
    },
  };
}
