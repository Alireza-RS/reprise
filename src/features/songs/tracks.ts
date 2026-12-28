// Songs in separate sound files, one for each instrument: how they are taken
// in, and how they are played. Every file is kept with the record as it is.

import { inTracks, now, putDoc, docsVersion, store } from '../../app/state';
import { HELD, heldWhole, playTracks, stretchesOf, type Stretches } from '../../audio/tracks';
import { beginsOf, findBeat, SURELY } from '../../engine/beats/find';
import type { Piece } from '../../engine/player/piece';
import { barsOfClick } from '../../engine/tracks/click';
import { apartMp3, apartWav, STRETCH, type Apart } from '../../engine/tracks/cut';
import {
  barsOf,
  inScoreOrder,
  isClick,
  namesFrom,
  partsOf,
  STEP,
  written,
  type Track,
  type Tracks,
} from '../../engine/tracks/tracks';
import { aboutPage } from './beats';
import { keepResting } from './player';
import { NotTaken, UNREADABLE } from './soundfiles';

/** What such a song is kept under in the record, and each of its files. */
const TRACKS = 'tracks';
const TRACK = 'track';

const homeOf = (id: string): string => `tracks/${id}`;

export function pieceOfTracks(id: string, song: Tracks): Piece {
  const { title, tracks, seconds, level } = song;
  return {
    ...aboutPage(homeOf(id), title),
    parts: partsOf(song),
    bars: barsOf(song),
    seconds,
    isRecorded: true,
    begin: (from, how) =>
      playTracks(
        {
          key: id,
          seconds,
          level,
          tracks: tracks.map(({ file, cut }) => ({
            id: file,
            cut,
            file: async () => (await store.getBlob(file))?.blob ?? null,
          })),
        },
        { from, ...how },
      ),
  };
}

// ---- taking them in ------------------------------------------------------------------------

/** The most that all files of a song may have together, in bytes: sixteen of six minutes, as MP3 files of the best kind. */
const LARGEST = 300_000_000;
/** The most that is held unpacked, for files that cannot be taken apart, and the largest of those files. */
const MOST_HELD = 400_000_000;
const LARGEST_WHOLE = 60_000_000;
/** So much of a file is read to see what kind it is: names and pictures may stand before the sound. */
const BEGINNING = 1_000_000;

const inMegabytes = (bytes: number): number => Math.round(bytes / 1_000_000);

/** How many samples a second they are listened to at. Everything up to twelve thousand hertz is in that. */
const HEARD_AT = 24_000;
/** The loudest moment of all together comes out so loud, and no song is turned up more than so many times. */
const LOUD = 0.6;
const RAISED = 4;
/** So long a song is listened to for its beat, in stretches: twelve minutes. */
const LISTENED = 140;

/** Where a file can be taken apart, and how long it is. */
export async function apart(file: Blob): Promise<Apart | null> {
  const beginning = new Uint8Array(await file.slice(0, BEGINNING).arrayBuffer());
  return apartWav(beginning, file.size) ?? apartMp3(new Uint8Array(await file.arrayBuffer()));
}

interface Chosen {
  name: string;
  file: Blob;
}

/** Everything about a song that can be found out by listening to its files, all of them side by side. */
async function listenTo(
  chosen: readonly Chosen[],
  onFar: (share: number) => void,
): Promise<
  Pick<Tracks, 'seconds' | 'level' | 'bars' | 'heard'> & {
    each: Pick<Track, 'seconds' | 'loud' | 'cut'>[];
  }
