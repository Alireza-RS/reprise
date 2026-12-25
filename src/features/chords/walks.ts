// The songs whose chords can be compared: those of the library, and the old
// ones of the list of free pieces that have chords.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { songs } from '../../app/state';
import type { Key, Mode } from '../../engine/music/scales';
import type { Song } from '../../engine/songs/library';
import type { Piece } from '../../engine/songs/pieces';
import { homeKey, lettersOf, stepsOf, type Step, type Walk } from '../../engine/songs/walks';
import { piecesWithChords } from '../songs/libraries';

export interface OwnWalk {
  song: Song;
  /** Where its chords are at home. */
  key: Key;
  steps: Step[];
  walk: Walk;
}

/** Null for a song that has no two chords one after the other. */
export function walkOfSong(song: Song): OwnWalk | null {
  const key = homeKey(song.score) ?? song.score.key;
  const steps = stepsOf({ ...song.score, key });
  if (steps.length < 2) return null;
  return { song, key, steps, walk: { mode: key.mode, letters: lettersOf(steps) } };
}

export type FreePiece = Piece & { walk: Walk };

export interface Compared {
  own: OwnWalk[];
  free: FreePiece[];
}

/** The songs that are in this mode. A free one that has been added counts as the learner's own from then on. */
export function comparable(
  library: readonly Song[],
  pieces: readonly FreePiece[],
  mode: Mode,
): Compared {
  const added = new Set(library.map((song) => song.terms?.url).filter(Boolean));
  return {
    own: library
      .map(walkOfSong)
      .filter((one): one is OwnWalk => one !== null && one.key.mode === mode),
    free: pieces.filter((piece) => piece.walk.mode === mode && !added.has(piece.terms.url)),
  };
}

/** All songs there are in this mode. Null while the list of free ones is being unpacked. */
export function useCompared(mode: Mode): Compared | null {
  const [pieces, setPieces] = useState<readonly FreePiece[] | null>(null);
  useEffect(() => {
    let isWanted = true;
    piecesWithChords().then(
      (all) => isWanted && setPieces(all),
      // On a web page the list may fail to load. The learner's own songs are there all the same.
      () => isWanted && setPieces([]),
    );
    return () => {
      isWanted = false;
    };
  }, []);
  const library = songs.value;
  return useMemo(() => pieces && comparable(library, pieces, mode), [pieces, library, mode]);
}
