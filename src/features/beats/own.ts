// A beat of the learner's own: a sound file that is kept with the record, and
// what the app heard in it. The sound is never changed. What can be put right
// is the count: how fast it goes, and where its first bar begins.

import { now, putDoc, store, docsVersion } from '../../app/state';
import { forgetLoop } from '../../audio/loops';
import {
  beginsOf,
  cutToBars,
  findBeat,
  fromTaps,
  heardIn,
  shapeOf,
  type Begins,
  type Found,
} from '../../engine/flow/findbeat';
import { idOfOwn, type OwnBeat } from '../../engine/flow/loops';
import { BEAT } from '../flow/fetched';

/**
 * How many samples a second the sound is listened to at. A snare is told from
 * a bass drum by its hiss, which lies above four thousand hertz: this keeps
 * everything up to twelve thousand, at half the work of the full sound.
 */
const HEARD_AT = 24_000;

/** The largest file that is taken, in bytes, and the longest recording, in seconds. */
export const LARGEST = 50_000_000;
export const LONGEST = 12 * 60;
/** Above this a file is left behind by some ways of carrying a record between devices. */
export const CARRIED = 5_000_000;

/** What was heard in a sound file. */
interface Listened {
  begins: Begins;
  seconds: number;
  shape: number[];
}

/** What was heard in the files that were listened to in this sitting: listening takes a second or two. */
const listened = new Map<string, Promise<Listened>>();

async function listenTo(file: Blob): Promise<Listened> {
  // This kind of context may work before anybody has touched the page.
  const context = new OfflineAudioContext(1, 1, HEARD_AT);
  const sound = await context.decodeAudioData(await file.arrayBuffer());
  // Left and right together: a beat is in both.
  const mixed = new Float32Array(sound.length);
  for (let channel = 0; channel < sound.numberOfChannels; channel += 1) {
    const one = sound.getChannelData(channel);
    for (let k = 0; k < one.length; k += 1) mixed[k]! += one[k]! / sound.numberOfChannels;
  }
  return { begins: beginsOf(mixed, HEARD_AT), seconds: sound.duration, shape: shapeOf(mixed) };
}

/** What was heard in one that is kept, listened to again where it has to be. */
function heardOf(id: string, beat: OwnBeat): Promise<Listened> {
  let heard = listened.get(id);
  if (!heard) {
    heard = store.getBlob(beat.file).then((kept) => {
      if (!kept) throw new Error('The sound of this beat is not on this device');
      return listenTo(kept.blob);
    });
    listened.set(id, heard);
    heard.catch(() => listened.delete(id));
  }
  return heard;
}

/** What is written down of a count. Where no beat was found the bars are a guess: ninety beats a minute from the beginning. */
const GUESS: Found = { bpm: 90, first: 0, sure: 0 };
const counted = ({ begins, seconds }: Listened, found: Found | null) => {
  const { bpm, first, sure } = cutToBars(found ?? GUESS, seconds);
  return { bpm, first, sure, heard: heardIn(begins, { bpm, first }) };
};

/** A name for it from the name of its file: without what comes after the last full stop, and with spaces for what stands for them. */
export const titleFrom = (name: string): string =>
  name
    .replace(/\.[A-Za-z0-9]{1,5}$/, '')
    .replace(/[_\s]+/g, ' ')
    .trim()
    .slice(0, 80) || 'A beat';

/** Why a file was not taken, in a sentence. */
export class NotTaken extends Error {}

/**
 * Takes a sound file as a beat: listens to it, and keeps it with the record.
 * Gives what it is kept under. `more` says what is known of it beyond the file:
 * a name, and where it was found.
 */
export async function addBeat(
  file: File,
  more: Partial<Pick<OwnBeat, 'title' | 'source'>> = {},
): Promise<string> {
  if (file.size > LARGEST)
    throw new NotTaken(
      `This file has ${Math.round(file.size / 1_000_000)} MB, and files of up to ${LARGEST / 1_000_000} MB are taken. A whole song as a WAV file is larger than that: saved as MP3 or M4A it fits many times over.`,
    );
  const heard = await listenTo(file).catch(() => {
    throw new NotTaken(
      'This file could not be read as sound. MP3, M4A, WAV, OGG and FLAC files are read on nearly every device.',
    );
  });
  if (heard.seconds > LONGEST)
    throw new NotTaken(
      `This recording is ${Math.round(heard.seconds / 60)} minutes long, and up to ${LONGEST / 60} are taken: to be played round it has to be held in memory unpacked, and a minute of that is as large as a hundred photographs.`,
    );
  if (heard.seconds < 1) throw new NotTaken('This recording is shorter than a second.');
  const kept = await store.putBlob(BEAT, file);
  const beat: OwnBeat = {
    title: titleFrom(file.name),
    file: kept.id,
    seconds: heard.seconds,
    bytes: file.size,
    ...counted(heard, findBeat(heard.begins)),
    added: now().getTime(),
    shape: heard.shape,
    ...more,
  };
  await putDoc<OwnBeat>(BEAT, kept.id, beat);
  listened.set(kept.id, Promise.resolve(heard));
  return kept.id;
}

/** Writes down what was changed about one of them. */
export const changeBeat = (id: string, beat: OwnBeat, more: Partial<OwnBeat>) =>
  putDoc<OwnBeat>(BEAT, id, { ...beat, ...more });

/** Puts the count right by hand: the same music counted another way. The picture of its bar follows. */
export async function recount(id: string, beat: OwnBeat, found: Found): Promise<void> {
  const heard = await heardOf(id, beat);
  const { bpm, first } = found;
  await changeBeat(id, beat, {
    bpm,
    first,
    byHand: true,
    heard: heardIn(heard.begins, { bpm, first }),
  });
}

/** The count that taps along with it give, in seconds from the beginning of the file. Null where they give none. */
export async function countFromTaps(
  id: string,
  beat: OwnBeat,
  taps: readonly number[],
): Promise<Found | null> {
  const heard = await heardOf(id, beat);
  const found = fromTaps(heard.begins, taps);
  return found && cutToBars(found, heard.seconds);
}

/** Lets the app listen once more, and forgets what was put right by hand. */
export async function listenAgain(id: string, beat: OwnBeat): Promise<void> {
  const heard = await heardOf(id, beat);
  const { byHand: _, ...rest } = beat;
  await putDoc<OwnBeat>(BEAT, id, { ...rest, ...counted(heard, findBeat(heard.begins)) });
}

/** Removes one of them, sound and all. Flows that were rapped over it stay, and play over drums. */
export async function removeBeat(id: string, beat: OwnBeat): Promise<void> {
  await store.deleteBlob(beat.file);
  await store.deleteDoc(BEAT, id);
  listened.delete(id);
  forgetLoop(idOfOwn(id));
  docsVersion.value += 1;
}