> {
  const ways: { stretch: Stretches; seconds: number; cut?: Apart['cut'] }[] = [];
  let held = 0;
  for (const { name, file } of chosen) {
    const found = await apart(file);
    if (found) ways.push({ stretch: stretchesOf(file, found.cut, HEARD_AT), ...found });
    else {
      if (file.size > LARGEST_WHOLE) throw new NotTaken(tooLarge(name));
      const sound = await heldWhole(file, HEARD_AT).catch(() => {
        throw new NotTaken(`The file of “${name}” ${UNREADABLE}`);
      });
      held += sound.seconds * HELD * 48_000;
      if (held > MOST_HELD) throw new NotTaken(tooLarge(name));
      ways.push({ stretch: sound.stretch, seconds: sound.seconds });
    }
  }
  const seconds = Math.max(...ways.map((way) => way.seconds));
  const count = Math.ceil(seconds / STRETCH);
  const long = Math.round(STRETCH * HEARD_AT);
  const wide = Math.round(STEP * HEARD_AT);
  const click = chosen.findIndex(({ name }) => isClick(name));
  const loud = ways.map((): number[] => []);
  const mixed = new Float32Array(Math.min(count, LISTENED) * long);
  const clicks = new Float32Array(click < 0 ? 0 : count * long);
  const [left, right] = [new Float32Array(long), new Float32Array(long)];
  let most = 0;
  for (let k = 0; k < count; k += 1) {
    const sounds = await Promise.all(
      ways.map(({ stretch }, i) =>
        stretch(k).catch(() => {
          throw new NotTaken(`The file of “${chosen[i]!.name}” ${UNREADABLE}`);
        }),
      ),
    );
    left.fill(0);
    right.fill(0);
    for (const [i, sound] of sounds.entries()) {
      const [a, b] = sound
        ? [sound.getChannelData(0), sound.getChannelData(sound.numberOfChannels - 1)]
        : [null, null];
      for (let step = 0; step < long; step += wide) {
        let sum = 0;
        if (a && b)
          for (let s = step; s < step + wide; s += 1) sum += a[s]! * a[s]! + b[s]! * b[s]!;
        loud[i]!.push(Math.sqrt(sum / (2 * wide)));
      }
      if (!a || !b) continue;
      if (i === click) clicks.set(a, k * long);
      else
        for (let s = 0; s < long; s += 1) {
          left[s]! += a[s]!;
          right[s]! += b[s]!;
        }
    }
    for (let s = 0; s < long; s += 1) {
      most = Math.max(most, Math.abs(left[s]!), Math.abs(right[s]!));
      if (k < LISTENED) mixed[k * long + s] = (left[s]! + right[s]!) / 2;
    }
    onFar((k + 1) / count);
  }
  if (most === 0) throw new NotTaken('There is no sound in these files.');
  const bars = click < 0 ? null : barsOfClick(clicks, HEARD_AT);
  const beat = bars ? null : findBeat(beginsOf(mixed, HEARD_AT));
  return {
    seconds,
    level: Math.min(RAISED, LOUD / most),
    ...(bars ? { bars } : {}),
    ...(beat && beat.sure >= SURELY ? { heard: { bpm: beat.bpm, first: beat.first } } : {}),
    each: ways.map(({ seconds: own, cut }, i) => ({
      seconds: own,
      loud: written(loud[i]!),
      ...(cut ? { cut } : {}),
    })),
  };
}

const tooLarge = (name: string): string =>
  `The file of “${name}” is of a kind that has to be unpacked whole, and there is no room for so much. Saved as MP3 or WAV, all of them fit.`;

/** Writes one of them down, and shows it. */
export async function keepTracks(id: string, song: Tracks): Promise<void> {
  await putDoc<Tracks>(TRACKS, id, song);
  const others = inTracks.peek().filter((one) => one.id !== id);
  inTracks.value = [...others, { id, song }].sort((a, b) => a.song.added - b.song.added);
}

/** Removes one of them, with all its files. */
export async function dropTracks(id: string, { tracks }: Tracks): Promise<void> {
  await store.deleteDoc(TRACKS, id);
  inTracks.value = inTracks.peek().filter((one) => one.id !== id);
  for (const { file } of tracks) await store.deleteBlob(file);
  keepResting(homeOf(id), null);
  docsVersion.value += 1;
}

/** Takes the files of a song, and says which page it has then. */
export async function takeTracks(
  files: readonly File[],
  onFar: (share: number) => void,
): Promise<string> {
  if (files.length < 2)
    throw new NotTaken(
      'That is one file. Choose all files of the song together, one for each instrument: on a phone, hold the first and then tap the others.',
    );
  const bytes = files.reduce((sum, { size }) => sum + size, 0);
  if (bytes > LARGEST)
    throw new NotTaken(
      `These files have ${inMegabytes(bytes)} MB together, and there is room for ${inMegabytes(LARGEST)}. As MP3 files they take a fifth of what they take as WAV files.`,
    );
  const { title, parts } = namesFrom(files.map(({ name }) => name));
  const chosen = inScoreOrder(parts).map((i) => ({ file: files[i]!, name: parts[i]! }));
  const { each, ...heard } = await listenTo(chosen, onFar);
  const kept = await store
    .putBlobs(
      TRACK,
      chosen.map(({ file }) => file),
    )
    .catch(() => {
      throw new NotTaken(
        `This device has no room for these files. They have ${inMegabytes(bytes)} MB together.`,
      );
    });
  const id = kept[0]!;
  await keepTracks(id, {
    title: title || 'A song without a name',
    added: now().getTime(),
    ...heard,
    tracks: each.map((one, i) => ({
      name: chosen[i]!.name,
      file: kept[i]!,
      bytes: chosen[i]!.file.size,
      ...one,
    })),
  });
  // A click helps whoever plays along, and nobody wants to hear it first.
  const clicks = kept.filter((_, i) => isClick(chosen[i]!.name));
  if (clicks.length > 0) keepResting(homeOf(id), clicks);
  return homeOf(id);
}
