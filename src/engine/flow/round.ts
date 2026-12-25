// One round of a beat as samples, for the sound card to play round and round.
//
// Everything is laid into a ring: what still sounds at the end is heard at the
// beginning, as it is when it goes round. Drums, bass and keys are mixed apart.
// The keys and the bass step back for a moment whenever the kick is struck,
// and at the end all of it is pressed together a little, which rounds off the
// highest peaks: both are what a mixing desk does to beats like these.

import { dice } from '../random';
import {
  ROUND,
  STEPS,
  strokesOf,
  swung,
  type BassVoice,
  type Feel,
  type Groove,
  type KeysVoice,
  type Tone,
} from './grooves';
import { played, speedFor, type Kit, type SoundName } from './kit';

export interface Round {
  left: Float32Array;
  right: Float32Array;
  /** How long it is, in seconds. The samples may be a fraction of one longer. */
  seconds: number;
}

const { cos, exp, floor, min, max, PI, round, sin, tanh } = Math;
const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** Two channels that end where they begin. */
class Ring {
  readonly left: Float32Array;
  readonly right: Float32Array;
  constructor(readonly length: number) {
    this.left = new Float32Array(length);
    this.right = new Float32Array(length);
  }
  /** Lays a sound into it. `side` goes from -1 on the left to 1 on the right. */
  add(sound: Float32Array, at: number, loud: number, side = 0): void {
    const [l, r] = [loud * cos(((side + 1) * PI) / 4), loud * sin(((side + 1) * PI) / 4)];
    const { left, right, length } = this;
    let to = ((round(at) % length) + length) % length;
    for (let i = 0; i < sound.length; i += 1) {
      const value = sound[i]!;
      left[to]! += l * value;
      right[to]! += r * value;
      if ((to += 1) === length) to = 0;
    }
  }
  /** Sends both channels through something that remembers, for long enough beforehand that it knows how the round ends. */
  through(make: () => (x: number) => number, remembers: number): void {
    for (const channel of [this.left, this.right]) {
      const pass = make();
      const { length } = channel;
      for (let i = max(0, length - remembers); i < length; i += 1) pass(channel[i]!);
      for (let i = 0; i < length; i += 1) channel[i] = pass(channel[i]!);
    }
  }
}

/** Lets a sound begin and end without a crack. */
function shaped(sound: Float32Array, rate: number, begins: number, ends: number): Float32Array {
  const [a, b] = [begins * rate, ends * rate];
  for (let i = 0; i < min(a, sound.length); i += 1) sound[i]! *= i / a;
  for (let i = 0; i < min(b, sound.length); i += 1)
    sound[sound.length - 1 - i]! *= sin((PI / 2) * (i / b)) ** 2;
  return sound;
}

/** Takes away what lies above some height, twelve decibels an octave. `ring` lifts what lies just there. */
function lowPass(from: number, rate: number, ring = 0.7): (x: number) => number {
  const g = Math.tan((PI * min(from, 0.45 * rate)) / rate);
  const k = 1 / ring;
  let [low, band] = [0, 0];
  return (x) => {
    const high = (x - low - (g + k) * band) / (1 + g * (g + k));
    const nextBand = g * high + band;
    band = nextBand + g * high;
    const out = g * nextBand + low;
    low = out + g * nextBand;
    return out;
  };
}

// --- the bass

/** How a note slides: it stays, and in its last part it moves to where it goes. */
function sliding(tone: Tone, seconds: number): (t: number) => number {
  if (tone.to === undefined) return () => tone.midi;
  const [from, to] = [0.25 * seconds, 0.75 * seconds];
  return (t) => tone.midi + (tone.to! - tone.midi) * min(1, max(0, (t - from) / (to - from)));
}

/** The recorded notes, and how high each of them was measured to be. Nothing that is recorded is quite in tune. */
const PLUCKED = { sound: 'bass', midi: 33.78 } as const;
const TUNED_KICK = { sound: 'kick808', midi: 31.23 } as const;

const BASS: Record<
  BassVoice,
  (kit: Kit, rate: number, tone: Tone, seconds: number) => Float32Array
