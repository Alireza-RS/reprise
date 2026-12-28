// What somebody has brought: whether it is a recording or notes is told by its
// first letters, and not by its name. Whatever page a file is chosen or dropped
// on, it is looked at on the page “Your own music”.

import { plural } from '../../app/format';
import { go } from '../../app/router';
import { addSongs, putDoc } from '../../app/state';
import { lengthOf } from '../../audio/decode';
import { nameOf } from '../../content/places';
import { FileTrouble } from '../../engine/files/filesong';
import { isRecording, nameOfFile, readSongFile } from '../../engine/files/read';
import { vinylKey } from '../../engine/songs/library';
import type { Offer } from './Preview';

export type Brought =
  /** One recording: what is to become of it? */
  | { kind: 'recording'; file: File; name: string; seconds: number | null }
  /** Several of them, which may be the instruments of one song. */
  | { kind: 'recordings'; files: readonly File[] }
  /** Notes, to be looked at before they come in. */
  | { kind: 'notes'; offer: Offer }
  /** What has come in already, or why nothing did. */
  | { kind: 'said'; isGood: boolean; lines: readonly string[] };

const isSoundIn = async (file: File): Promise<boolean> =>
  isRecording(new Uint8Array(await file.slice(0, 64).arrayBuffer()));

/** Looks at files that were chosen, and says what they are. */
export async function lookAt(files: readonly File[]): Promise<Brought> {
  const no = (line: string): Brought => ({ kind: 'said', isGood: false, lines: [line] });
  try {
    const [file, ...others] = files;
    if (!file) return no('No file was chosen.');
    const areSound = await Promise.all(files.map(isSoundIn));
    if (others.length > 0)
      return areSound.every(Boolean)
        ? { kind: 'recordings', files }
        : no(
            'Choose one file at a time. Several at once are only for a song that comes in separate sound files, one for each instrument.',
          );
    if (areSound[0])
      return {
        kind: 'recording',
        file,
        name: nameOfFile(file.name) || 'A recording',
        seconds: await lengthOf(file),
      };
    return await notesIn(file);
  } catch (error) {
    return no(
      error instanceof FileTrouble ? error.message : `Something went wrong. (${String(error)})`,
    );
  }
}

/** Songs to look at, or a pack made for Reprise, which comes in whole. */
async function notesIn(file: File): Promise<Brought> {
  const data = new Uint8Array(await file.arrayBuffer());
  const contents = await readSongFile(data, file.name);
  if (contents.kind === 'pack') {
    const { pack, problems } = contents;
    const count = await addSongs(pack.songs);
    for (const track of pack.vinyl) await putDoc('vinyl', vinylKey(track), track);
    const tracks = pack.vinyl.length
      ? ` and ${plural(pack.vinyl.length, 'track')} for “${nameOf('listen')}”`
      : '';
    return {
      kind: 'said',
      isGood: true,
      lines: [`Added ${plural(count, 'song')}${tracks}.`, ...problems],
    };
  }
  const offer: Offer = { songs: contents.songs, source: `From the file ${file.name}` };
  if (!contents.songs[0]?.lines) return { kind: 'notes', offer };
  const again = async (pickup: number) => {
    const read = await readSongFile(data, file.name, { pickup });
    return read.kind === 'songs' ? read.songs : contents.songs;
  };
  return { kind: 'notes', offer: { ...offer, again } };
}

/** Files that wait for the page “Your own music” to open. */
let waiting: readonly File[] = [];

/** Takes files there from another page. */
export function bring(files: readonly File[]): void {
  waiting = files;
  go('bring');
}

/** What was taken there. It is told once. */
export function broughtHere(): readonly File[] {
  const files = waiting;
  waiting = [];
  return files;
}
