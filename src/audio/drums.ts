// The drums of a piece: recordings of one kit, and of what a band has to hand
// beside it (see borrowed/instruments), each drum struck softly, firmly and
// hard where its player did so. Nothing is done to them: a stroke is the
// recording of a stroke.
//
// They are one file, fetched when a piece with drums is first played. Until it
// is there the piece goes without them.

import kept from '../../borrowed/instruments/drums.json';
import { instrumentFile } from '../app/host';
import { closesHat, DRUMS_FILE, OPEN_HAT, strokeFor, type DrumSound } from '../engine/drums/kit';
import { latenessOf, tookNote } from './instruments';

/** Where each sound lies in the file and how long it is, in seconds, and how loud it is beside a stroke on the snare. */
type Lies = readonly [at: number, long: number, share: number];
/** (Every sound that a drum can be given has a recording: this line does not compile otherwise.) */
const SOUNDS: Readonly<Record<DrumSound, readonly number[]>> = kept.sounds;

/**
 * The file's own level lets a firm stroke on the snare reach four tenths of
 * what a sound card takes. Played with other instruments the drums stand a
 * quarter above that (see `BESIDE_DRUMS` in ./stage for the other half).
 */
export const DRUMS_FORWARD = 1.26;

/** What a sound card usually runs at. Where it runs at something else, the browser sees to it. */
const RATE = 48000;

interface Kit {
  track: AudioBuffer;
  /** Coders put a moment of silence before everything, and not all of them the same. */
  late: number;
}
let kit: Kit | null = null;
let coming: Promise<void> | null = null;
/** When an attempt last came to nothing, on the page's clock. */
let failedAt = -Infinity;
/** For so long a stroke that finds no recordings leaves it at that, in ms. Whoever starts a piece asks at once. */
const ASKS_AGAIN_AFTER_MS = 20_000;

async function load(): Promise<void> {
  const file = await instrumentFile(DRUMS_FILE, true);
  // This kind of context may work before anybody has touched the page.
  const track = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(file);
  kit = { track, late: latenessOf(track.getChannelData(0), track.sampleRate) };
}

/** Whether the recordings of the drums are there. */
export const hasDrums = (): boolean => kit !== null;

/** Fetches them, if they are not there or on their way. Rejects where they cannot be had. */
export function fetchDrums(): Promise<void> {
  if (kit) return Promise.resolve();
  if (!coming) {
    coming = load();
    coming.then(
      () => {
        coming = null;
        tookNote('drums', true);
      },
      () => {
        failedAt = performance.now();
        coming = null;
        tookNote('drums', false);
      },
    );
  }
  return coming;
}

/** Gives back the room that they take. They are fetched again when a piece with drums is played. */
export function dropDrums(): void {
  kit = null;
  coming = null;
  failedAt = -Infinity;
  open.length = 0;
  turns.clear();
}

/** For a piece that waits for what it needs before it begins (see `withInstruments`). */
export const DRUM_KIT = { isThere: hasDrums, fetch: fetchDrums } as const;

/** An open hi-hat that still rings: the next closed one stops it, as the foot does on a real one. */
interface Ringing {
  loud: GainNode;
  source: AudioBufferSourceNode;
  from: number;
  until: number;
  into: AudioNode;
}
const open: Ringing[] = [];
/** How fast the two cymbals of a hi-hat stop each other, in seconds: after so long a third is left. */
const CLOSES_IN = 0.012;
/** How many strokes each drum has had: of two in a row the second takes another recording where there is one. */
const turns = new Map<number, number>();
/** A sound that is cut before its recording ends fades over this, in seconds. */
const DAMPED_IN = 0.03;

/**
 * Strikes a drum: `key` is its number in the list that all keyboards and files
 * share, `loud` how hard, from 1 to 127 (100 is a firm stroke). `volume` is
 * how loud the drums are beside the other instruments, 1 as they come. Says
 * whether there was anything to strike it with.
 */
export function hitDrum(
  ctx: BaseAudioContext,
  { key, loud }: { key: number; loud: number },
  when: number,
  into: AudioNode,
  volume = 1,
): boolean {
  if (!kit) {
    // (Not with every stroke of a piece that is played where there is no connection.)
    if (performance.now() - failedAt > ASKS_AGAIN_AFTER_MS)
      void fetchDrums().catch(() => undefined);
    return false;
  }
  const turn = turns.get(key) ?? 0;
  const stroke = strokeFor(key, loud, turn);
  if (!stroke) return false;
  turns.set(key, turn + 1);
  const [at, long, share] = SOUNDS[stroke.sound] as unknown as Lies;
  const gain = kept.level * DRUMS_FORWARD * share * stroke.strength * volume;
  if (!(gain > 0)) return true;

  const start = Math.max(when, ctx.currentTime);
  if (closesHat(key)) {
    for (let i = open.length - 1; i >= 0; i -= 1) {
      const one = open[i]!;
      if (one.until <= start || one.into !== into) {
        if (one.until <= start) open.splice(i, 1);
        continue;
      }
      if (one.from >= start) continue;
      one.loud.gain.setTargetAtTime(0, start, CLOSES_IN);
      one.source.stop(start + 8 * CLOSES_IN);
      open.splice(i, 1);
    }
  }

  const source = ctx.createBufferSource();
  source.buffer = kit.track;
  source.playbackRate.value = stroke.speed;
  const heard = ctx.createGain();
  heard.gain.setValueAtTime(gain, start);
  source.connect(heard).connect(into);
  source.start(start, at + kit.late, long);
  let until = start + long / stroke.speed;
  if (stroke.short !== undefined && stroke.short < long / stroke.speed) {
    heard.gain.setTargetAtTime(0, start + stroke.short, DAMPED_IN);
    until = start + stroke.short + 7 * DAMPED_IN;
    source.stop(until);
  }
  if (key === OPEN_HAT) {
    // (What has rung out is forgotten here: a piece may never close its hi-hat.)
    for (let i = open.length - 1; i >= 0; i -= 1)
      if (open[i]!.until <= ctx.currentTime) open.splice(i, 1);
    open.push({ loud: heard, source, from: start, until, into });
  }
  return true;
}
