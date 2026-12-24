// The openings of records, kept on this device alone and only for somebody
// who has asked for it: ear games can then be played with the learner's own
// records without putting them on. They are recordings of other people's
// music, so they go into no backup and into no folder (`staysHere` in store.ts).

import { docsVersion, store } from '../../app/state';
import type { TrackVerdicts } from '../../engine/listen/verdicts';
import { OPENING } from '../../store/store';

export interface Clip {
  id: string;
  /** The song it is the opening of: the key of its verdicts. */
  key: string;
  title: string;
  artist: string;
  at: number;
}

type Notes = Pick<Clip, 'key' | 'title' | 'artist'>;

export async function allClips(): Promise<Clip[]> {
  const found = await store.listBlobs(OPENING);
  return found.map(({ id, createdAt, meta }) => ({ id, at: createdAt, ...(meta as Notes) }));
}

/** Keeps the opening of a song. An earlier one of the same song goes. */
export async function keepClip(sound: Blob, { key, title, artist }: TrackVerdicts): Promise<void> {
  const earlier = (await allClips()).filter((clip) => clip.key === key);
  await store.putBlob(OPENING, sound, { key, title, artist } satisfies Notes);
  for (const { id } of earlier) await store.deleteBlob(id);
  docsVersion.value += 1;
}

export async function dropClips(ids: readonly string[]): Promise<void> {
  for (const id of ids) await store.deleteBlob(id);
  docsVersion.value += 1;
}