> = {
  plucked(kit, rate, tone, seconds) {
    const note = played(kit[PLUCKED.sound], rate, speedFor(tone.midi - PLUCKED.midi), seconds);
    return shaped(note, rate, 0, 0.05).map((x) => 0.95 * x);
  },
  // The kick of the machine, tuned. Pressed hard, it gets overtones, and with
  // them it can be heard on loudspeakers that cannot give its lowest tone.
  '808': (kit, rate, tone, seconds) => {
    const midi = sliding(tone, seconds);
    const speed = (t: number) => speedFor(midi(t) - TUNED_KICK.midi);
    const note = played(kit[TUNED_KICK.sound], rate, speed, seconds);
    return shaped(note, rate, 0.002, 0.04).map((x) => 0.42 * tanh(4 * x));
  },
  // Two saw teeth a little apart, through a filter that closes as the note goes on.
  synth(_, rate, tone, seconds) {
    const out = new Float32Array(round(seconds * rate));
    const midi = sliding(tone, seconds);
    let [one, two, low, lower] = [0, 0.3, 0, 0];
    for (let i = 0; i < out.length; i += 1) {
      const t = i / rate;
      const step = hz(midi(t)) / rate;
      one = (one + step * 1.003) % 1;
      two = (two + step * 0.997) % 1;
      const open = 1 - exp((-2 * PI * (240 + 900 * exp(-t / 0.12))) / rate);
      low += open * (one + two - 1 - low);
      lower += open * (low - lower);
      out[i] = 0.62 * lower;
    }
    return shaped(out, rate, 0.004, 0.03);
  },
};

// --- the keys

const RHODES = [
  { sound: 'rhodes3', midi: 50.04 },
  { sound: 'rhodes4', midi: 62.05 },
] as const;

function piano(kit: Kit, rate: number, tone: Tone, seconds: number): Float32Array {
  const near = tone.midi < 57 ? RHODES[0] : RHODES[1];
  const note = played(kit[near.sound], rate, speedFor(tone.midi - near.midi), seconds + 0.08);
  return shaped(note, rate, 0, 0.08);
}

const KEYS: Record<
  KeysVoice,
  (kit: Kit, rate: number, tone: Tone, seconds: number) => Float32Array
> = {
  chopped: piano,
  piano,
  // One tone that is never struck: it glides to where it is to be, and then trembles.
  whistle(_, rate, tone, seconds) {
    const out = new Float32Array(round(seconds * rate));
    let turn = 0;
    for (let i = 0; i < out.length; i += 1) {
      const t = i / rate;
      const glide =
        (tone.to ?? tone.midi) + (tone.midi - (tone.to ?? tone.midi)) * (1 - exp(-t / 0.03));
      const tremble = 0.16 * min(1, max(0, (t - 0.25) / 0.3)) * sin(2 * PI * 5.6 * t);
      turn += hz(glide + tremble) / rate;
      out[i] = 0.8 * sin(2 * PI * turn) + 0.16 * sin(4 * PI * turn) + 0.05 * sin(6 * PI * turn);
    }
    return out;
  },
  // A bell: one tone makes another one tremble so fast that new tones come out of it, which fade first.
  bell(_, rate, tone, seconds) {
    const out = new Float32Array(round((seconds + 0.7) * rate));
    const f = hz(tone.midi);
    for (let i = 0; i < out.length; i += 1) {
      const t = i / rate;
      const inside = 2.1 * exp(-t / 0.16) * sin(2 * PI * 3.01 * f * t);
      out[i] = sin(2 * PI * f * t + inside) * exp(-t / 0.42);
    }
    return shaped(out, rate, 0.002, 0.1);
  },
  // Three voices that are not quite together, as in a choir.
  pad(_, rate, tone, seconds) {
    const out = new Float32Array(round((seconds + 0.25) * rate));
    for (const [off, turn] of [
      [-0.09, 0.1],
      [0.02, 0.5],
      [0.1, 0.8],
    ] as const) {
      const step = hz(tone.midi + off) / rate;
      let at = turn;
      for (let i = 0; i < out.length; i += 1) {
        at = (at + step) % 1;
        out[i]! += (2 * at - 1) / 3;
      }
    }
    const soft = lowPass(950, rate, 0.8);
    for (let i = 0; i < out.length; i += 1) out[i] = soft(out[i]!);
    return shaped(out, rate, 0.12, 0.25);
  },
};

