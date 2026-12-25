// A long song that was added before the app could find verses and choruses is
// cut into even pieces. Here it is cut anew, if the learner wants that.

import { useMemo, useState } from 'preact/hooks';
import { listed, plural } from '../../app/format';
import { findSections, learner } from '../../app/state';
import { chunkLabel, isLongSong } from '../../engine/score/chunks';
import { startFresh } from '../../engine/songs/changed';
import { inSections, loadSong, uncut, type Song } from '../../engine/songs/library';

export function EvenPieces({ song }: { song: Song }) {
  const [isBusy, setBusy] = useState(false);
  const isOld = song.origin === 'mine' && !song.sections && isLongSong(song.score);
  const after = useMemo(
    () => (isOld ? loadSong(inSections({ ...uncut(song) })) : null),
    [song.score, isOld],
  );
  if (!after) return null;
  const again = startFresh(learner(), song, after);
  return (
    <div class="note-box" data-testid="even-pieces">
      <p>
        This song is cut into even pieces of up to sixteen bars, because it was added before the app
        could tell a verse from a chorus. It now finds {plural(after.plan.tops.length, 'section')}{' '}
        in it.{' '}
        {again.length === 0
          ? 'What you have learned of it stays as it is.'
          : `They cut ${listed(again.map((chunk) => chunkLabel(chunk)))} in another place, so you would learn ${
              again.length > 1 ? 'those bars' : 'that part'
            } once more. Everything else you have learned stays.`}
      </p>
      <button
        type="button"
        disabled={isBusy}
        onClick={() => {
          setBusy(true);
          void findSections(song.id).finally(() => setBusy(false));
        }}
        data-testid="find-sections"
      >
        Cut it into its sections
      </button>
    </div>
  );
}
