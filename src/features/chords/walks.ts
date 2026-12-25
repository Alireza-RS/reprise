// The songs whose chords can be compared: those of the library, the hits, and
// the old ones of the list of free pieces that have chords.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { songs } from '../../app/state';
import type { Key, Mode } from '../../engine/music/scales';
import type { Song } from '../../engine/songs/library';
import type { Piece } from '../../engine/songs/pieces';
import { BREAK, homeKey, lettersOf, stepsOf, type Step, type Walk } from '../../engine/songs/walks';
import type { Entry } from '../../engine/charts/book';
import { lookedThrough, type LookedThrough } from '../charts/book';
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

export interface HitWalk {
  entry: Entry;
  walk: Walk;
}

export interface Compared {
  own: OwnWalk[];
  hits: HitWalk[];
  free: FreePiece[];
}

/** What a hit does in the keys of this mode. It may be in several of them, one after the other. */
function hitWalk({ entry, walks }: LookedThrough, mode: Mode): HitWalk[] {
  const its = walks.filter(({ walk }) => walk.mode === mode).map(({ walk }) => walk.letters);
  return its.length > 0 ? [{ entry, walk: { mode, letters: its.join(BREAK) } }] : [];
}

/** The songs that are in this mode. A free one that has been added counts as the learner's own from then on. */
export function comparable(
  library: readonly Song[],
  hits: readonly LookedThrough[],
  pieces: readonly FreePiece[],
  mode: Mode,
): Compared {
  const added = new Set(library.map((song) => song.terms?.url).filter(Boolean));
  return {
    own: library
      .map(walkOfSong)
      .filter((one): one is OwnWalk => one !== null && one.key.mode === mode),
    hits: hits.flatMap((hit) => hitWalk(hit, mode)),
    free: pieces.filter((piece) => piece.walk.mode === mode && !added.has(piece.terms.url)),
  };
}

/** All songs there are in this mode. Null while the lists of the app are being unpacked. */
export function useCompared(mode: Mode): Compared | null {
  const [lists, setLists] = useState<[LookedThrough[], readonly FreePiece[]] | null>(null);
  useEffect(() => {
    let isWanted = true;
    // On a web page a list may fail to load. What else there is can be compared all the same.
    void Promise.all([lookedThrough().catch(() => []), piecesWithChords().catch(() => [])]).then(
      (both) => isWanted && setLists(both),
    );
    return () => {
      isWanted = false;
    };
  }, []);
  const library = songs.value;
  return useMemo(() => lists && comparable(library, ...lists, mode), [lists, library, mode]);
}
