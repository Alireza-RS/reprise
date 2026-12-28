// Sound files that belong together, played side by side from their beginning to
// their end, each with a switch. Only a few seconds of each are unpacked at a
// time, a little ahead of what is heard, and what has been heard is let go: so
// a song of any length fits into a phone (see engine/tracks/cut). All of them
// are told to begin at the same sample, and every stretch begins exactly where
// the one before it ends.

import { headOfWave } from '../engine/dsp/wave';
import type { Cue, Running } from '../engine/player/piece';
import { STRETCH, type Cut } from '../engine/tracks/cut';
import { after, audio, endOwnSounds, every, noteOwnSound, output, wayInto } from './engine';
import { lacking } from './instruments';

/** Gives a stretch of a sound, unpacked: null where it is silent, or over. */
export type Stretches = (k: number) => Promise<AudioBuffer | null>;

/** What is fainter than this is silence: a hundredth of a thousandth of the loudest there can be. */
const SILENT = 1e-5;

/** So many samples out of the middle of an unpacked sound, in one channel where both are the same. Null where there is nothing. */
function taken(sound: AudioBuffer, from: number, long: number): AudioBuffer | null {
  const both = Array.from({ length: Math.min(2, sound.numberOfChannels) }, (_, i) =>
    sound.getChannelData(i).subarray(from, from + long),
  );
  const [one, other = one] = both as [Float32Array, Float32Array?];
  let [isSilent, isOne] = [true, true];
  for (let i = 0; i < one.length && (isSilent || isOne); i += 1) {
    const [a, b] = [one[i]!, other![i]!];
    if (a !== b) isOne = false;
    if (Math.abs(a) > SILENT || Math.abs(b) > SILENT) isSilent = false;
  }
  if (isSilent) return null;
  const { sampleRate } = sound;
  const some = new AudioBuffer({ length: long, sampleRate, numberOfChannels: isOne ? 1 : 2 });
  for (const [i, channel] of (isOne ? [one] : both).entries())
    some.copyToChannel(channel as Float32Array<ArrayBuffer>, i);
  return some;
}

/** (This kind of context may work before anybody has touched the page, and it counts as the sound card does.) */
const unpack = (bytes: ArrayBuffer, hz: number): Promise<AudioBuffer> =>
  new OfflineAudioContext(2, 1, hz).decodeAudioData(bytes);

/** The stretches of a file that can be taken apart. Only the bytes of the stretch are read. */
export const stretchesOf =
  (file: Blob, { at, hz: own, wave }: Cut, hz: number): Stretches =>
  async (k) => {
    const [from, to, lead] = at[k] ?? [0, 0, 0];
    if (to <= from) return null;
    const bytes = await file.slice(from, to).arrayBuffer();
    const whole = wave ? new Blob([headOfWave(wave, own, bytes.byteLength), bytes]) : null;
    const sound = await unpack(whole ? await whole.arrayBuffer() : bytes, hz);
    return taken(sound, Math.round((lead * hz) / own), Math.round(STRETCH * hz));
  };

/** A second of a sound that is held unpacked, in bytes: two channels of sixteen bits. */
export const HELD = 4;

/** The stretches of any other file. It is unpacked whole, and held in half the room that this takes. */
export async function heldWhole(
  file: Blob,
  hz: number,
): Promise<{ stretch: Stretches; seconds: number }> {
  const sound = await unpack(await file.arrayBuffer(), hz);
  const long = Math.round(STRETCH * hz);
  const held = Array.from({ length: Math.ceil(sound.length / long) }, (_, k) => {
    const some = taken(sound, k * long, long);
    return (
      some &&
      Array.from({ length: some.numberOfChannels }, (_none, i) =>
        Int16Array.from(some.getChannelData(i), (x) =>
          Math.round(32_767 * Math.max(-1, Math.min(1, x))),
        ),
      )
    );
  });
  const stretch: Stretches = (k) => {
    const channels = held[k];
    if (!channels) return Promise.resolve(null);
    const some = new AudioBuffer({
      length: long,
      sampleRate: hz,
      numberOfChannels: channels.length,
    });
    for (const [i, channel] of channels.entries())
      some.copyToChannel(
        Float32Array.from(channel, (x) => x / 32_767),
        i,
      );
    return Promise.resolve(some);
  };
  return { stretch, seconds: sound.duration };
}

