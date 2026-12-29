// Taking a piece out of a free library and into the learner's songs, from
// whatever page that is done, and bringing a song up to date that was added
// when the app read such pieces less well.

import { keepSong, renewSong, songOf } from '../../app/state';
import type { FileSong } from '../../engine/files/filesong';
import { asText } from '../../engine/files/read';
import { pageLike } from '../../engine/songs/again';
import { READING, type Song } from '../../engine/songs/library';
import { readyToAdd, toKeep, usualPick, type Picked } from '../../engine/songs/offer';
import { LIBRARIES, type Piece } from '../../engine/songs/pieces';
import { fetchPiece, pieceAt } from './libraries';
import { keepSeats } from './player';
import type { Offer } from './Preview';

/** What has been added from a page, by the name of the find it came from. */
export interface Added {
  id: string;
  title: string;
  waits: boolean;
  isNew: boolean;
  isRenewed?: boolean;
}

/** A page of a find as text, with everybody else who plays on it. */
function textsOf(song: FileSong, pick: Picked) {
  const { page, others } = toKeep(song, pick);
  return {
    abc: readyToAdd(page).abc,
    ...(others && {
      others: { abc: asText(others.page).abc, before: others.before, after: others.after },
    }),
  };
}

/** Puts a page of a find into the library. Returns where it is now. */
export async function keep(
  { songs, source, terms }: Offer,
  song: FileSong,
  pick: Picked,
  waits: boolean,
): Promise<Added> {
  const title = pick.title.trim() || 'A song without a name';
  const isEarlier = (there: Song) => {
    if ((there.terms?.url ?? there.source) !== (terms?.url ?? source)) return false;
    const was = pageLike(there, songs);
    return was?.page === song && was.tune === pick.tune;
  };
  const kept = await keepSong(
    {
      ...{ title, source },
      ...textsOf(song, pick),
      ...(terms && { terms }),
      ...(waits && { waits }),
    },
    isEarlier,
  );
  // (Whoever moved nobody has nothing to say about an arrangement that is there already.)
  if (Object.keys(pick.seats ?? {}).length > 0) keepSeats(kept.id, pick.seats!);
  return { ...kept, title, waits: songOf(kept.id)?.waits ?? false };
}

/** A piece of a free library, with where it is from. */
export const takePiece = async (piece: Piece): Promise<Offer> => ({
  songs: await fetchPiece(piece),
  source: `From ${piece.terms.library}`,
  terms: piece.terms,
});

/** Where a song has its notes from, if the app would read them better today. */
export function readBefore({
  reading = 0,
  original,
  terms,
  source,
}: Song): 'library' | 'file' | null {
  if (reading >= READING || original !== undefined) return null;
  if (Object.values(LIBRARIES).some(({ name }) => name === terms?.library)) return 'library';
  return source.startsWith('From the file ') ? 'file' : null;
}

/** Reads the piece of a song once more in its library. Says whether anything is other than before. */
export async function readAgain(song: Song): Promise<boolean> {
  const piece = await pieceAt(song.terms!.url!);
  const offer = piece && (await takePiece(piece));
  const was = offer && pageLike(song, offer.songs);
  if (!was) throw new NotFoundAgain();
  const { title, score } = song;
  const pick = { ...usualPick(was.page), title, composer: score.composer, tune: was.tune };
  return renewSong(song, { ...textsOf(was.page, pick), terms: piece!.terms });
}

/** The library has the piece no more, or none of its pages is like the song. */
export class NotFoundAgain extends Error {}
