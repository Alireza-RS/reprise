// The recording that is being turned into notes: where it stands, and what
// came out of it. There is one at a time, and it stays until another one takes
// its place or the app is closed, so that a look at another page costs nothing.

import { batch, signal } from '@preact/signals';
import { lengthOf, NoSound, soundOf } from '../../audio/decode';
import { CalledOff, theEars, type Ears } from '../../audio/ears';
import { inWords, listen } from '../../audio/listen';
import { titleFromName } from '../../engine/files/read';
import type { Heard, Reading, Wishes } from '../../engine/transcribe/reading';
import type { SoFar } from '../../engine/transcribe/live';
import { secondsAt, type Activity } from '../../engine/transcribe/net';
import type { HeardNote } from '../../engine/transcribe/notes';
import { RATE } from '../../engine/transcribe/picture';
import { takeDown } from '../../engine/transcribe/whole';

/**
 * Longer files than this are not taken, in minutes. While a browser unpacks one, it needs about 50 MB for
 * each minute of it (measured in Chromium: 1.2 GB for 25 minutes), and many a device has no more than that.
 */
export const LONGEST = 30;
/** What comes through the microphone needs no unpacking. */
const LONGEST_LIVE = 60;

/** What the app is doing with it. */
export type Stage =
  /** The file is being unpacked. */
  | 'opening'
  /** Notes are told while the microphone is on. */
  | 'live'
  /** The picture is being filled. */
  | 'listening'
  /** Everything is in the picture: now for the notes, the beat and the bars. */
  | 'thinking'
  | 'done'
  /** It did not work, and `trouble` says why. */
  | 'failed';

export interface Take {
  /** Counts the recordings, so that nothing comes back for one that is gone. */
  id: number;
  stage: Stage;
  name: string;
  isLive: boolean;
  /** How long it is, in seconds. */
  length: number;
  sound: Float32Array | null;
  /** How sure each key is at each moment, as far as that is known. Its times are those of the recording multiplied by `slower`. */
  activity: Activity | null;
  slower: number;
  /** So much of the picture is there, from 0 to 1. */
  filled: number;
  /** While it is live: the notes so far, and up to which second they will not change any more. */
  soFar: HeardNote[];
  certain: number;
  heard: Heard | null;
  wishes: Wishes;
  reading: Reading | null;
  /** The beat and the bars are being worked out anew. */
  isRereading: boolean;
  trouble: string;
}

export const take = signal<Take | null>(null);
/** Counts up whenever there is more in the picture. (It is far too big to be made anew each time.) */
export const drawn = signal(0);

let count = 0;
let ears: Ears | null = null;

const EMPTY: Omit<Take, 'id' | 'name' | 'stage' | 'isLive'> = {
  length: 0,
  sound: null,
  activity: null,
  slower: 1,
  filled: 0,
  soFar: [],
  certain: 0,
  heard: null,
  wishes: {},
  reading: null,
  isRereading: false,
  trouble: '',
};

/** Changes the recording that has this number, if it is still the one. */
function change(id: number, what: Partial<Take>): boolean {
  if (take.value?.id !== id) return false;
  take.value = { ...take.value, ...what };
  return true;
}

function begin(name: string, stage: Stage, isLive: boolean): number {
  dropTake();
  count += 1;
  take.value = { ...EMPTY, id: count, name, stage, isLive };
  return count;
}

/** Forgets the recording, and calls off whatever is being done with it. */
export function dropTake(): void {
  going?.();
  finish = null;
  ears?.end();
  ears = null;
  take.value = null;
}

function failed(id: number, error: unknown): void {
  if (error instanceof CalledOff) return;
  const trouble = error instanceof NoSound ? error.message : inWords(error);
  change(id, { stage: 'failed', trouble });
}

/** From the sound to the notes, with as many helpers as this device has room for. */
async function work(id: number, sound: Float32Array, known?: ReadonlyMap<number, Certain>) {
  if (!change(id, { stage: 'listening', sound, length: sound.length / RATE, filled: 0 })) return;
  let helpers: Ears | null = null;
  try {
    helpers = await theEars();
    if (take.value?.id !== id) return;
    ears = helpers;
    let last = 0;
    const { heard, activity, slower } = await takeDown(
      sound,
      helpers,
      {
        onBegin: (picture, slow) => change(id, { activity: picture, slower: slow }),
        onStretch: (done, all) => {
          // (No oftener than the eye can follow.)
          const now = performance.now();
          if (done < all && now - last < 50) return;
          last = now;
          batch(() => {
            change(id, done === all ? { filled: 1, stage: 'thinking' } : { filled: done / all });
            drawn.value += 1;
          });
        },
      },
      known,
    );
    const reading = await helpers.do('reading', { heard, wishes: {} });
    change(id, { stage: 'done', heard, activity, slower, reading, soFar: [] });
  } catch (error) {
    failed(id, error);
  } finally {
    helpers?.end();
    if (ears === helpers) ears = null;
  }
}