/** How much of the keys goes into the room behind them. */
const ROOM: Record<KeysVoice, number> = {
  chopped: 0.05,
  piano: 0.12,
  whistle: 0.2,
  bell: 0.42,
  pad: 0.3,
};

/** A room: what goes in comes back again and again, from walls at different distances, each time weaker and darker. */
function addRoom(dry: Ring, wet: Ring, rate: number): void {
  const walls = [0.0297, 0.0371, 0.0411, 0.0437];
  for (const [side, from, to] of [
    [0, dry.left, wet.left],
    [1, dry.right, wet.right],
  ] as const) {
    const lines = walls.map((wall) => ({
      held: new Float32Array(round((wall + 0.0011 * side) * rate)),
      at: 0,
      dark: 0,
    }));
    const { length } = from;
    // Once round to fill it, and once more to listen.
    for (let i = -min(length, round(1.5 * rate)); i < length; i += 1) {
      const x = from[i < 0 ? i + length : i]!;
      let sum = 0;
      for (const wall of lines) {
        const back = wall.held[wall.at]!;
        sum += back;
        wall.dark += 0.45 * (back - wall.dark);
        wall.held[wall.at] = x + 0.78 * wall.dark;
        if ((wall.at += 1) === wall.held.length) wall.at = 0;
      }
      if (i >= 0) to[i]! += 0.3 * sum;
    }
  }
}

// --- all of it together

/** What a stroke sounds like is worked out once and then used again. */
function struckWith(kit: Kit, rate: number) {
  const done = new Map<SoundName, Float32Array>();
  return (name: SoundName): Float32Array => {
    let sound = done.get(name);
    if (!sound) done.set(name, (sound = played(kit[name], rate)));
    return sound;
  };
}

/** How long a kick that is not the bass may ring, in seconds. */
const KICK_RINGS = 0.42;

/** One round of a beat, at the speed it has when its snare falls on two and four. */
export function roundOf(
  kit: Kit,
  groove: Groove,
  how: { bpm: number; feel: Feel; rate: number },
): Round {
  const { bpm, feel, rate } = how;
  const step = 60 / bpm / 4;
  const seconds = ROUND * STEPS * step;
  const length = Math.ceil(seconds * rate);
  const all = new Ring(length);
  addDrums(all, kit, groove, feel, step, rate);
  const others = new Ring(length);
  addBass(others, kit, groove, feel, step, rate);
  if (groove.keys.length > 0) {
    addKeys(others, kit, groove, feel, step, rate);
    if (groove.dust) addDust(others, rate);
  }
  // They step back for the kick.
  const back = new Float32Array(length).fill(1);
  for (const row of groove.rows.filter(({ called }) => called === 'Kick'))
    for (const stroke of strokesOf(row, feel))
      for (let i = 0; i < 0.4 * rate; i += 1) {
        const to = (round(stroke.at * step * rate) + i) % length;
        back[to] = min(back[to]!, 1 - 0.45 * exp(-i / (0.07 * rate)));
      }
  for (const [sum, more] of [
    [all.left, others.left],
    [all.right, others.right],
  ] as const)
    for (let i = 0; i < length; i += 1)
      sum[i] = 0.9 * tanh(groove.level * (sum[i]! + back[i]! * more[i]!));
  return { left: all.left, right: all.right, seconds };
}