export interface Tracked {
  /** What is unpacked whole is kept under this for as long as the song plays, and a little longer. */
  key: string;
  /** Each file, and where it can be taken apart, if it can. Null where it is not on this device. */
  tracks: readonly { id: string; cut?: Cut | undefined; file: () => Promise<Blob | null> }[];
  seconds: number;
  /** How far all of them together are turned up or down. */
  level: number;
}

/** What had to be unpacked whole of the song that played last, by its files. */
let whole: { key: string; held: Map<string, Promise<Stretches>> } | null = null;
/** Gives back the room that it takes. */
export const dropTracks = (): void => void (whole = null);
/** After so long without that song it is dropped, in ms. A pause, or a jump to another place, is shorter. */
const KEPT_FOR = 60_000;
let dropping = 0;

function wholeOf(key: string, id: string, file: Blob, hz: number): Promise<Stretches> {
  window.clearTimeout(dropping);
  if (whole?.key !== key) whole = { key, held: new Map() };
  const { held } = whole;
  const found = held.get(id) ?? heldWhole(file, hz).then(({ stretch }) => stretch);
  held.set(id, found);
  return found;
}

/** A moment for the sound card to get ready, and one in which what is stopped fades, in seconds. */
const SOON = 0.06;
const FADE = 0.03;
/** So long before a sound is due the sound card has to know of it, in seconds, and so much notice it is given at the most. */
const NOTICE = 0.02;
const LONGEST_NOTICE = 1;
/** How often it is looked whether the next stretch is wanted, in ms. */
const LOOK = 1000;
/** So long it may take to get ready before the page says a word about it, in ms. */
const PATIENCE = 700;

const MISSING =
  'The sound files of this song are not on this device. A record that travels between devices can leave large files behind.';
const UNREADABLE =
  'One of the sound files could not be played: this device cannot read that kind of file.';

