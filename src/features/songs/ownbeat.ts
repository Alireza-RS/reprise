// A sound file of the learner's own that goes round like the beats that came
// with the app. It is kept with the record and never changed. The app listens
// for how fast it goes and where its bars begin, so that it goes round from one
// bar line to another.

import { docsVersion, now, ownBeats, putDoc, store } from '../../app/state';
import { idOfOwn, type OwnBeat } from '../../engine/beats/beats';
import { NotTaken, UNREADABLE } from './soundfiles';
import { beginsOf, cutToBars, findBeat, shapeOf, type Found } from '../../engine/beats/find';

/** What it is kept under in the record: its file, and what is known of it. */
const BEAT = 'beat';

/**
 * How many samples a second the sound is listened to at. A snare is told from
 * a bass drum by its hiss, which lies above four thousand hertz: this keeps
 * everything up to twelve thousand, at half the work of the full sound.
 */
const HEARD_AT = 24_000;

/** The largest file that is taken, in bytes, and the longest recording, in seconds. */
const LARGEST = 50_000_000;
const LONGEST = 12 * 60;

/** Where no beat was found: ninety beats a minute from the beginning. */
const GUESS: Found = { bpm: 90, first: 0, sure: 0 };

async function listenTo(file: Blob) {
  // This kind of context may work before anybody has touched the page.
  const context = new OfflineAudioContext(1, 1, HEARD_AT);
  const sound = await context.decodeAudioData(await file.arrayBuffer());
  // Left and right together: a beat is in both.
  const mixed = new Float32Array(sound.length);
  for (let channel = 0; channel < sound.numberOfChannels; channel += 1) {
    const one = sound.getChannelData(channel);
    for (let k = 0; k < one.length; k += 1) mixed[k]! += one[k]! / sound.numberOfChannels;
  }
  const { duration: seconds } = sound;
  const found = findBeat(beginsOf(mixed, HEARD_AT)) ?? GUESS;
  return { seconds, shape: shapeOf(mixed), ...cutToBars(found, seconds) };
}

/** A name for it from the name of its file: without what comes after the last full stop, and with spaces for what stands for them. */
const titleFrom = (name: string): string =>
  name
    .replace(/\.[A-Za-z0-9]{1,5}$/, '')
    .replace(/[_\s]+/g, ' ')
    .trim()
    .slice(0, 80) || 'A beat';

/** Writes one of them down, and shows it. */
export async function keepBeat(id: string, beat: OwnBeat): Promise<void> {
  await putDoc<OwnBeat>(BEAT, id, beat);
  const others = ownBeats.peek().filter((one) => one.id !== id);
  ownBeats.value = [...others, { id, beat }].sort((a, b) => a.beat.added - b.beat.added);
}

/** Removes one of them, sound and all. Verses that were written on it stay, and get another beat. */
export async function dropBeat(id: string, beat: OwnBeat): Promise<void> {
  await store.deleteBlob(beat.file);
  await store.deleteDoc(BEAT, id);
  ownBeats.value = ownBeats.peek().filter((one) => one.id !== id);
  docsVersion.value += 1;
}

/** Takes a sound file, and says which page it has then. */
export async function takeBeat([file]: readonly File[]): Promise<string> {
  if (!file) throw new NotTaken('No file was chosen.');
  if (file.size > LARGEST)
    throw new NotTaken(
      `This file has ${Math.round(file.size / 1_000_000)} MB, and files of up to ${LARGEST / 1_000_000} MB are taken. A whole song as a WAV file is larger than that: saved as MP3 or M4A it fits many times over.`,
    );
  const heard = await listenTo(file).catch(() => {
    throw new NotTaken(`This file ${UNREADABLE}`);
  });
  const { seconds } = heard;
  if (seconds > LONGEST)
    throw new NotTaken(
      `This recording is ${Math.round(seconds / 60)} minutes long, and up to ${LONGEST / 60} are taken: to be played round it has to be held in memory unpacked, and a minute of that is as large as a hundred photographs.`,
    );
  if (seconds < 1) throw new NotTaken('This recording is shorter than a second.');
  const { id } = await store.putBlob(BEAT, file);
  await keepBeat(id, {
    title: titleFrom(file.name),
    file: id,
    bytes: file.size,
    added: now().getTime(),
    ...heard,
  });
  return `beat/${idOfOwn(id)}`;
}
