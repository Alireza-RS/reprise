// A piece from the free list for a page: fetched once, and made into what
// the page needs of it again whenever the learner changes who plays the parts.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { prefs } from '../../app/state';
import { BIRDS } from '../../content/works';
import { birdsongOf, fetchPage, type Birdsong, type Fetched } from './birdsong';

export type Got<T = Birdsong> =
  | { state: 'fetching' }
  | { state: 'failed'; why: string; again: () => void }
  | { state: 'here'; song: T };

/** A movement of a piece from the free list, and what a page makes of its notes. */
export function usePage<T>(
  where: { piece: string; page: number },
  make: (sheet: Fetched['sheet'], about: Fetched['about']) => T,
): Got<T> {
  const [tries, setTries] = useState(0);
  const [got, setGot] = useState<Fetched | Error | null>(null);
  useEffect(() => {
    let isMine = true;
    setGot(null);
    fetchPage(where.piece, where.page).then(
      (page) => isMine && setGot(page),
      (error: unknown) =>
        isMine && setGot(error instanceof Error ? error : new Error(String(error))),
    );
    return () => void (isMine = false);
  }, [tries, where.piece, where.page]);
  const { ownSounds } = prefs.value;
  const song = useMemo(
    () => (got && !(got instanceof Error) ? make(got.sheet, got.about) : null),
    [got, ownSounds],
  );
  if (got instanceof Error)
    return { state: 'failed', why: got.message, again: () => setTries((n) => n + 1) };
  return song ? { state: 'here', song } : { state: 'fetching' };
}

/** The first movement of "Spring". */
export const useSpring = <T>(
  make: (sheet: Fetched['sheet'], about: Fetched['about']) => T,
): Got<T> => usePage(BIRDS, make);

export const useBirdsong = (): Got => useSpring(birdsongOf);
