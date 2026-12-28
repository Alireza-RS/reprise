// What the pages have in common on which music comes in.

import { href } from '../../app/router';
import type { Added } from './keep';

/** What has come in, with the way to it. */
export function AddedLine({ added }: { added: Added }) {
  return (
    <p class="note-box good" data-testid="added">
      {added.isNew ? 'It is in your songs now' : 'You have it in your songs already'}
      {added.waits ? ', as a goal for later' : ''}.{' '}
      {added.isRenewed &&
        'It was an older version of this page, so it has the new notes now. What you have learned of it stays. '}
      <a href={href(`song/${added.id}`)} data-testid="open-added">
        Open {added.title}
      </a>
    </p>
  );
}

/** A free program that reads notes from a picture. It is far too large to be a part of this app. */
export const Audiveris = () => (
  <a href="https://github.com/Audiveris/audiveris" target="_blank" rel="noreferrer">
    Audiveris
  </a>
);