function addDrums(
  to: Ring,
  kit: Kit,
  groove: Groove,
  feel: Feel,
  step: number,
  rate: number,
): void {
  const struck = struckWith(kit, rate);
  const hats = groove.rows
    .filter((row) => row.called === 'Hi-hat' || row.called === 'Open hat')
    .flatMap((row) => strokesOf(row, feel))
    .map((stroke) => stroke.at)
    .sort((a, b) => a - b);
  // A hand is never twice the same. The same hand each time, so that every round sounds alike.
  const roll = dice(5);
  for (const row of groove.rows) {
    const late = ((row.late ?? 0) / 1000) * rate;
    strokesOf(row, feel).forEach((stroke, i) => {
      const at = stroke.at * step * rate + late;
      const loud = stroke.loud * (0.94 + 0.12 * roll());
      if (stroke.soft && row.soft) {
        const [name, gain] = row.soft;
        return to.add(struck(name), at, gain * loud * 1.6, row.side);
      }
      row.sounds.forEach(([name, gain], k) => {
        let sound = struck(k === 0 && row.other && i % 2 ? row.other : name);
        // The next stroke on a hi-hat ends an open one.
        const next = row.called === 'Open hat' ? hats.find((one) => one > stroke.at + 0.01) : null;
        if (next)
          sound = shaped(sound.slice(0, round((next - stroke.at) * step * rate)), rate, 0, 0.012);
        if (name === 'kick808')
          sound = shaped(sound.slice(0, round(KICK_RINGS * rate)), rate, 0, 0.2);
        to.add(sound, at, gain * loud, row.side);
      });
    });
  }
}

function addBass(to: Ring, kit: Kit, groove: Groove, feel: Feel, step: number, rate: number): void {
  const { voice, tones } = groove.bass;
  for (const tone of tones) {
    const at = swung(tone.at, feel);
    const seconds = (swung(tone.at + tone.long, feel) - at) * step;
    to.add(BASS[voice](kit, rate, tone, seconds), at * step * rate, 1);
  }
}

function addKeys(to: Ring, kit: Kit, groove: Groove, feel: Feel, step: number, rate: number): void {
  for (const { voice, loud, tones } of groove.keys) {
    const its = new Ring(to.length);
    const done = new Map<string, Float32Array>();
    tones.forEach((tone, i) => {
      const at = swung(tone.at, feel);
      const seconds = (swung(tone.at + tone.long, feel) - at) * step;
      // What glides comes from the note before it, where that one goes on until here.
      const last = tones[i - 1];
      const glides = voice === 'whistle' && last && last.at + last.long === tone.at;
      const its_ = glides ? { ...tone, to: last.midi } : tone;
      const name = `${tone.midi} ${its_.to} ${seconds.toFixed(4)}`;
      let sound = done.get(name);
      if (!sound) done.set(name, (sound = KEYS[voice](kit, rate, its_, seconds)));
      // Low ones stand a little to the left, as they lie on a keyboard.
      const side = voice === 'whistle' ? 0.1 : max(-0.4, min(0.4, (tone.midi - 64) / 24));
      its.add(sound, at * step * rate, loud, side);
    });
    if (voice === 'chopped') its.through(() => sampler(rate), round(0.2 * rate));
    const wet = new Ring(to.length);
    addRoom(its, wet, rate);
    const room = ROOM[voice];
    for (let i = 0; i < to.length; i += 1) {
      to.left[i]! += its.left[i]! + room * wet.left[i]!;
      to.right[i]! += its.right[i]! + room * wet.right[i]!;
    }
  }
}

/** The surface of an old record: a breath of noise, and a crackle now and then. */
function addDust(to: Ring, rate: number): void {
  const roll = dice(23);
  const dark = lowPass(5000, rate);
  let click = 0;
  for (let i = 0; i < to.length; i += 1) {
    if (roll() < 9 / rate) click = (roll() < 0.5 ? -1 : 1) * (0.01 + 0.05 * roll() ** 3);
    const value = dark(0.004 * (2 * roll() - 1) + click);
    click *= 0.82;
    to.left[i]! += value;
    to.right[i]! += 0.8 * value;
  }
}

/** What a sampler of 1987 did to a record: 26,040 values a second, each one of 4,096, and nothing above. */
function sampler(rate: number): (x: number) => number {
  const dark = lowPass(3400, rate);
  let [held, due] = [0, 0];
  return (x) => {
    due += 26_040 / rate;
    if (due >= 1) {
      due -= floor(due);
      held = round(x * 2048) / 2048;
    }
    return dark(held);
  };
}
