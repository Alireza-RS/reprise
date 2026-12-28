// All recordings at once, for whoever does not want to wait for an instrument
// when a piece first needs it. It goes on while the learner does something else.

import { signal } from '@preact/signals';
import { allSounds, type SoundFile } from './host';

export interface FetchingAll {
  /** How many files have come so far, and how many of them could not be had. */
  files: number;
  failed: number;
  ofFiles: number;
  bytes: number;
  ofBytes: number;
}
/** How far it is. Null while nothing is fetched. */
export const fetchingAll = signal<FetchingAll | null>(null);

export const bytesOf = (files: readonly SoundFile[]): number =>
  files.reduce((sum, { bytes }) => sum + bytes, 0);

/** So many come at the same time. */
const LANES = 3;
/** After so many that could not be had, one after the other, there is no connection. */
const GIVES_UP = 3;
let isStopped = false;

/** Fetches what is not here yet. Resolves when all of it is, or when nothing more can be had. */
export async function fetchAll(): Promise<void> {
  const sounds = allSounds();
  if (!sounds || fetchingAll.peek()) return;
  isStopped = false;
  const begin = { files: 0, failed: 0, ofFiles: 0, bytes: 0, ofBytes: 0 };
  fetchingAll.value = begin;
  try {
    const wanted = [...(await sounds.missing())];
    fetchingAll.value = { ...begin, ofFiles: wanted.length, ofBytes: bytesOf(wanted) };
    let inARow = 0;
    const work = async () => {
      while (!isStopped && inARow < GIVES_UP) {
        const one = wanted.shift();
        if (!one) return;
        const isHere = await sounds.keep(one.name).then(
          () => true,
          () => false,
        );
        inARow = isHere ? 0 : inARow + 1;
        const now = fetchingAll.peek()!;
        fetchingAll.value = isHere
          ? { ...now, files: now.files + 1, bytes: now.bytes + one.bytes }
          : { ...now, failed: now.failed + 1 };
      }
    };
    await Promise.all(Array.from({ length: LANES }, work));
  } finally {
    fetchingAll.value = null;
  }
}

/** Fetches no more of them after the ones that are on their way. What is here stays. */
export const stopFetchingAll = (): void => void (isStopped = true);