/** What a file says about its song: "03 - Fly me.mp3" is "Fly me". */
export const nameOfFile = (name: string) =>
  titleFromName(name.replace(/^\d{1,3}[\s._-]+(?=\D)/, ''));

/** Takes a recording from a file. */
export async function openRecording(file: File): Promise<void> {
  const id = begin(nameOfFile(file.name), 'opening', false);
  try {
    const minutes = ((await lengthOf(file)) ?? 0) / 60;
    if (minutes > LONGEST)
      throw new NoSound(
        `This recording is ${Math.round(minutes)} minutes long, and there is room for ${LONGEST}. Cut out the song you want and open that.`,
      );
    const sound = await soundOf(file);
    if (sound.length === 0) throw new NoSound('There is no sound in this file.');
    await work(id, sound);
  } catch (error) {
    failed(id, error);
  }
}

// ---- live ---------------------------------------------------------------------------------

type Certain = SoFar['certain'][number];

/** Ends the listening through the microphone, if that is going on: for good, or to go on with what was heard. */
let going: (() => void) | null = null;
let finish: (() => void) | null = null;
/** So much has come in. */
let samples = 0;

/** How long the recording is up to this moment, in seconds. */
export const secondsSoFar = () => samples / RATE;

function joined(pieces: readonly Float32Array[]): Float32Array {
  const out = new Float32Array(pieces.reduce((sum, one) => sum + one.length, 0));
  let at = 0;
  for (const one of pieces) {
    out.set(one, at);
    at += one.length;
  }
  return out;
}

/** Listens through the microphone and tells the notes as they come. */
export async function listenLive(): Promise<void> {
  const id = begin('', 'live', true);
  const known = new Map<number, Certain>();
  const pieces: Float32Array[] = [];
  samples = 0;
  const goOn = () => void work(id, joined(pieces), known);
  const hearing = listen(
    {
      onSound(some) {
        pieces.push(some);
        samples += some.length;
        if (samples > LONGEST_LIVE * 60 * RATE) endLive();
      },
      onMore(so) {
        for (const one of so.certain) known.set(one.index, one);
        batch(() => {
          const now = take.value;
          if (now?.id !== id) return;
          change(id, {
            activity: hearing.picture,
            length: samples / RATE,
            soFar: now.soFar.filter((note) => note.from < so.since).concat(so.notes),
            certain: secondsAt(so.guess.from),
          });
          drawn.value += 1;
        });
      },
      onOver(why) {
        going = null;
        finish = null;
        if (why === null) goOn();
        else change(id, { stage: 'failed', trouble: why });
      },
    },
    { letsGo: true },
  );
  const stop = () => {
    going = null;
    finish = null;
    hearing.end();
  };
  going = stop;
  // (Whoever leaves the page while the browser still asks about the microphone does not want it any more.)
  finish = dropTake;
  const trouble = await hearing.begun;
  if (take.value?.id !== id) return;
  if (trouble === null) {
    finish = () => {
      stop();
      goOn();
    };
    return;
  }
  going = null;
  finish = null;
  change(id, { stage: 'failed', trouble });
}

/** That was all. Now everything is looked at once more as a whole. */
export function endLive(): void {
  finish?.();
}

// ---- putting it right -------------------------------------------------------------------------

let rereading = 0;

/** Works the beat and the bars out again, with what the learner knows about them. */
export async function wish(wishes: Wishes): Promise<void> {
  const now = take.value;
  if (!now?.heard) return;
  rereading += 1;
  const mine = rereading;
  change(now.id, { wishes, isRereading: true, trouble: '' });
  try {
    const helper = await theEars(1);
    try {
      const until = now.reading?.beats;
      const reading = await helper.do('reading', {
        heard: now.heard,
        wishes: { ...wishes, until },
      });
      if (mine === rereading) change(now.id, { reading, isRereading: false });
    } finally {
      helper.end();
    }
  } catch (error) {
    // (What was heard is still there, and so is the beat as it was.)
    if (mine === rereading) change(now.id, { isRereading: false, trouble: inWords(error) });
  }
}

/** Gives it another name. */
export function nameTake(name: string): void {
  if (take.value) take.value = { ...take.value, name };
}