/** Plays all of them from a moment on, in seconds. */
export function playTracks(
  { key, tracks, seconds, level: loud }: Tracked,
  options: {
    from: number;
    silent: ReadonlySet<string>;
    onEnd: () => void;
    onFail: () => void;
    cue?: Cue;
  },
): Running {
  // A browser lets a page sound only from a click on.
  const ctx = audio();
  const hz = ctx.sampleRate;
  const { from, onEnd, onFail, cue } = options;
  /** In samples, as the sound card counts them: how long a stretch is, and where in the song it begins to play. */
  const each = Math.round(STRETCH * hz);
  const into = Math.round(from * hz);
  /** Where it ends, in seconds, and how many stretches there are until then. */
  const ends = cue ? Math.min(seconds, from + cue.long) : seconds;
  const count = Math.ceil(ends / STRETCH);

  const off = new Set(options.silent);
  const level = ctx.createGain();
  level.gain.value = loud;
  level.connect(output());
  const ways = new Map(tracks.map(({ id }) => [id, wayInto(level, !off.has(id))]));

  const voices: { id: string; stretch: Stretches }[] = [];
  const sounding = new Set<AudioBufferSourceNode>();
  /** On which of the sound card's samples the song began, or would have begun. */
  let zero: number | null = null;
  /** The stretch that the sound card is told of next. */
  let next = Math.min(count - 1, Math.floor(into / each));
  let isOver = false;
  let isFilling = false;
  /** Ends what is looked after again and again, or what is still to come. */
  let rest = () => undefined as void;

  const at = () =>
    zero === null ? from : Math.min(ends, Math.max(from, ctx.currentTime - zero / hz));

  /** What the page says: nothing, or how many files are ready, or what went wrong. */
  const say = (failed: string | null = null) =>
    (lacking.value = { of: tracks.length, here: voices.length, failed });
  // (What the last piece had to say is over.)
  lacking.value = null;
  let isSlow = false;
  const patience = window.setTimeout(() => {
    isSlow = true;
    say();
  }, PATIENCE);
  const sayNothing = () => {
    window.clearTimeout(patience);
    if (isSlow) lacking.value = null;
    isSlow = false;
  };

  /** Tells the sound card to play a stretch of every file. */
  const tell = (k: number, sounds: readonly { id: string; sound: AudioBuffer | null }[]) => {
    const isFirst = zero === null;
    let told: AudioBufferSourceNode[] = [];
    let ahead = SOON;
    let isInTime: boolean;
    // One that is told to begin at a moment that has gone by begins at once, and lags behind the others. The page may be
    // held up between telling the first and the last, on a busy phone above all: then they are told anew.
    do {
      for (const source of told) {
        source.stop();
        source.disconnect();
      }
      const asked = performance.now();
      const soon = Math.ceil((ctx.currentTime + ahead) * hz);
      if (isFirst) zero = (cue ? Math.ceil(cue.when(soon / hz) * hz) : soon) - into;
      const due = zero! + k * each;
      // (The first stretch begins in its middle, wherever the song does. That may still be some seconds away.)
      const begin = Math.max(due, soon, zero! + into);
      told = sounds.flatMap(({ id, sound }) => {
        if (!sound || begin - due >= each) return [];
        const source = ctx.createBufferSource();
        source.buffer = sound;
        source.connect(ways.get(id)!.into);
        return [source];
      });
      for (const source of told) source.start(begin / hz, (begin - due) / hz);
      isInTime = performance.now() - asked < (ahead - NOTICE) * 1000;
      ahead *= 2;
    } while (!isInTime && ahead <= LONGEST_NOTICE);
    for (const source of told) {
      sounding.add(source);
      source.onended = () => {
        source.disconnect();
        sounding.delete(source);
      };
    }
    if (!isFirst) return;
    noteOwnSound(null, (zero! + into) / hz, Infinity, level);
    if (cue) fall(zero! / hz + ends);
  };
  /** Lets all of it fade out until some moment. */
  const fall = (t: number, from = loud) => {
    level.gain.setValueAtTime(from, Math.max(ctx.currentTime, t - FADE));
    level.gain.linearRampToValueAtTime(0, t);
    endOwnSounds(level, t);
  };

  /** Gets the stretch that comes next ready while the one before it is heard. */
  const fill = async () => {
    if (isFilling || isOver) return;
    isFilling = true;
    while (next < count && next <= Math.floor(at() / STRETCH) + 1) {
      const k = next;
      const sounds = await Promise.all(
        voices.map(async ({ id, stretch }) => ({ id, sound: await stretch(k) })),
      );
      if (isOver) return;
      tell(k, sounds);
      sayNothing();
      next += 1;
    }
    isFilling = false;
    if (next < count) return;
    rest();
    rest = after(ends - at() + 0.05, onEnd);
  };

  const fail = (why: string) => {
    if (isOver) return;
    onFail();
    say(why);
  };

  const begin = async () => {
    const files = await Promise.all(
      tracks.map(async ({ id, cut, file }) => ({ id, cut, file: await file() })),
    );
    if (files.every(({ file }) => !file)) return fail(MISSING);
    // (Those that have to be unpacked whole one after another: at the same time they would need twice the room.)
    for (const { id, cut, file } of files) {
      if (isOver) return;
      if (!file) continue;
      const stretch = cut ? stretchesOf(file, cut, hz) : await wholeOf(key, id, file, hz);
      voices.push({ id, stretch });
      if (isSlow) say();
    }
    if (isOver) return;
    rest = every(LOOK, () => void fill().catch(() => fail(UNREADABLE)));
    await fill();
  };
  begin().catch(() => fail(UNREADABLE));

  return {
    at,
    turn(id, isOn) {
      if (isOn) off.delete(id);
      else off.add(id);
      ways.get(id)?.turn(isOn);
    },
    fade: (id, steps) => ways.get(id)?.fade(steps),
    stop() {
      if (isOver) return;
      isOver = true;
      rest();
      sayNothing();
      window.clearTimeout(dropping);
      dropping = window.setTimeout(dropTracks, KEPT_FOR);
      const t = ctx.currentTime + FADE;
      const now = level.gain.value;
      level.gain.cancelScheduledValues(ctx.currentTime);
      fall(t, now);
      for (const source of sounding) source.stop(t + 0.01);
      window.setTimeout(() => level.disconnect(), 100);
    },
  };
}
