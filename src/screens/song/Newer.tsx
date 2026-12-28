// A song that was added when the app read such pieces less well than it does
// now. One press, and it has the notes as they are read today.

import { useState } from 'preact/hooks';
import { href } from '../../app/router';
import { nameOf } from '../../content/places';
import type { Song } from '../../engine/songs/library';
import { To } from '../../ui/To';
import { NotFoundAgain, readAgain, readBefore } from '../../features/songs/keep';
import { whyNoPiece } from '../../features/songs/libraries';

const STAYS = 'What you have learned of it stays.';

export function Newer({ song }: { song: Song }) {
  const [isBusy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [trouble, setTrouble] = useState('');
  if (done)
    return (
      <p class="note-box good" data-testid="newer-done">
        {done}
      </p>
    );
  const from = readBefore(song);
  if (!from) return null;

  const again = async () => {
    setBusy(true);
    setTrouble('');
    try {
      const isOther = await readAgain(song);
      setDone(
        isOther
          ? `It has the notes as they are read today. ${STAYS}`
          : 'Nothing in it is other than before: it had been read well.',
      );
    } catch (error) {
      setTrouble(
        error instanceof NotFoundAgain
          ? 'This page is not found again by itself. '
          : `${whyNoPiece(error, song.terms!.library)} `,
      );
    }
    setBusy(false);
  };

  return (
    <div class="note-box" data-testid="newer">
      <p>
        Reprise has learned to read {from === 'file' ? 'files of notes' : 'the free pieces'} better
        since you added this one.{' '}
        {from === 'file' && (
          <>
            Open its file once more under <To at="bring" />, and it has the better notes. {STAYS}
          </>
        )}
      </p>
      {from === 'library' && (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => void again()}
          data-testid="read-again"
        >
          {isBusy ? 'Fetching its notes' : 'Bring its notes up to date'}
        </button>
      )}
      {trouble && (
        <p data-testid="newer-trouble">
          {trouble}
          Look for it under{' '}
          <a href={href(`add/${encodeURIComponent(song.title)}`)}>{nameOf('add')}</a> and add it
          once more.
        </p>
      )}
    </div>
  );
}
